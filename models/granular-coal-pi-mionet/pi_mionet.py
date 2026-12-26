#!/usr/bin/env python3
"""
PI-MIONet: Physics-Informed Multi-Input Neural Operator for Granular-Coal
Bidisperse N2-ECBM (Stage 1).

Architecture:
  - Branch 1 (Waveform Encoder): 1D-CNN + FFT spectral summary on [q_in, V_in, V_in_eff]
  - Branch 2 (Physical Parameter Encoder): ResMLP on normalized 7-dim parameter vector mu
  - Trunk (Continuous Time & Causal Injection-Progress Encoder): Multi-scale Fourier-MLP
  - Fusion: Hadamard triple-product + multi-head physics-constrained readout
      * Hard IC: y_CH4(0) = 1.0, y_CH4 in [0, 1]
      * Hard IC: R(0) = 0.0, R in [0, 1]
      * Hard non-negativity: Q_mix(t) >= 0
"""
import math
import torch
import torch.nn as nn
import torch.nn.functional as F

MINF_ML = 3316.28
T_MAX = 18000.0


class ResBlock(nn.Module):
    def __init__(self, dim: int):
        super().__init__()
        self.fc1 = nn.Linear(dim, dim)
        self.fc2 = nn.Linear(dim, dim)
        self.norm = nn.LayerNorm(dim)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = F.gelu(self.fc1(self.norm(x)))
        h = self.fc2(h)
        return x + h


class WaveformBranch(nn.Module):
    """1D-CNN + FFT spectral encoder for injection waveform [q_in, V_in, V_in_eff]."""
    def __init__(self, latent_dim: int = 128, n_fft_modes: int = 16):
        super().__init__()
        self.n_fft_modes = n_fft_modes
        self.conv = nn.Sequential(
            nn.Conv1d(3, 32, kernel_size=7, stride=2, padding=3),
            nn.GELU(),
            nn.Conv1d(32, 64, kernel_size=5, stride=2, padding=2),
            nn.GELU(),
            nn.Conv1d(64, 96, kernel_size=5, stride=2, padding=2),
            nn.GELU(),
            nn.Conv1d(96, 128, kernel_size=3, stride=2, padding=1),
            nn.GELU(),
            nn.AdaptiveAvgPool1d(4),
        )
        # 128 * 4 = 512 CNN features + n_fft_modes * 2 FFT features (real/imag magnitude + log-mag)
        in_dim = 512 + n_fft_modes * 2
        self.proj = nn.Sequential(
            nn.Linear(in_dim, 192),
            nn.GELU(),
            nn.Linear(192, latent_dim),
        )

    def forward(self, w: torch.Tensor) -> torch.Tensor:
        # w: (B, 3, L_grid)
        h_conv = self.conv(w).flatten(1)
        # FFT on channel 0 (log1p(q_in))
        fft_c = torch.fft.rfft(w[:, 0, :], dim=-1)
        fft_mag = torch.abs(fft_c[:, :self.n_fft_modes]) / w.shape[-1]
        fft_log = torch.log1p(fft_mag * 20.0)
        h = torch.cat([h_conv, fft_mag, fft_log], dim=-1)
        return self.proj(h)


class ParamBranch(nn.Module):
    """ResMLP encoding normalized 7-dim physical parameters."""
    def __init__(self, n_params: int = 7, hidden_dim: int = 128, latent_dim: int = 128):
        super().__init__()
        self.in_proj = nn.Linear(n_params, hidden_dim)
        self.b1 = ResBlock(hidden_dim)
        self.b2 = ResBlock(hidden_dim)
        self.out_proj = nn.Linear(hidden_dim, latent_dim)

    def forward(self, mu_norm: torch.Tensor) -> torch.Tensor:
        h = F.gelu(self.in_proj(mu_norm))
        h = self.b2(self.b1(h))
        return self.out_proj(h)


class FourierTrunk(nn.Module):
    """Multi-scale Fourier-feature MLP on continuous query features."""
    def __init__(self, in_dim: int = 6, n_fourier: int = 48, hidden_dim: int = 128, latent_dim: int = 128):
        super().__init__()
        # Fixed multi-scale frequency matrix covering slow & fast regimes
        rng = torch.Generator().manual_seed(42)
        scales = torch.tensor([0.5, 1.0, 2.0, 4.0, 8.0, 16.0])
        B_list = []
        per_scale = n_fourier // len(scales)
        for s in scales:
            B_list.append(torch.randn(in_dim, per_scale, generator=rng) * s)
        B = torch.cat(B_list, dim=1)  # (in_dim, n_fourier)
        self.register_buffer("B_freq", B)

        feat_dim = in_dim + 2 * B.shape[1]
        self.net = nn.Sequential(
            nn.Linear(feat_dim, hidden_dim),
            nn.GELU(),
            nn.Linear(hidden_dim, hidden_dim),
            nn.GELU(),
            nn.Linear(hidden_dim, latent_dim),
            nn.GELU(),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: (B, T, in_dim)
        proj = 2.0 * math.pi * torch.matmul(x, self.B_freq)
        feats = torch.cat([x, torch.sin(proj), torch.cos(proj)], dim=-1)
        return self.net(feats)


class PIMIONet(nn.Module):
    """Physics-Informed Multi-Input Neural Operator for Bidisperse N2-ECBM."""
    def __init__(self, mu_base: torch.Tensor, latent_dim: int = 128):
        super().__init__()
        self.register_buffer("mu_base", mu_base.float())
        self.branch_wave = WaveformBranch(latent_dim=latent_dim)
        self.branch_param = ParamBranch(n_params=7, hidden_dim=128, latent_dim=latent_dim)
        self.trunk = FourierTrunk(in_dim=6, n_fourier=48, hidden_dim=128, latent_dim=latent_dim)

        self.head = nn.Sequential(
            nn.Linear(latent_dim * 2, 128),
            nn.GELU(),
            nn.Linear(128, 64),
            nn.GELU(),
            nn.Linear(64, 4),
        )

    def normalize_mu(self, mu: torch.Tensor) -> torch.Tensor:
        # mu: [k_a, d_m_eff, beta, alpha_L, f_a, r_n2, eta_flow]
        b = self.mu_base
        out = torch.empty_like(mu)
        out[:, 0] = torch.log(mu[:, 0].clamp(min=1e-8) / b[0]) / 0.35
        out[:, 1] = torch.log(mu[:, 1].clamp(min=1e-10) / b[1]) / 0.35
        out[:, 2] = (mu[:, 2] - b[2]) / 0.20
        out[:, 3] = torch.log(mu[:, 3].clamp(min=1e-8) / b[3]) / 0.35
        out[:, 4] = torch.log(mu[:, 4].clamp(min=1e-8) / b[4]) / 0.35
        out[:, 5] = torch.log(mu[:, 5].clamp(min=1e-8) / b[5]) / 0.35
        out[:, 6] = (mu[:, 6] - b[6]) / 0.20
        return out

    @staticmethod
    def build_wave_features(q_grid: torch.Tensor, v_grid: torch.Tensor, eta_flow: torch.Tensor) -> torch.Tensor:
        # q_grid, v_grid: (B, L_grid), eta_flow: (B,)
        eta = eta_flow.unsqueeze(-1)
        c0 = torch.log1p(q_grid.clamp(min=0.0)) / math.log1p(700.0)
        c1 = torch.log1p(v_grid.clamp(min=0.0) / 250.0) / math.log1p(250000.0 / 250.0)
        c2 = torch.log1p((eta * v_grid).clamp(min=0.0) / 250.0) / math.log1p(250000.0 / 250.0)
        return torch.stack([c0, c1, c2], dim=1)  # (B, 3, L_grid)

    @staticmethod
    def build_trunk_features(
        t_q: torch.Tensor,
        q_q: torch.Tensor,
        v_q: torch.Tensor,
        eta_flow: torch.Tensor,
    ) -> torch.Tensor:
        # t_q, q_q, v_q: (B, T), eta_flow: (B,)
        eta = eta_flow.unsqueeze(-1)
        t_norm = t_q / T_MAX
        log_t = torch.log1p(t_q / 100.0) / math.log1p(T_MAX / 100.0)
        v_norm = torch.log1p(v_q.clamp(min=0.0) / 250.0) / math.log1p(250000.0 / 250.0)
        v_eff = torch.log1p((eta * v_q).clamp(min=0.0) / 250.0) / math.log1p(250000.0 / 250.0)
        q_norm = torch.log1p(q_q.clamp(min=0.0)) / math.log1p(700.0)
        q_eff = torch.log1p((eta * q_q).clamp(min=0.0)) / math.log1p(700.0)
        return torch.stack([t_norm, log_t, v_norm, v_eff, q_norm, q_eff], dim=-1)

    def encode_branches(self, q_grid: torch.Tensor, v_grid: torch.Tensor, mu: torch.Tensor) -> torch.Tensor:
        eta = mu[:, 6]
        w_feat = self.build_wave_features(q_grid, v_grid, eta)
        b1 = self.branch_wave(w_feat)
        b2 = self.branch_param(self.normalize_mu(mu))
        return b1 * b2  # (B, P)

    def decode_trunk(
        self,
        branch_prod: torch.Tensor,
        t_q: torch.Tensor,
        q_q: torch.Tensor,
        v_q: torch.Tensor,
        eta_flow: torch.Tensor,
    ):
        # branch_prod: (B, P); t_q, q_q, v_q: (B, T)
        tr_in = self.build_trunk_features(t_q, q_q, v_q, eta_flow)
        tau = self.trunk(tr_in)  # (B, T, P)
        bp = branch_prod.unsqueeze(1)  # (B, 1, P)
        hadamard = bp * tau
        h = torch.cat([hadamard, tau], dim=-1)
        raw = self.head(h)  # (B, T, 4)

        # Hard Initial Conditions & Physical Bounds
        gate_y = 1.0 - torch.exp(-t_q / 15.0)
        gate_R = 1.0 - torch.exp(-t_q / 30.0)

        y_ch4 = 1.0 - gate_y * torch.sigmoid(raw[..., 0])
        R = gate_R * torch.sigmoid(raw[..., 1])

        eta = eta_flow.unsqueeze(-1)
        q_eff = (eta * q_q).clamp(min=0.0)
        q_mult = F.softplus(raw[..., 2] + 0.5413)
        q_add = F.softplus(raw[..., 3] - 2.0) * 15.0 * gate_y
        Q_mix = q_mult * q_eff + q_add
        return y_ch4, R, Q_mix

    def forward(
        self,
        q_grid: torch.Tensor,
        v_grid: torch.Tensor,
        mu: torch.Tensor,
        t_q: torch.Tensor,
        q_q: torch.Tensor,
        v_q: torch.Tensor,
    ):
        bp = self.encode_branches(q_grid, v_grid, mu)
        return self.decode_trunk(bp, t_q, q_q, v_q, mu[:, 6])


def compute_physics_loss(
    y_pred: torch.Tensor,
    R_pred: torch.Tensor,
    Q_pred: torch.Tensor,
    y_true: torch.Tensor,
    R_true: torch.Tensor,
    Q_true: torch.Tensor,
    t_grid: torch.Tensor,
    eta_flow: torch.Tensor,
    q_grid: torch.Tensor,
):
    """Weighted data loss + outlet CH4 mass-balance ODE consistency + monotonicity penalty."""
    # Higher weight on early breakthrough (t <= 3000 s) where curvature is sharpest
    w_t = torch.where(t_grid <= 3000.0, 2.5, 1.0).unsqueeze(0)  # (1, T)
    loss_y = torch.mean(w_t * (y_pred - y_true) ** 2)
    loss_R = torch.mean((R_pred - R_true) ** 2)

    q_scale = (eta_flow.unsqueeze(-1) * q_grid.mean(dim=-1, keepdim=True) + 10.0)
    loss_Q = torch.mean(((Q_pred - Q_true) / q_scale) ** 2)

    # Global outlet CH4 mass-balance ODE: dR/dt = (Q_mix * y_CH4) / (60 * MINF_ML)
    dt = (t_grid[1:] - t_grid[:-1]).unsqueeze(0)  # (1, T-1)
    dR_dt = (R_pred[:, 1:] - R_pred[:, :-1]) / dt
    flux_mid = 0.5 * (Q_pred[:, 1:] * y_pred[:, 1:] + Q_pred[:, :-1] * y_pred[:, :-1]) / (60.0 * MINF_ML)
    loss_MB = torch.mean(((dR_dt - flux_mid) * T_MAX) ** 2)

    # Monotonicity penalty: R(t) must be non-decreasing
    loss_mono = torch.mean((F.relu(-dR_dt) * T_MAX) ** 2)

    total = 4.0 * loss_y + 2.0 * loss_R + 0.5 * loss_Q + 0.25 * loss_MB + 2.0 * loss_mono
    return total, {
        "loss_y": float(loss_y.detach().item()),
        "loss_R": float(loss_R.detach().item()),
        "loss_Q": float(loss_Q.detach().item()),
        "loss_MB": float(loss_MB.detach().item()),
        "loss_mono": float(loss_mono.detach().item()),
    }
