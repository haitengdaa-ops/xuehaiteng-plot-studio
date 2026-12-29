import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PaperTable } from '../components/PaperTable'
import { downloadText, readTableFile } from '../data/csv'
import { toSafeCsv } from '../data/csvSafe'
import { clonePaperStages, PAPER_FINGERPRINT, paperFingerprint } from '../data/paper'
import { sheetToPaperStages, stagesToWideRows } from '../data/paperIo'
import { topsisDetail, evaluateGeneral, GENERAL_SAMPLE, stageWeightRows, type GeneralAlgorithm, type IndicatorDirection } from '../engine/generalEval'
import { N2EcbmPanel } from '../components/N2EcbmPanel'
import { useStudio } from '../state/StudioContext'
import type { TemplateId } from '../types'

type ResultTab = 'weights' | 'scores' | 'decay'
type StageFilter = '全部' | 'S1' | 'S2' | 'S3' | 'S4' | 'T0'

const PLOT_ACTIONS: { id: TemplateId; label: string }[] = [
  { id: 'e-critic-heatmap', label: '生成热力图' },
  { id: 'stage-mean-decay', label: '生成衰减图' },
  { id: 'critic-weights', label: '生成权重图' },
  { id: 'mc-winrate', label: '生成胜率图' },
]

function fmt(value: number, digits = 4): string {
  return Number.isFinite(value)?value.toFixed(digits):'—'
}

export function ComputePage() {
  const studio = useStudio()
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const generalFileRef = useRef<HTMLInputElement>(null)
  const [module, setModule] = useState<'n2' | 'ecritic'>('n2')
  const [mode, setMode] = useState<'paper' | 'general'>('paper')
  const [tab, setTab] = useState<ResultTab>('weights')
  const [stageFilter, setStageFilter] = useState<StageFilter>('全部')
  const [weightStage, setWeightStage] = useState(studio.stages[1]?.id ?? 'S1')
  const [scoreSort, setScoreSort] = useState<'none' | 'desc' | 'asc'>('none')
  const [inputOpen, setInputOpen] = useState(true)
  const [error, setError] = useState('')
  const [generalIndicators, setGeneralIndicators] = useState(GENERAL_SAMPLE.indicators)
  const [generalDirections, setGeneralDirections] = useState<IndicatorDirection[]>(GENERAL_SAMPLE.directions)
  const [generalRows, setGeneralRows] = useState(GENERAL_SAMPLE.rows)
  const [algorithm, setAlgorithm] = useState<GeneralAlgorithm>('e-critic')

  const evaluation = studio.evaluation
  const weightStageData = studio.stages.find((stage) => stage.id === weightStage) ?? studio.stages[0]
  const weightEval = evaluation.stages.find((stage) => stage.id === weightStageData?.id)
  const weightRows = weightStageData && weightEval
    ? stageWeightRows(weightStageData.indicators, weightStageData.values, weightEval.weights)
    : []

  const scoreRows = useMemo(() => {
    const rows = evaluation.stages.flatMap((stage, stageIndex) => {
      const detail = topsisDetail(studio.stages[stageIndex]?.values ?? [], stage.weights)
      const ranked = stage.e
        .map((score, index) => ({ index, score }))
        .sort((left, right) => right.score - left.score)
      const rankOf = new Map<number,number>()
      let rank=1
      ranked.forEach((item,i)=>{if(i>0&&Math.abs(item.score-ranked[i-1].score)>1e-12)rank=i+1;rankOf.set(item.index,rank)})
      return stage.modes.map((strategy, index) => ({
        stage: stage.id,
        strategy,
        dPlus: detail[index]?.dPlus ?? 0,
        dMinus: detail[index]?.dMinus ?? 0,
        score: stage.e[index] ?? 0,
        grade: evaluation.grades[stageIndex]?.[index] ?? '',
        rank: rankOf.get(index) ?? index + 1,
      }))
    })
    const filtered = stageFilter === '全部' ? rows : rows.filter((row) => row.stage === stageFilter)
    if (scoreSort === 'none') return filtered
    return [...filtered].sort((left, right) => (scoreSort === 'desc' ? right.score - left.score : left.score - right.score))
  }, [evaluation, scoreSort, stageFilter, studio.stages])

  const decayRows = evaluation.stages.map((stage) => {
    const bestIndex = stage.e.reduce((best, score, index) => (score > stage.e[best] ? index : best), 0)
    const rates = studio.winrate[stage.id] ?? {}
    const bestWin = Object.entries(rates).sort((left, right) => right[1] - left[1])[0]
    const mean = stage.e.reduce((sum, value) => sum + value, 0) / Math.max(stage.e.length, 1)
    return {
      stage: stage.id,
      mean,
      best: stage.modes[bestIndex] ?? '',
      bestWin: bestWin?.[0] ?? '',
      rates,
    }
  })

  const general = useMemo(
    () => { try { return evaluateGeneral(
        generalRows.map((row) => row.name),
        generalIndicators,
        generalRows.map((row) => row.values),
        generalDirections,
        algorithm,
      ) } catch { return {weights:[],ranks:[]} } },
    [algorithm, generalDirections, generalIndicators, generalRows],
  )

  const metrics = [
    ['G0', fmt(evaluation.g0)],
    ['Ⅰ/Ⅱ 阈值', fmt(evaluation.tProfitHigh)],
    ['Ⅱ/Ⅲ 阈值', fmt(evaluation.tProfitLow)],
    ['Ⅳ/Ⅴ 阈值', fmt(evaluation.tLoss)],
    ['盈利 GVF', fmt(evaluation.profitGvf)],
    ['亏损 GVF', fmt(evaluation.lossGvf)],
  ]

  const exportWeights = () => {
    const rows = evaluation.stages.flatMap((stage, stageIndex) => {
      const source = studio.stages[stageIndex]
      return stageWeightRows(source.indicators, source.values, stage.weights).map((row) => [
        stage.id,
        row.name,
        fmt(row.entropy, 6),
        fmt(row.critic, 6),
        fmt(row.combined, 6),
      ])
    })
    downloadText('e-critic-weights.csv', toSafeCsv(['阶段', '指标', 'w_E', 'w_C', 'w_j'], rows), 'text/csv;charset=utf-8')
  }

  const exportScores = () => {
    const rows = evaluation.stages.flatMap((stage, stageIndex) => {
      const detail = topsisDetail(studio.stages[stageIndex]?.values ?? [], stage.weights)
      return stage.modes.map((strategy, index) => [
        stage.id,
        strategy,
        fmt(detail[index]?.dPlus ?? 0, 6),
        fmt(detail[index]?.dMinus ?? 0, 6),
        fmt(stage.e[index] ?? 0, 6),
        evaluation.grades[stageIndex]?.[index] ?? '',
      ])
    })
    downloadText('e-critic-scores.csv', toSafeCsv(['阶段', '策略', 'D+', 'D-', 'E', '分级'], rows), 'text/csv;charset=utf-8')
  }

  const openPlot = (templateId: TemplateId) => {
    const preset = paperFingerprint(studio.stages) === PAPER_FINGERPRINT && studio.sampleCount === 20000 && studio.usePresetWinrate
    studio.applyComputedPlot(templateId, {
      sampleCount: studio.sampleCount,
      winrate: preset ? null : studio.winrate,
    })
    navigate('/studio')
  }

  const importPaper = async (file: File) => {
    try {
      studio.setStages(sheetToPaperStages(await readTableFile(file)))
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '导入失败')
    }
  }

  const importGeneral = async (file: File) => {
    try {
      const sheet = await readTableFile(file)
      const indicators = sheet.columns.slice(1)
      if (indicators.length === 0) throw new Error('通用表格至少需要一个指标列')
      setGeneralIndicators(indicators)
      setGeneralDirections(indicators.map(() => 1))
      setGeneralRows(
        sheet.rows.map((row, index) => ({
          name: row[0] || `方案${index + 1}`,
          values: indicators.map((_, col) => {
            const value = Number(row[col + 1])
            if (!Number.isFinite(value)) throw new Error('指标值必须是数字')
            return value
          }),
        })),
      )
      setError('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '导入失败')
    }
  }

  return (
    <div className="page compute-page">
      <div className="compute-head">
        <div>
          <p className="eyebrow">模型计算</p>
          <h1>计算工作台</h1>
        </div>
        <div className="compute-modes" role="tablist" aria-label="计算模块">
          <button type="button" data-testid="module-n2" className={module === 'n2' ? 'active' : ''} onClick={() => setModule('n2')}>
            颗粒煤双孔扩散 N₂-ECBM
          </button>
          <button type="button" data-testid="module-ecritic" className={module === 'ecritic' ? 'active' : ''} onClick={() => setModule('ecritic')}>
            E-CRITIC-TOPSIS 综合评价
          </button>
        </div>
      </div>

      {module === 'n2' ? <N2EcbmPanel /> : (
      <>
      <div className="compute-modes" role="tablist" aria-label="计算模式">
        <button type="button" data-testid="mode-paper" className={mode === 'paper' ? 'active' : ''} onClick={() => setMode('paper')}>
          论文同款 E-CRITIC-TOPSIS
        </button>
        <button type="button" data-testid="mode-general" className={mode === 'general' ? 'active' : ''} onClick={() => setMode('general')}>
          通用综合评价计算
        </button>
      </div>

      {error && <p className="auth-error" role="alert">{error}</p>}

      {mode === 'paper' ? (
        <>
          <section className="compute-panel">
            <div className="compute-toolbar">
              <button type="button" className="inspector-btn" onClick={() => setInputOpen((value) => !value)}>
                {inputOpen ? '收起数据表' : '展开数据表'}
              </button>
              <button type="button" className="inspector-btn" data-testid="import-paper" onClick={() => fileRef.current?.click()}>
                导入 CSV/XLSX
              </button>
              <button
                type="button"
                className="inspector-btn"
                data-testid="download-sample"
                onClick={() => {
                  const sample = stagesToWideRows(clonePaperStages())
                  downloadText('paper-sample.csv', toSafeCsv(sample.columns, sample.rows), 'text/csv;charset=utf-8')
                }}
              >
                下载示例 CSV
              </button>
              <button type="button" className="inspector-btn" data-testid="reset-paper" onClick={() => studio.setStages(clonePaperStages())}>
                重置论文数据
              </button>
              <button
                type="button"
                className="inspector-btn"
                data-testid="recompute"
                onClick={() => studio.runMonteCarlo()}
                disabled={studio.mcBusy}
              >
                {studio.mcBusy ? '正在计算…' : '重新计算'}
              </button>
              <span className="inspector-hint">{studio.usePresetWinrate?'论文历史预设胜率（非本次重算）':'当前经济约束 E 胜率'}</span>
              <label className="compute-select">
                蒙特卡洛
                <select
                  data-testid="mc-samples"
                  value={studio.sampleCount}
                  onChange={(event) => {
                    const count = Number(event.target.value)
                    studio.setSampleCount(count)
                    window.setTimeout(() => studio.runMonteCarlo(), 0)
                  }}
                >
                  <option value={5000}>5,000 次</option>
                  <option value={20000}>20,000 次</option>
                </select>
              </label>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.xlsx,.xls,text/csv"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void importPaper(file)
                  event.target.value = ''
                }}
              />
            </div>
            {inputOpen && <PaperTable stages={studio.stages} onChange={studio.setStages} />}
          </section>

          <div className="metric-strip compute-metrics" data-testid="compute-metrics">
            {metrics.map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>

          <div className="compute-toolbar result-tabs" role="tablist" aria-label="计算结果">
            <button type="button" data-testid="tab-weights" className={tab === 'weights' ? 'active' : ''} onClick={() => setTab('weights')}>客观权重表</button>
            <button type="button" data-testid="tab-scores" className={tab === 'scores' ? 'active' : ''} onClick={() => setTab('scores')}>工况综合得分与分级表</button>
            <button type="button" data-testid="tab-decay" className={tab === 'decay' ? 'active' : ''} onClick={() => setTab('decay')}>阶段衰减与蒙特卡洛胜率</button>
          </div>

          {tab === 'weights' && (
            <section className="compute-panel" data-testid="weights-panel">
              <div className="stage-switch" role="tablist" aria-label="权重阶段">
                {studio.stages.map((stage) => (
                  <button key={stage.id} type="button" className={stage.id === weightStage ? 'active' : ''} onClick={() => setWeightStage(stage.id)}>
                    {stage.id}
                  </button>
                ))}
              </div>
              <div className="table-scroll">
                <table className="compute-table">
                  <thead>
                    <tr>
                      <th>指标</th>
                      <th>w_E</th>
                      <th>w_C</th>
                      <th>w_j</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weightRows.map((row) => (
                      <tr key={row.name}>
                        <td>{row.name}</td>
                        <td>{fmt(row.entropy, 6)}</td>
                        <td>{fmt(row.critic, 6)}</td>
                        <td>{fmt(row.combined, 6)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === 'scores' && (
            <section className="compute-panel" data-testid="scores-panel">
              <div className="compute-toolbar">
                {(['全部', 'S1', 'S2', 'S3', 'S4', 'T0'] as StageFilter[]).map((item) => (
                  <button key={item} type="button" className={`inspector-btn${stageFilter === item ? ' active' : ''}`} onClick={() => setStageFilter(item)}>
                    {item}
                  </button>
                ))}
                <button
                  type="button"
                  className="inspector-btn"
                  data-testid="sort-score"
                  onClick={() => setScoreSort((value) => (value === 'desc' ? 'asc' : 'desc'))}
                >
                  按得分排序
                </button>
              </div>
              <div className="table-scroll">
                <table className="compute-table">
                  <thead>
                    <tr>
                      <th>阶段</th>
                      <th>策略</th>
                      <th>D+</th>
                      <th>D-</th>
                      <th>E</th>
                      <th>分级</th>
                      <th>阶段排名</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scoreRows.map((row) => (
                      <tr key={`${row.stage}-${row.strategy}`}>
                        <td>{row.stage}</td>
                        <td>{row.strategy}</td>
                        <td>{fmt(row.dPlus, 4)}</td>
                        <td>{fmt(row.dMinus, 4)}</td>
                        <td>{fmt(row.score, 4)}</td>
                        <td><span className={`grade-pill grade-${row.grade}`}>{row.grade}</span></td>
                        <td>{row.rank}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === 'decay' && (
            <section className="compute-panel" data-testid="decay-panel">
              <div className="table-scroll">
                <table className="compute-table">
                  <thead>
                    <tr>
                      <th>阶段</th>
                      <th>阶段均值 Ē_s</th>
                      <th>最优策略</th>
                      <th>最高胜率策略</th>
                      <th>蒙特卡洛胜率</th>
                    </tr>
                  </thead>
                  <tbody>
                    {decayRows.map((row) => (
                      <tr key={row.stage}>
                        <td>{row.stage}</td>
                        <td>{fmt(row.mean, 4)}</td>
                        <td>{row.best}</td>
                        <td>{row.bestWin}</td>
                        <td className="winrate-cell">
                          {Object.entries(row.rates).map(([name, value]) => `${name} ${value.toFixed(2)}%`).join(' · ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="compute-toolbar">
            <button type="button" className="inspector-btn" data-testid="export-weights" onClick={exportWeights}>导出权重 CSV</button>
            <button type="button" className="inspector-btn" data-testid="export-scores" onClick={exportScores}>导出得分分级 CSV</button>
            {PLOT_ACTIONS.map((action) => (
              <button key={action.id} type="button" className="inspector-btn" data-testid={`plot-${action.id}`} onClick={() => openPlot(action.id)}>
                {action.label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <section className="compute-panel">
            <div className="compute-toolbar">
              <label className="compute-select">
                算法
                <select data-testid="general-algorithm" value={algorithm} onChange={(event) => setAlgorithm(event.target.value as GeneralAlgorithm)}>
                  <option value="e-critic">E-CRITIC-TOPSIS</option>
                  <option value="entropy">熵权-TOPSIS</option>
                  <option value="critic">CRITIC-TOPSIS</option>
                </select>
              </label>
              <button type="button" className="inspector-btn" data-testid="general-sample" onClick={() => {
                setGeneralIndicators(GENERAL_SAMPLE.indicators)
                setGeneralDirections(GENERAL_SAMPLE.directions)
                setGeneralRows(GENERAL_SAMPLE.rows)
              }}>
                导入示例数据
              </button>
              <button type="button" className="inspector-btn" onClick={() => generalFileRef.current?.click()}>导入 CSV/XLSX</button>
              <button
                type="button"
                className="inspector-btn"
                data-testid="export-general"
                onClick={() => {
                  const weightRowsOut = general.weights.map((row) => [row.name, fmt(row.entropy, 6), fmt(row.critic, 6), fmt(row.combined, 6)])
                  const rankRows = [...general.ranks].sort((left, right) => left.rank - right.rank).map((row) => [row.name, fmt(row.dPlus, 6), fmt(row.dMinus, 6), fmt(row.score, 6), String(row.rank)])
                  const text = `${toSafeCsv(['指标', 'w_E', 'w_C', 'w_j'], weightRowsOut)}\r\n\r\n${toSafeCsv(['方案', 'D+', 'D-', 'E', '排名'], rankRows).replace(/^\uFEFF/, '')}`
                  downloadText('general-evaluation.csv', text, 'text/csv;charset=utf-8')
                }}
              >
                导出结果 CSV
              </button>
              <input
                ref={generalFileRef}
                type="file"
                accept=".csv,.xlsx,.xls,text/csv"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void importGeneral(file)
                  event.target.value = ''
                }}
              />
            </div>
            <div className="table-scroll">
              <table className="compute-table" data-testid="general-table">
                <thead>
                  <tr>
                    <th>方案</th>
                    {generalIndicators.map((name, col) => (
                      <th key={name}>
                        <div className="direction-head">
                          <span>{name}</span>
                          <button
                            type="button"
                            data-testid={`direction-${col}`}
                            onClick={() =>
                              setGeneralDirections((prev) => prev.map((item, index) => (index === col ? (item === 1 ? -1 : 1) : item)))
                            }
                          >
                            {generalDirections[col] === -1 ? '负向 (−)' : '正向 (+)'}
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {generalRows.map((row, rowIndex) => (
                    <tr key={`${row.name}-${rowIndex}`}>
                      <td>
                        <input
                          value={row.name}
                          onChange={(event) =>
                            setGeneralRows((prev) => prev.map((item, index) => (index === rowIndex ? { ...item, name: event.target.value } : item)))
                          }
                        />
                      </td>
                      {row.values.map((value, col) => (
                        <td key={`${row.name}-${col}`}>
                          <input
                            value={String(value)}
                            onChange={(event) => {
                              const next = Number(event.target.value)
                              setGeneralRows((prev) =>
                                prev.map((item, index) =>
                                  index === rowIndex
                                    ? { ...item, values: item.values.map((cell, cellIndex) => (cellIndex === col ? next : cell)) }
                                    : item,
                                ),
                              )
                            }}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {!general.weights.length && <p className="auth-error">请检查评价矩阵是否为空、包含非有限数或列数不一致。</p>}
          <section className="compute-panel" data-testid="general-weights">
            <h2>指标权重</h2>
            <div className="table-scroll">
              <table className="compute-table">
                <thead>
                  <tr>
                    <th>指标</th>
                    <th>w_E</th>
                    <th>w_C</th>
                    <th>w_j</th>
                  </tr>
                </thead>
                <tbody>
                  {general.weights.map((row) => (
                    <tr key={row.name}>
                      <td>{row.name}</td>
                      <td>{fmt(row.entropy, 6)}</td>
                      <td>{fmt(row.critic, 6)}</td>
                      <td>{fmt(row.combined, 6)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="compute-panel" data-testid="general-ranks">
            <h2>方案排序</h2>
            <div className="table-scroll">
              <table className="compute-table">
                <thead>
                  <tr>
                    <th>方案</th>
                    <th>D+</th>
                    <th>D-</th>
                    <th>E</th>
                    <th>排名</th>
                  </tr>
                </thead>
                <tbody>
                  {[...general.ranks].sort((left, right) => left.rank - right.rank).map((row) => (
                    <tr key={row.name} data-testid={`rank-${row.name}`}>
                      <td>{row.name}</td>
                      <td>{fmt(row.dPlus, 4)}</td>
                      <td>{fmt(row.dMinus, 4)}</td>
                      <td data-testid={`score-${row.name}`}>{fmt(row.score, 4)}</td>
                      <td data-testid={`place-${row.name}`}>{row.rank}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      </>
      )}
    </div>
  )
}
