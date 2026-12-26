import { useEffect, useMemo, useRef, useState } from 'react'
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
  N2_CONTOURS_A,
  N2_CONTOURS_B1,
  N2_METRICS,
  N2_PARAMS_B1,
  paramsForTrack,
  type N2CaseId,
  type N2Contour,
  type N2Params,
  type N2TrackId,
} from '../data/n2ecbmV3Data'
import { runN2Solve } from '../lib/n2ecbmClient'
import type { N2SolveResult } from '../lib/n2ecbmSolver'
import { useStudio } from '../state/StudioContext'

type ViewTab = 'curves' | 'contour' | 'metrics'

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

function ChartBox({ option, testId }: { option: EChartsOption; testId: string }) {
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
  return <div ref={ref} className="n2-chart" data-testid={testId} />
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

function contourOption(contour: N2Contour): EChartsOption {
  const data: [number, number, number][] = []
  contour.qm_ch4.forEach((row, ti) => {
    row.forEach((value, xi) => data.push([xi, ti, Number(value.toFixed(5))]))
  })
  return {
    backgroundColor: '#ffffff',
    tooltip: {
      formatter: (params) => {
        const item = Array.isArray(params) ? params[0] : params
        const value = item && 'data' in item ? (item.data as [number, number, number]) : null
        if (!value) return ''
        return `x/L ${contour.x_over_L[value[0]]?.toFixed(3)}<br/>t ${contour.t_min[value[1]]?.toFixed(1)} min<br/>q_CH4 ${value[2]}`
      },
    },
    grid: { left: 52, right: 72, top: 28, bottom: 40 },
    xAxis: { type: 'category', name: 'x/L', data: contour.x_over_L.map((value) => value.toFixed(2)), axisLabel: { color: '#1A1A1A' } },
    yAxis: { type: 'category', name: 't (min)', data: contour.t_min.map((value) => value.toFixed(0)), axisLabel: { color: '#1A1A1A' } },
    visualMap: { min: Math.min(...data.map((item) => item[2])), max: Math.max(...data.map((item) => item[2])), right: 8, top: 40, textStyle: { color: '#1A1A1A' } },
    series: [{ type: 'heatmap', data, emphasis: { itemStyle: { borderColor: '#111', borderWidth: 1 } } }],
  }
}

function baselineContour(caseId: N2CaseId, track: N2TrackId): N2Contour | null {
  const source = track === 'A' ? N2_CONTOURS_A[caseId] : N2_CONTOURS_B1[caseId]
  return source ?? null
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

  const series = N2_CASES[caseId]
  const baselineCh4 = track === 'A' ? series.ch4A : series.ch4B1
  const baselineR = track === 'A' ? series.rA : series.rB1
  const baselineQ = track === 'A' ? series.qMixA : series.qMixB1
  const modelCh4 = live?.ch4Pct ?? baselineCh4
  const modelR = live?.rSim ?? baselineR
  const modelQ = live?.qMix ?? baselineQ
  const metric = N2_METRICS.find((row) => row.case === caseId)
  const liveContour: N2Contour | null = live
    ? { t_min: live.contour.tMin, x_over_L: live.contour.xOverL, pf_ch4_mpa: live.contour.pfCh4Mpa, qm_ch4: live.contour.qmCh4 }
    : baselineContour(caseId, track)

  const curveOption = useMemo(
    () =>
      lineOption('CH₄% 突破曲线', series.tMin, [
        { name: '实验', data: series.ch4Exp },
        { name: '当前模拟', data: modelCh4 },
        { name: 'v3 基准', data: baselineCh4, dashed: true },
      ]),
    [baselineCh4, modelCh4, series],
  )
  const rOption = useMemo(
    () =>
      lineOption('累计采出率 R(t)', series.tMin, [
        { name: '实验', data: series.rExp },
        { name: '当前模拟', data: modelR },
        { name: 'v3 基准', data: baselineR, dashed: true },
      ]),
    [baselineR, modelR, series],
  )
  const qOption = useMemo(
    () =>
      lineOption('出口流量 Q_mix', series.tMin, [
        { name: '实验', data: series.qMixExp },
        { name: '当前模拟', data: modelQ },
        { name: 'v3 基准', data: baselineQ, dashed: true },
      ]),
    [baselineQ, modelQ, series],
  )
  const heatOption = useMemo(() => (liveContour ? contourOption(liveContour) : null), [liveContour])

  const setParam = (key: keyof N2Params, value: number) => {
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

  const shownR2 = live?.r2Ch4 ?? (track === 'A' ? metric?.trackA.r2Ch4 : metric?.trackB1.r2Ch4) ?? 0
  const shownRR = live?.r2R ?? (track === 'A' ? metric?.trackA.r2R : metric?.trackB1.r2R) ?? 0
  const shownRmse = live?.rmse ?? (track === 'A' ? metric?.trackA.rmse : metric?.trackB1.rmse) ?? 0
  const shownMb = live?.mbCh4 ?? (track === 'A' ? metric?.trackA.mb : metric?.trackB1.mb) ?? 0

  return (
    <div className="n2-panel" data-testid="n2-panel">
      <div className="metric-strip compute-metrics" data-testid="n2-kpis">
        <div><span>7/8 工况 R²≥0.99</span><strong>{N2_B1_HIGH_COUNT}/8</strong></div>
        <div><span>B1 平均 R²</span><strong>{N2_B1_MEAN_R2.toFixed(4)}</strong></div>
        <div><span>cp R²</span><strong>0.9875</strong></div>
        <div><span>B1 质量守恒</span><strong>≤ {N2_B1_MAX_MB.toExponential(1)}</strong></div>
        <div><span>当前 R²(CH₄%)</span><strong data-testid="n2-live-r2">{shownR2.toFixed(4)}</strong></div>
        <div><span>当前 R²(R)</span><strong>{shownRR.toFixed(4)}</strong></div>
        <div><span>RMSE</span><strong>{shownRmse.toFixed(3)}</strong></div>
        <div><span>CH₄ 守恒误差</span><strong data-testid="n2-live-mb">{shownMb.toExponential(2)}</strong></div>
      </div>

      <section className="compute-panel">
        <div className="compute-toolbar">
          <label className="compute-select">工况
            <select data-testid="n2-case" value={caseId} onChange={(event) => { setCaseId(event.target.value as N2CaseId); setLive(null) }}>
              {N2_CASE_IDS.map((id) => <option key={id} value={id}>{CASE_LABEL[id]}</option>)}
            </select>
          </label>
          <label className="compute-select">标定
            <select
              data-testid="n2-track"
              value={track}
              onChange={(event) => {
                const next = event.target.value as N2TrackId
                setTrack(next)
                setParams(paramsForTrack(next, params))
                setLive(null)
              }}
            >
              <option value="B1">Track B1（全局流量校正最优）</option>
              <option value="A">Track A（严格闭式 η=1.0）</option>
              <option value="custom">自定义参数</option>
            </select>
          </label>
          {([
            ['kA', 'k_a (s⁻¹)', params.kA],
            ['dMEff', 'D_m/R_m² (×10⁻⁶ s⁻¹)', params.dMEff * 1e6],
            ['beta', 'beta', params.beta],
            ['alphaL', 'alpha_L (m)', params.alphaL],
            ['fA', 'f_a', params.fA],
            ['vDeadMl', 'V_dead (mL)', params.vDeadMl],
            ['rN2', 'r_N2', params.rN2],
            ['etaFlow', 'eta_flow', params.etaFlow],
          ] as const).map(([key, label, value]) => (
            <label key={key} className="compute-select">
              {label}
              <input
                data-testid={`n2-${key}`}
                type="number"
                step="any"
                value={Number(value.toPrecision(6))}
                onChange={(event) => {
                  const next = Number(event.target.value)
                  setParam(key, key === 'dMEff' ? next / 1e6 : next)
                }}
              />
            </label>
          ))}
          <button type="button" className="inspector-btn" data-testid="n2-run" disabled={busy} onClick={() => void run()}>
            {busy ? '正在模拟…' : '运行模拟计算'}
          </button>
          <button type="button" className="inspector-btn" data-testid="n2-restore" onClick={restore}>恢复 v3 标定最优值</button>
        </div>
        {error && <p className="auth-error" role="alert">{error}</p>}
      </section>

      <div className="compute-toolbar result-tabs">
        <button type="button" data-testid="n2-tab-curves" className={tab === 'curves' ? 'active' : ''} onClick={() => setTab('curves')}>突破与采出曲线对比</button>
        <button type="button" data-testid="n2-tab-contour" className={tab === 'contour' ? 'active' : ''} onClick={() => setTab('contour')}>轴向-时间云图</button>
        <button type="button" data-testid="n2-tab-metrics" className={tab === 'metrics' ? 'active' : ''} onClick={() => setTab('metrics')}>全 8 工况 R² 指标与参数表</button>
      </div>

      {tab === 'curves' && (
        <div className="n2-chart-grid">
          <ChartBox option={curveOption} testId="n2-chart-ch4" />
          <ChartBox option={rOption} testId="n2-chart-r" />
          <ChartBox option={qOption} testId="n2-chart-q" />
        </div>
      )}
      {tab === 'contour' && (
        <section className="compute-panel">
          {heatOption ? <ChartBox option={heatOption} testId="n2-chart-contour" /> : <p className="inspector-hint">该工况暂无基准云图，请运行模拟计算生成。</p>}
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
          <p className="inspector-hint">
            Track B1 参数：k_a={N2_PARAMS_B1.kA} s⁻¹，D_m/R_m²={N2_PARAMS_B1.dMEff.toExponential(3)} s⁻¹，β={N2_PARAMS_B1.beta}，α_L={N2_PARAMS_B1.alphaL} m，f_a={N2_PARAMS_B1.fA}，V_dead={N2_PARAMS_B1.vDeadMl} mL，r_N2={N2_PARAMS_B1.rN2}，η={N2_PARAMS_B1.etaFlow}
          </p>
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
