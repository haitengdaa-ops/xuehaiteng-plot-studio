import { useEffect, useMemo, useRef, useState } from 'react'
import {
  SpatiotemporalCloudCanvas,
  type CloudCmap,
  type CloudLayout,
  type SpatiotemporalCloudHandle,
} from './SpatiotemporalCloudCanvas'
import { useNavigate } from 'react-router-dom'
import type { EChartsOption } from 'echarts'
import { echarts, type EChartsType } from '../charts/echartsSetup'
import { downloadText } from '../data/csv'
import { toSafeCsv } from '../data/csvSafe'
import {
  N2_B1_HIGH_COUNT,
  N2_B1_MAX_MB,
  N2_B1_MEAN_R2,
  N2_CASE_IDS,
  N2_CASES,
  N2_METRICS,
  N2_PARAMS_B1,
  paramsForTrack,
  type N2CaseId,
  type N2Params,
  type N2TrackId,
} from '../data/n2ecbmV3Data'
import {
  PI_CASES_1D,
  PI_CASES_2D,
  PI_CLOUD_CASES,
  PI_KPI,
  PI_SUMMARY_1D,
  PI_SUMMARY_2D,
} from '../data/piMionetData'
import { runN2Solve } from '../lib/n2ecbmClient'
import type { N2SolveResult } from '../lib/n2ecbmSolver'
import { useStudio } from '../state/StudioContext'

type ViewTab = 'curves' | 'contour' | 'metrics' | 'operator'
type CloudField = 'y' | 'qm'

const CASE_LABEL: Record<N2CaseId, string> = {
  constant: 'constant',
  cp: 'cp',
  sin120: 'sin120',
  sin100: 'sin100',
  sin80: 'sin80',
  ld120: 'ld120',
  ld100: 'ld100',
  ld80: 'ld80',
}

function ChartBox({ option, testId, tall }: { option: EChartsOption; testId: string; tall?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const chartRef = useRef<EChartsType | null>(null)
  useEffect(() => {
    if (!ref.current) return
    const chart = echarts.init(ref.current)
    chartRef.current = chart
    const resize = () => chart.resize()
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('resize', resize)
      chart.dispose()
      chartRef.current = null
    }
  }, [])
  useEffect(() => {
    chartRef.current?.setOption(option, true)
  }, [option])
  return <div ref={ref} className={tall ? 'n2-chart n2-chart-tall' : 'n2-chart'} data-testid={testId} />
}

function lineOption(title: string, t: number[], series: { name: string; data: number[]; dashed?: boolean }[]): EChartsOption {
  return {
    backgroundColor: '#ffffff',
    title: { text: title, left: 'center', top: 8, textStyle: { color: '#1A1A1A', fontSize: 13 } },
    tooltip: { trigger: 'axis' },
    legend: { top: 34, textStyle: { color: '#1A1A1A' } },
    grid: { left: 48, right: 18, top: 78, bottom: 36 },
    xAxis: { type: 'category', name: 't (min)', data: t.map((value) => String(value)), axisLabel: { color: '#1A1A1A' } },
    yAxis: { type: 'value', axisLabel: { color: '#1A1A1A' }, splitLine: { lineStyle: { color: '#E5E7EB' } } },
    series: series.map((item) => ({
      name: item.name,
      type: 'line',
      showSymbol: false,
      data: item.data,
      lineStyle: { width: 2, type: item.dashed ? 'dashed' : 'solid' },
    })),
  }
}

function overlayOption(
  title: string,
  series: { name: string; t: number[]; data: Array<number | null>; dashed?: boolean }[],
): EChartsOption {
  return {
    backgroundColor: '#ffffff',
    title: { text: title, left: 'center', top: 8, textStyle: { color: '#1A1A1A', fontSize: 13 } },
    tooltip: { trigger: 'axis' },
    legend: { top: 34, textStyle: { color: '#1A1A1A' } },
    grid: { left: 52, right: 18, top: 86, bottom: 40 },
    xAxis: { type: 'value', name: 't (min)', min: 0, max: 300, axisLabel: { color: '#1A1A1A' } },
    yAxis: { type: 'value', axisLabel: { color: '#1A1A1A' }, splitLine: { lineStyle: { color: '#E5E7EB' } } },
    series: series.map((item) => ({
      name: item.name,
      type: 'line',
      showSymbol: false,
      data: item.t.map((time, index) => [time, item.data[index]]),
      lineStyle: { width: 2, type: item.dashed ? 'dashed' : 'solid' },
    })),
  }
}

export function N2EcbmPanel() {
  const studio = useStudio()
  const navigate = useNavigate()
  const [caseId, setCaseId] = useState<N2CaseId>('constant')
  const [track, setTrack] = useState<N2TrackId>('B1')
  const [params, setParams] = useState<N2Params>({ ...N2_PARAMS_B1 })
  const [tab, setTab] = useState<ViewTab>('curves')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [live, setLive] = useState<N2SolveResult | null>(null)
  const [overlayOp, setOverlayOp] = useState(false)
  const [cloudField, setCloudField] = useState<CloudField>('y')
  const [cloudLayout, setCloudLayout] = useState<CloudLayout>('matrix')
  const [showIsolines, setShowIsolines] = useState(true)
  const [cloudCmap, setCloudCmap] = useState<CloudCmap>('default')
  const cloudRef = useRef<SpatiotemporalCloudHandle>(null)

  const series = N2_CASES[caseId]
  const baselineCh4 = track === 'A' ? series.ch4A : series.ch4B1
  const baselineR = track === 'A' ? series.rA : series.rB1
  const baselineQ = track === 'A' ? series.qMixA : series.qMixB1
  const modelCh4 = live?.ch4Pct ?? baselineCh4
  const modelR = live?.rSim ?? baselineR
  const modelQ = live?.qMix ?? baselineQ
  const metric = N2_METRICS.find((row) => row.case === caseId)
  const opCase = PI_CASES_1D[caseId]
  const stCase = PI_CASES_2D[caseId]

  const curveOption = useMemo(() => {
    if (!overlayOp) {
      return lineOption('CH₄% 突破曲线', series.tMin, [
        { name: '实验数据', data: series.ch4Exp },
        { name: '机理基准 / 浏览器数值解', data: modelCh4 },
        { name: 'v3 基准', data: baselineCh4, dashed: true },
      ])
    }
    return overlayOption('CH₄% 突破曲线', [
      { name: '实验数据', t: opCase.plot.tMin, data: opCase.plot.ch4Exp },
      { name: '机理基准 / 浏览器数值解', t: series.tMin, data: modelCh4 },
      { name: 'PI-MIONet 零样本', t: opCase.plot.tMin, data: opCase.plot.ch4Op, dashed: true },
    ])
  }, [baselineCh4, modelCh4, opCase, overlayOp, series])

  const rOption = useMemo(() => {
    if (!overlayOp) {
      return lineOption('累计采出率 R(t)', series.tMin, [
        { name: '实验数据', data: series.rExp },
        { name: '机理基准 / 浏览器数值解', data: modelR },
        { name: 'v3 基准', data: baselineR, dashed: true },
      ])
    }
    return overlayOption('累计采出率 R(t)', [
      { name: '实验数据', t: opCase.plot.tMin, data: opCase.plot.rExp },
      { name: '机理基准 / 浏览器数值解', t: series.tMin, data: modelR },
      { name: 'PI-MIONet 零样本', t: opCase.plot.tMin, data: opCase.plot.rOp, dashed: true },
    ])
  }, [baselineR, modelR, opCase, overlayOp, series])

  const qOption = useMemo(
    () =>
      lineOption('出口流量 Q_mix', series.tMin, [
        { name: '实验数据', data: series.qMixExp },
        { name: '机理基准 / 浏览器数值解', data: modelQ },
        { name: 'v3 基准', data: baselineQ, dashed: true },
      ]),
    [baselineQ, modelQ, series],
  )

  const fieldMetric = cloudField === 'y' ? stCase.yCh4 : stCase.qmNorm
  const cloudCaseReady = PI_CLOUD_CASES.includes(caseId)

  const setParam = (key: keyof N2Params, value: number) => {
    setLive(null)
    setTrack('custom')
    setParams((prev) => ({ ...prev, [key]: value }))
  }

  const restore = () => {
    setTrack('B1')
    setParams({ ...N2_PARAMS_B1 })
    setLive(null)
    setError('')
  }

  const run = async () => {
    setBusy(true)
    setError('')
    try {
      const result = await runN2Solve({
        tMin: series.tMin,
        qIn: series.qIn,
        ch4Exp: series.ch4Exp,
        rExp: series.rExp,
        params,
        nx: 24,
      })
      setLive(result)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '模拟失败')
    } finally {
      setBusy(false)
    }
  }

  const sendCurves = () => {
    studio.loadSheetTemplate('multi-line-ci', {
      columns: ['时间_min', '实验 CH4%', '实验下限', '实验上限', '模型 CH4%', '模型下限', '模型上限', 'R(t)', 'R下限', 'R上限'],
      rows: series.tMin.map((time, index) => [
        String(time),
        String(series.ch4Exp[index]),
        String(series.ch4Exp[index]),
        String(series.ch4Exp[index]),
        String(modelCh4[index]),
        String(modelCh4[index]),
        String(modelCh4[index]),
        String(modelR[index]),
        String(modelR[index]),
        String(modelR[index]),
      ]),
    })
    navigate('/studio')
  }

  const sendR2 = () => {
    studio.loadSheetTemplate('grouped-bar-error', {
      columns: ['注气模式', '对照组', '对照组SD', '实验组', '实验组SD', '显著性'],
      rows: N2_METRICS.map((row) => [row.case, row.trackA.r2Ch4.toFixed(4), '0', row.trackB1.r2Ch4.toFixed(4), '0', 'ns']),
    })
    navigate('/studio')
  }

  const sendOperator = () => {
    studio.loadSheetTemplate('grouped-bar-error', {
      columns: ['注气模式', '对照组', '对照组SD', '实验组', '实验组SD', '显著性'],
      rows: N2_CASE_IDS.map((id) => [
        id,
        PI_CASES_1D[id].bdfVsExp.r2_ch4.toFixed(4),
        '0',
        PI_CASES_1D[id].opVsExp.r2_ch4.toFixed(4),
        '0',
        'ns',
      ]),
    })
    navigate('/studio')
  }

  const exportSummary = () => {
    downloadText(
      'n2ecbm-8case-r2.csv',
      toSafeCsv(
        ['工况', 'Track A R²(CH4%)', 'Track B1 R²(CH4%)', 'Track A R²(R)', 'Track B1 R²(R)', 'Track B1 RMSE', 'Track B1 质量守恒'],
        N2_METRICS.map((row) => [row.case, row.trackA.r2Ch4, row.trackB1.r2Ch4, row.trackA.r2R, row.trackB1.r2R, row.trackB1.rmse, row.trackB1.mb]),
      ),
      'text/csv;charset=utf-8',
    )
  }

  const exportSeries = () => {
    downloadText(
      `n2ecbm-${caseId}.csv`,
      toSafeCsv(
        ['t_min', '实验 CH4%', '模型 CH4%', '实验 R', '模型 R', 'Q_mix'],
        series.tMin.map((time, index) => [time, series.ch4Exp[index], modelCh4[index], series.rExp[index], modelR[index], modelQ[index]]),
      ),
      'text/csv;charset=utf-8',
    )
  }

  const exportOperator = () => {
    downloadText(
      'pi-mionet-8case-zeroshot.csv',
      toSafeCsv(
        [
          '工况',
          'v3 BDF vs Exp R²(CH4%)',
          'PI-MIONet vs BDF R²(CH4%)',
          'PI-MIONet vs Exp R²(CH4%)',
          '2D y_CH4 R²',
          '2D y_CH4 RMSE_pp',
          '2D qm_norm R²',
          '2D qm_norm RMSE_pp',
          'BDF s',
          'PI-MIONet 1Hz ms',
          '1D 加速比',
          'ST-PI-MIONet ms',
          '2D 加速比',
        ],
        N2_CASE_IDS.map((id) => {
          const one = PI_CASES_1D[id]
          const two = PI_CASES_2D[id]
          return [
            id,
            one.bdfVsExp.r2_ch4,
            one.opVsBdf.r2_ch4,
            one.opVsExp.r2_ch4,
            two.yCh4.r2,
            two.yCh4.rmse_pp,
            two.qmNorm.r2,
            two.qmNorm.rmse_pp,
            one.timing.bdf_s,
            one.timing.op_1hz_ms,
            (one.timing.bdf_s * 1000) / one.timing.op_grid_ms,
            two.timing.op_2d_ms,
            (two.timing.bdf_s * 1000) / two.timing.op_2d_ms,
          ]
        }),
      ),
      'text/csv;charset=utf-8',
    )
  }

  const shownR2 = live?.r2Ch4 ?? (track === 'A' ? metric?.trackA.r2Ch4 : metric?.trackB1.r2Ch4) ?? 0
  const shownRR = live?.r2R ?? (track === 'A' ? metric?.trackA.r2R : metric?.trackB1.r2R) ?? 0
  const shownRmse = live?.rmse ?? (track === 'A' ? metric?.trackA.rmse : metric?.trackB1.rmse) ?? 0
  const shownMb = live?.mbCh4 ?? (track === 'A' ? metric?.trackA.mb : metric?.trackB1.mb) ?? 0
  const cpR2 = N2_METRICS.find((row) => row.case === 'cp')?.trackB1.r2Ch4 ?? 0
  const paramFields = [
    { key: 'kA', label: '大/中孔交换速率 (k_a)', unit: 's⁻¹', hint: '颗粒内大/中孔有限交换速率', value: params.kA },
    { key: 'dMEff', label: '微孔扩散系数 (D_m/R_m²)', unit: '×10⁻⁶ s⁻¹', hint: '颗粒内微孔 5 壳层球对称扩散', value: params.dMEff * 1e6 },
    { key: 'beta', label: '微孔吸附分配比 (β)', unit: '无量纲', hint: '微孔吸附位占总吸附位的分数', value: params.beta },
    { key: 'alphaL', label: '轴向弥散度 (α_L)', unit: 'm', hint: '粒间空隙轴向弥散度', value: params.alphaL },
    { key: 'fA', label: '颗粒大/中孔占比 (f_a)', unit: '无量纲', hint: '颗粒内大/中孔体积占锁定空隙的分数', value: params.fA },
    { key: 'vDeadMl', label: '出口死体积 (V_dead)', unit: 'mL', hint: '出口死体积，计入锁定空隙', value: params.vDeadMl },
    { key: 'rN2', label: 'N₂/CH₄ 扩散比 (r_N2)', unit: '无量纲', hint: '微孔中 N₂ 相对 CH₄ 的扩散比', value: params.rN2 },
    { key: 'etaFlow', label: '全局流量核销系数 (η_flow)', unit: '无量纲', hint: '注入流量系数：Track A 为 1，Track B1 为 0.5800', value: params.etaFlow },
  ] as const

  return (
    <div className="n2-panel" data-testid="n2-panel">
      <div className="n2-kpi-grid" data-testid="n2-kpis">
        <article className="n2-kpi-card">
          <span>当前突破曲线 R² (CH₄%)</span>
          <strong data-testid="n2-live-r2">{Number.isFinite(shownR2)?shownR2.toFixed(4):'—'}</strong>
          <small>RMSE {shownRmse.toFixed(3)} pp</small>
        </article>
        <article className="n2-kpi-card">
          <span>当前采出率 R² (R)</span>
          <strong>{Number.isFinite(shownRR)?shownRR.toFixed(4):'—'}</strong>
          <small>工况 {CASE_LABEL[caseId]}</small>
        </article>
        <article className="n2-kpi-card">
          <span>全 8 工况达标率</span>
          <strong>{N2_B1_HIGH_COUNT} / 8</strong>
          <small>R² ≥ 0.99 · B1 均值 {N2_B1_MEAN_R2.toFixed(4)} · cp {cpR2.toFixed(4)}</small>
        </article>
        <article className="n2-kpi-card">
          <span>CH₄ 质量守恒误差</span>
          <strong data-testid="n2-live-mb">{shownMb.toExponential(2)}</strong>
          <small>B1 全局 ≤ {N2_B1_MAX_MB.toExponential(1)}</small>
        </article>
      </div>

      <p className="physics-note">{live ? '当前结果：浏览器数值求解（非原 Python BDF）。' : track === 'custom' ? '自定义参数尚未运行；曲线和 KPI 仍显示归档 B1 基准，不代表当前参数。' : '当前结果：归档 Python BDF 基准。'}</p>
      {live && <p className="physics-note">N₂ 质量守恒误差 {live.mbN2.toExponential(2)}；接受步数 {live.acceptedSteps}；拒绝步数 {live.rejectedSteps}；初始 CH₄ 库存 {live.initialCh4Ml.toFixed(2)} mL；累计 N₂ 有效入流 {live.injectedN2Ml.toFixed(2)} mL。</p>}
      <details className="physics-panel" data-testid="n2-physics">
        <summary>物理控制方程与科学假设</summary>
        <ol>
          <li>
            体积锁定：颗粒煤填充床满足 <code>V_inter + V_a + V_dead = V_G = 253.32 mL</code>。
            初始 CH₄ 总库存 <code>M_∞ = 3316.28 mL</code>，其中吸附态 2037.97 mL、游离态 1278.31 mL。
            Stage 1 只描述颗粒煤填充床与颗粒内微纳双孔；应力相关的宏观通道演化留待后续阶段。
          </li>
          <li>
            粒间空隙 <code>V_inter</code> 中的一维轴向对流–弥散：二阶 TVD van Leer 通量、Perkins–Johnston 弥散
            <code>α_L</code>、Chapman–Enskog 型二元扩散，以及混合气黏度。机理源码通过 <code>mix_viscosity</code> 计算混合黏度。
          </li>
          <li>
            颗粒内大/中孔与粒间气相以有限速率 <code>k_a</code> 交换；当前浏览器求解器采用共享分母的竞争 Langmuir 表达式；与原 BDF 双位点本构的等价性尚未核验。
          </li>
          <li>
            颗粒内微孔按 5 个等体积壳层做球对称 Fick 扩散，特征速率为 <code>D_m/R_m²</code>；
            N₂ 相对 CH₄ 的微孔扩散比为 <code>r_N2</code>。
          </li>
          <li>
            Track A 使用严格闭式原入流 <code>η_flow = 1.0</code>。Track B1 使用全局流量亏空核销
            <code>η_flow = 0.5800</code>，只在 constant + cp 上联合标定，零逐工况调参。
            已验证 8 工况的 CH₄ 质量守恒误差 ≤ 7.2×10⁻¹⁴。出口死体积 <code>V_dead</code> 按摩尔守恒计入库存。
          </li>
        </ol>
      </details>

      <section className="compute-panel n2-param-panel">
        <div className="n2-param-toolbar">
          <div className="n2-param-selects">
            <label className="n2-field">
              <span>实验工况</span>
              <select disabled={busy} data-testid="n2-case" value={caseId} onChange={(event) => { setCaseId(event.target.value as N2CaseId); setLive(null) }}>
                {N2_CASE_IDS.map((id) => <option key={id} value={id}>{CASE_LABEL[id]}</option>)}
              </select>
            </label>
            <label className="n2-field">
              <span>标定模式</span>
              <select
                disabled={busy}
                data-testid="n2-track"
                value={track}
                onChange={(event) => {
                  const next = event.target.value as N2TrackId
                  setTrack(next)
                  setParams(paramsForTrack(next, params))
                  setLive(null)
                }}
              >
                <option value="B1">Track B1（η_flow = 0.5800，全局流量核销）</option>
                <option value="A">Track A（严格闭式 η_flow = 1.0）</option>
                <option value="custom">自定义参数</option>
              </select>
            </label>
          </div>
          <div className="n2-param-actions">
            <button type="button" className="n2-run-btn" data-testid="n2-run" disabled={busy} onClick={() => void run()}>
              {busy ? '正在模拟…' : '运行模拟计算'}
            </button>
            <button type="button" className="n2-restore-btn" data-testid="n2-restore" disabled={busy} onClick={restore}>恢复 v3 标定最优值</button>
          </div>
        </div>
        <div className="n2-param-grid">
          {paramFields.map((field) => (
            <label key={field.key} className="n2-param" title={field.hint}>
              <span className="n2-param-label">
                <span>{field.label}</span>
                <em>{field.unit}</em>
              </span>
              <input
                disabled={busy}
                data-testid={`n2-${field.key}`}
                type="number"
                step="any"
                value={Number(field.value.toPrecision(6))}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  setParam(field.key, field.key === 'dMEff' ? next / 1e6 : next)
                }}
              />
            </label>
          ))}
        </div>
        {error && <p className="auth-error" role="alert">{error}</p>}
      </section>

      <div className="compute-toolbar result-tabs">
        <button type="button" data-testid="n2-tab-curves" className={tab === 'curves' ? 'active' : ''} onClick={() => setTab('curves')}>突破与采出曲线对比</button>
        <button type="button" data-testid="n2-tab-contour" className={tab === 'contour' ? 'active' : ''} onClick={() => setTab('contour')}>二维 (x/L, t) 时空云图</button>
        <button type="button" data-testid="n2-tab-metrics" className={tab === 'metrics' ? 'active' : ''} onClick={() => setTab('metrics')}>全 8 工况 R² 指标与参数表</button>
        <button type="button" data-testid="n2-tab-operator" className={tab === 'operator' ? 'active' : ''} onClick={() => setTab('operator')}>PI-MIONet 神经算子零样本评测与加速比</button>
      </div>

      {tab === 'curves' && (
        <div className="n2-chart-grid">
          <div className="compute-toolbar">
            <label className="compute-select">
              <input
                type="checkbox"
                data-testid="n2-overlay-op"
                checked={overlayOp}
                onChange={(event) => setOverlayOp(event.target.checked)}
              />
              叠加 PI-MIONet 神经算子（零样本）
            </label>
            {overlayOp && (
              <span className="zero-badge" data-testid="n2-op-r2">
                零样本 R²(CH₄%) {opCase.opVsBdf.r2_ch4.toFixed(4)} vs BDF · {opCase.opVsExp.r2_ch4.toFixed(4)} vs 实验
              </span>
            )}
          </div>
          <ChartBox option={curveOption} testId="n2-chart-ch4" />
          <ChartBox option={rOption} testId="n2-chart-r" />
          <ChartBox option={qOption} testId="n2-chart-q" />
        </div>
      )}

      {tab === 'contour' && (
        <section className="compute-panel" data-testid="n2-cloud-panel">
          <div className="compute-toolbar">
            <button type="button" data-testid="n2-field-y" className={cloudField === 'y' ? 'inspector-btn active' : 'inspector-btn'} onClick={() => setCloudField('y')}>
              气相 CH₄ 浓度 y_CH4(x/L, t)
            </button>
            <button type="button" data-testid="n2-field-qm" className={cloudField === 'qm' ? 'inspector-btn active' : 'inspector-btn'} onClick={() => setCloudField('qm')}>
              微孔残余吸附率 q̄_m / q_40 (x/L, t)
            </button>
          </div>
          <div className="compute-toolbar">
            <button type="button" data-testid="n2-layout-matrix" className={cloudLayout === 'matrix' ? 'inspector-btn active' : 'inspector-btn'} onClick={() => setCloudLayout('matrix')}>
              4×3 论文全览图
            </button>
            <button type="button" data-testid="n2-layout-triple" className={cloudLayout === 'triple' ? 'inspector-btn active' : 'inspector-btn'} onClick={() => setCloudLayout('triple')}>
              当前工况三联图
            </button>
            <label className="compute-select">
              <input type="checkbox" data-testid="n2-isolines" checked={showIsolines} onChange={(event) => setShowIsolines(event.target.checked)} />
              显示等值线 20/50/80%
            </label>
            <label className="compute-select">配色
              <select data-testid="n2-cmap" value={cloudCmap} onChange={(event) => setCloudCmap(event.target.value as CloudCmap)}>
                <option value="default">默认科研配色 Viridis/Plasma</option>
                <option value="viridis">Viridis</option>
                <option value="plasma">Plasma</option>
                <option value="turbo">Turbo</option>
              </select>
            </label>
            <button type="button" className="inspector-btn" data-testid="n2-export-cloud" onClick={() => cloudRef.current?.exportPng()}>
              导出高清 PNG
            </button>
            <span className="zero-badge" data-testid="n2-cloud-metric">
              2D R² {fieldMetric.r2.toFixed(4)} · RMSE {fieldMetric.rmse_pp.toFixed(3)} pp · 101×40
            </span>
          </div>
          <p className="physics-note">
            横轴为注氮时间 t，纵轴为无量纲轴向位置 x/L（底部入口，顶部出口）。微孔残余吸附前沿落后于气相突破前沿。云图由已保存的 51×20 场作双线性插值；R² 与 RMSE 仍按完整 101×40 网格给出。
          </p>
          {cloudLayout === 'triple' && !cloudCaseReady ? (
            <p className="inspector-hint" data-testid="n2-cloud-missing">
              该工况的零样本 2D 指标已给出，但基准结果只保存了 constant、cp、sin120、ld120 的云图场。
            </p>
          ) : (
            <SpatiotemporalCloudCanvas
              ref={cloudRef}
              field={cloudField}
              layout={cloudLayout}
              caseId={caseId}
              showIsolines={showIsolines}
              cmap={cloudCmap}
            />
          )}
        </section>
      )}

      {tab === 'metrics' && (
        <section className="compute-panel" data-testid="n2-metrics-table">
          <div className="table-scroll">
            <table className="compute-table">
              <thead>
                <tr>
                  <th>工况</th>
                  <th>B1 R²(CH₄%)</th>
                  <th>A R²(CH₄%)</th>
                  <th>B1 R²(R)</th>
                  <th>A R²(R)</th>
                  <th>B1 RMSE</th>
                  <th>B1 守恒误差</th>
                </tr>
              </thead>
              <tbody>
                {N2_METRICS.map((row) => (
                  <tr key={row.case} className={row.trackB1.r2Ch4 >= 0.99 ? 'n2-good' : ''}>
                    <td>{row.case}</td>
                    <td>{row.trackB1.r2Ch4.toFixed(5)}</td>
                    <td>{row.trackA.r2Ch4.toFixed(5)}</td>
                    <td>{row.trackB1.r2R.toFixed(5)}</td>
                    <td>{row.trackA.r2R.toFixed(5)}</td>
                    <td>{row.trackB1.rmse.toFixed(3)}</td>
                    <td>{row.trackB1.mb.toExponential(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="physics-note">
            Track B1 参数：k_a={N2_PARAMS_B1.kA} s⁻¹，D_m/R_m²={N2_PARAMS_B1.dMEff.toExponential(3)} s⁻¹，β={N2_PARAMS_B1.beta}，α_L={N2_PARAMS_B1.alphaL} m，f_a={N2_PARAMS_B1.fA}，V_dead={N2_PARAMS_B1.vDeadMl} mL，r_N2={N2_PARAMS_B1.rN2}，η_flow={N2_PARAMS_B1.etaFlow.toFixed(4)}
          </p>
        </section>
      )}

      {tab === 'operator' && (
        <section className="compute-panel" data-testid="n2-operator-panel">
          <div className="metric-strip compute-metrics" data-testid="n2-op-kpis">
            <div><span>1D R²(CH₄%) vs BDF</span><strong>{PI_KPI.r2Ch4VsBdf.toFixed(4)}</strong></div>
            <div><span>1D R²(CH₄%) vs Exp</span><strong>{PI_KPI.r2Ch4VsExp.toFixed(4)}</strong></div>
            <div><span>2D R² 气相</span><strong>{PI_KPI.r2YCh4.toFixed(4)}</strong></div>
            <div><span>2D R² 微孔</span><strong>{PI_KPI.r2QmNorm.toFixed(4)}</strong></div>
            <div><span>单工况加速 1D</span><strong>{PI_KPI.speedup1d}×</strong></div>
            <div><span>2D 全场加速</span><strong>{PI_KPI.speedup2d}×</strong></div>
            <div><span>100 工况批量</span><strong>{PI_KPI.speedupBatch100.toLocaleString('en-US')}×</strong></div>
            <div><span>批量耗时</span><strong>{PI_KPI.batchMsPerCase.toFixed(3)} ms/case</strong></div>
            <div><span>检查点</span><strong>{PI_KPI.checkpointMb.toFixed(1)} MB</strong></div>
          </div>
          <p className="zero-badge" data-testid="n2-zero-leak">8 组实验标签未直接用于神经网络训练（B1 参数已用部分工况标定）</p>
          <p className="physics-note">
            训练 {PI_SUMMARY_1D.n_train}+{PI_SUMMARY_1D.n_val} 条合成轨迹；2D 训练 {PI_SUMMARY_2D.n_train}+{PI_SUMMARY_2D.n_val}。
            原始均值：PI-MIONet vs BDF R²(CH₄%) = {PI_SUMMARY_1D.mean_op_vs_bdf_r2_ch4.toFixed(6)}，
            vs 实验 = {PI_SUMMARY_1D.mean_op_vs_exp_r2_ch4.toFixed(6)}；
            气相 R² = {PI_SUMMARY_2D.mean_y_ch4_r2.toFixed(6)}，微孔 R² = {PI_SUMMARY_2D.mean_qm_norm_r2.toFixed(6)}。
          </p>
          <div className="table-scroll">
            <table className="compute-table" data-testid="n2-operator-table">
              <thead>
                <tr>
                  <th>工况</th>
                  <th>v3 BDF vs Exp</th>
                  <th>PI-MIONet vs BDF</th>
                  <th>PI-MIONet vs Exp</th>
                  <th>2D y_CH4 R²</th>
                  <th>2D qm_norm R²</th>
                  <th>BDF s</th>
                  <th>算子 ms</th>
                  <th>加速比</th>
                </tr>
              </thead>
              <tbody>
                {N2_CASE_IDS.map((id) => {
                  const one = PI_CASES_1D[id]
                  const two = PI_CASES_2D[id]
                  return (
                    <tr key={id}>
                      <td>{id}</td>
                      <td>{one.bdfVsExp.r2_ch4.toFixed(4)}</td>
                      <td>{one.opVsBdf.r2_ch4.toFixed(4)}</td>
                      <td>{one.opVsExp.r2_ch4.toFixed(4)}</td>
                      <td>{two.yCh4.r2.toFixed(4)}</td>
                      <td>{two.qmNorm.r2.toFixed(4)}</td>
                      <td>{one.timing.bdf_s.toFixed(3)}</td>
                      <td>{one.timing.op_grid_ms.toFixed(2)}</td>
                      <td>{((one.timing.bdf_s * 1000) / one.timing.op_grid_ms).toFixed(1)}×</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="compute-toolbar">
            <button type="button" className="inspector-btn" data-testid="n2-export-operator" onClick={exportOperator}>导出神经算子 8 工况 CSV</button>
            <button type="button" className="inspector-btn" data-testid="n2-plot-operator" onClick={sendOperator}>将神经算子 8 工况对比送去绘图</button>
          </div>
        </section>
      )}

      <div className="compute-toolbar">
        <button type="button" className="inspector-btn" data-testid="n2-export-summary" onClick={exportSummary}>导出 8 工况 CSV</button>
        <button type="button" className="inspector-btn" data-testid="n2-export-series" onClick={exportSeries}>导出当前工况 CSV</button>
        <button type="button" className="inspector-btn" data-testid="n2-plot-curves" onClick={sendCurves}>将当前工况曲线送去绘图</button>
        <button type="button" className="inspector-btn" data-testid="n2-plot-r2" onClick={sendR2}>将 8 工况 R² 对比送去绘图</button>
      </div>
    </div>
  )
}
