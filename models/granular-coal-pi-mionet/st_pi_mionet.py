#!/usr/bin/env python3
"""
Spatiotemporal PI-MIONet (Stage 1 Upgrade) for Granular-Coal Bidisperse N2-ECBM.
Predicts full 2D axial-time (x/L, t) fields simultaneously:
  - y_ch4_field(x/L, t): inter-particle/fracture gas CH4 mole fraction (0..1)
  - qm_norm_field(x/L, t): micropore residual CH4 adsorbed fraction qm0_avg / Q40 (0..1)

Hard Physical Constraints:
  - t = 0 => y_ch4(x/L, 0) == 1.0, qm_norm(x/L, 0) == 1.0 everywhere
  - Both fields strictly bounded in [0, 1]
"""
import math
import torch
import torch.nn as nn
import torch.nn.functional as F

T_MAX = 18000.0


class ResBlock(nn.Module):
    def __init__(self, dim: int):
        super().__init__()
        self.fc1 = nn.Linear(dim, dim)
        self.fc2 = nn.Linear(dim, dim)
        self.norm = nn.LayerNorm(dim)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return x + self.fc2(F.gelu(self.fc1(self.norm(x))))


class WaveformBranchST(nn.Module):
    """1D-CNN + FFT spectral encoder on [log1p(q_in), log1p(V_in), log1p(V_in_eff)]."""
    def __init__(self, latent_dim: int = 128, n_fft_modes: int = 16):
        super().__init__()
        self.n_fft_modes = n_fft_modes
        self.conv = nn.Sequential(
            nn.Conv1d(3, 32, kernel_size=5, stride=2, padding=2),
            nn.GELU(),
            nn.Conv1d(32, 64, kernel_size=5, stride=2, padding=2),
            nn.GELU(),
            nn.Conv1d(64, 96, kernel_size=3, stride=2, padding=1),
            nn.GELU(),
            nn.Conv1d(96, 128, kernel_size=3, stride=2, padding=1),
            nn.GELU(),
            nn.AdaptiveAvgPool1d(4),
        )
        in_dim = 512 + n_fft_modes * 2
        self.proj = nn.Sequential(
            nn.Linear(in_dim, 192),
            nn.GELU(),
            nn.Linear(192, latent_dim),
        )

    def forward(self, w: torch.Tensor) -> torch.Tensor:
        h_conv = self.conv(w).flatten(1)
        fft_c = torch.fft.rfft(w[:, 0, :], dim=-1)
        fft_mag = torch.abs(fft_c[:, :self.n_fft_modes]) / w.shape[-1]
        fft_log = torch.log1p(fft_mag * 20.0)
        return self.proj(torch.cat([h_conv, fft_mag, fft_log], dim=-1))


class ParamBranchST(nn.Module):
    def __init__(self, n_params: int = 7, hidden_dim: int = 128, latent_dim: int = 128):
        super().__init__()
        self.in_proj = nn.Linear(n_params, hidden_dim)
        self.b1 = ResBlock(hidden_dim)
        self.b2 = ResBlock(hidden_dim)
        self.out_proj = nn.Linear(hidden_dim, latent_dim)

    def forward(self, mu_norm: torch.Tensor) -> torch.Tensor:
        h = F.gelu(self.in_proj(mu_norm))
        return self.out_proj(self.b2(self.b1(h)))


class FourierTrunk2D(nn.Module):
    """Multi-scale 2D Fourier-feature MLP on continuous spatiotemporal coordinates."""
    def __init__(self, in_dim: int = 8, n_fourier: int = 48, hidden_dim: int = 128, latent_dim: int = 128):
        super().__init__()
        rng = torch.Generator().manual_seed(108)
        scales = torch.tensor([0.5, 1.0, 2.0, 4.0, 8.0, 12.0])
        per_scale = n_fourier // len(scales)
        B = torch.cat([torch.randn(in_dim, per_scale, generator=rng) * s for s in scales], dim=1)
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
        # x: (..., in_dim)
        proj = 2.0 * math.pi * torch.matmul(x, self.B_freq)
        return self.net(torch.cat([x, torch.sin(proj), torch.cos(proj)], dim=-1))


class STPIMIONet(nn.Module):
    """Spatiotemporal Physics-Informed Multi-Input Neural Operator."""
    def __init__(self, mu_base: torch.Tensor, latent_dim: int = 128):
        super().__init__()
        self.register_buffer("mu_base", mu_base.float())
        self.branch_wave = WaveformBranchST(latent_dim=latent_dim)
        self.branch_param = ParamBranchST(n_params=7, hidden_dim=128, latent_dim=latent_dim)
        self.trunk = FourierTrunk2D(in_dim=8, n_fourier=48, hidden_dim=128, latent_dim=latent_dim)
        self.head = nn.Sequential(
            nn.Linear(latent_dim * 2, 96),
            nn.GELU(),
            nn.Linear(96, 2),
        )

    def normalize_mu(self, mu: torch.Tensor) -> torch.Tensor:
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
        eta = eta_flow.unsqueeze(-1)
        c0 = torch.log1p(q_grid.clamp(min=0.0)) / math.log1p(700.0)
        c1 = torch.log1p(v_grid.clamp(min=0.0) / 250.0) / math.log1p(250000.0 / 250.0)
        c2 = torch.log1p((eta * v_grid).clamp(min=0.0) / 250.0) / math.log1p(250000.0 / 250.0)
        return torch.stack([c0, c1, c2], dim=1)

    @staticmethod
    def build_trunk_2d_features(
        t_q: torch.Tensor,     # (B, Nt)
        x_q: torch.Tensor,     # (Nx,)
        q_q: torch.Tensor,     # (B, Nt)
        v_q: torch.Tensor,     # (B, Nt)
        eta_flow: torch.Tensor # (B,)
    ) -> torch.Tensor:
        B, Nt = t_q.shape
        Nx = x_q.shape[0]
        eta = eta_flow.view(B, 1, 1)

        t_3d = t_q.unsqueeze(-1).expand(B, Nt, Nx)
        x_3d = x_q.view(1, 1, Nx).expand(B, Nt, Nx)
        q_3d = q_q.unsqueeze(-1).expand(B, Nt, Nx).clamp(min=0.0)
        v_3d = v_q.unsqueeze(-1).expand(B, Nt, Nx).clamp(min=0.0)
        v_eff = eta * v_3d

        t_norm = t_3d / T_MAX
        log_t = torch.log1p(t_3d / 100.0) / math.log1p(T_MAX / 100.0)
        v_norm = torch.log1p(v_3d / 250.0) / math.log1p(250000.0 / 250.0)
        v_eff_norm = torch.log1p(v_eff / 250.0) / math.log1p(250000.0 / 250.0)
        q_norm = torch.log1p(q_3d) / math.log1p(700.0)
        front_pos = torch.tanh(v_eff / 1500.0)
        x_minus_front = x_3d - front_pos
        local_pv = torch.log1p(v_eff / (250.0 * (x_3d + 0.05))) / math.log1p(250000.0 / 12.5)

        return torch.stack(
            [x_3d, t_norm, log_t, v_norm, v_eff_norm, q_norm, x_minus_front, local_pv],
            dim=-1,
        )  # (B, Nt, Nx, 8)

    def forward(
        self,
        q_grid: torch.Tensor,  # (B, Nt_grid)
        v_grid: torch.Tensor,  # (B, Nt_grid)
        mu: torch.Tensor,      # (B, 7)
        t_q: torch.Tensor,     # (B, Nt)
        x_q: torch.Tensor,     # (Nx,)
        q_q: torch.Tensor,     # (B, Nt)
        v_q: torch.Tensor,     # (B, Nt)
    ):
        eta = mu[:, 6]
        b1 = self.branch_wave(self.build_wave_features(q_grid, v_grid, eta))
        b2 = self.branch_param(self.normalize_mu(mu))
        bp = (b1 * b2).unsqueeze(1).unsqueeze(1)  # (B, 1, 1, P)

        tr_in = self.build_trunk_2d_features(t_q, x_q, q_q, v_q, eta)
        tau = self.trunk(tr_in)  # (B, Nt, Nx, P)
        h = torch.cat([bp * tau, tau], dim=-1)
        raw = self.head(h)  # (B, Nt, Nx, 2)

        t_3d = t_q.unsqueeze(-1)
        gate_y = 1.0 - torch.exp(-t_3d / 15.0)
        gate_q = 1.0 - torch.exp(-t_3d / 60.0)

        y_ch4 = 1.0 - gate_y * torch.sigmoid(raw[..., 0])
        qm_norm = 1.0 - gate_q * torch.sigmoid(raw[..., 1])
        return y_ch4, qm_norm
