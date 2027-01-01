import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, PanelLeft, PanelRight, RotateCcw, Save } from 'lucide-react'
import { ChartTypeSelect } from '../components/ChartTypeSelect'
import { DataTable } from '../components/DataTable'
import { FigureStage, type FigureHandle } from '../components/FigureStage'
import { PaperTable } from '../components/PaperTable'
import { StylePanel } from '../components/StylePanel'
import { downloadText } from '../data/csv'
import { clonePaperStages } from '../data/paper'
import { isPaperTemplate } from '../data/templates'
import { buildPythonCode, paperStagesToCsv } from '../export/pythonCode'
import { useStudio } from '../state/StudioContext'

export function StudioPage() {
  const studio = useStudio()
  const figureRef = useRef<FigureHandle>(null)
  const [tab, setTab] = useState<'style' | 'export'>('style')
  const [copied, setCopied] = useState(false)
  const [leftOpen, setLeftOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(true)
  const [paperViewport, setPaperViewport] = useState<{width:number;height:number}>()
  const paperAreaRef = useRef<HTMLDivElement>(null)
  const focusMode = !leftOpen && !rightOpen
  const [tableOpen, setTableOpen] = useState(false)
  const paper = isPaperTemplate(studio.templateId)

  // The central area is sized by the workspace, not by a fixed chart height.
  useEffect(() => {
    const node=paperAreaRef.current
    if(!node) return
    const measure=()=>{
      const width=node.clientWidth, height=node.clientHeight
      if(width>0&&height>0) setPaperViewport(old=>old?.width===width&&old.height===height?old:{width,height})
    }
    measure()
    const observer=new ResizeObserver(measure)
    observer.observe(node)
    return ()=>observer.disconnect()
  }, [])

  useEffect(() => {
    if (!paper) return
    if (studio.usePresetWinrate) return
    studio.runMonteCarlo()
    // recompute when paper data changes away from the published snapshot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studio.stages, paper])

  const code = useMemo(
    () =>
      buildPythonCode(studio.templateId, studio.sheet, studio.style, studio.stages, {
        evaluation: studio.evaluation,
        winrate: studio.winrate,
        sampleCount: studio.usePresetWinrate ? 20000 : studio.sampleCount,
      }),
    [studio.templateId, studio.sheet, studio.style, studio.stages, studio.evaluation, studio.winrate, studio.sampleCount, studio.usePresetWinrate],
  )

  const metrics = paper
    ? [
        ['G0', studio.evaluation.g0.toFixed(4)],
        ['Ⅰ/Ⅱ', studio.evaluation.tProfitHigh.toFixed(4)],
        ['Ⅱ/Ⅲ', studio.evaluation.tProfitLow.toFixed(4)],
        ['Ⅳ/Ⅴ', studio.evaluation.tLoss.toFixed(4)],
        ['盈利 GVF', studio.evaluation.profitGvf.toFixed(4)],
        ['亏损 GVF', studio.evaluation.lossGvf.toFixed(4)],
      ]
    : []

  const resetCurrent = () => {
    if (paper) {
      studio.setStages(clonePaperStages())
      studio.loadTemplate(studio.templateId)
      return
    }
    studio.loadTemplate(studio.templateId)
  }

  const dataEditor = paper ? (
    <>
      <PaperTable stages={studio.stages} onChange={studio.setStages} />
      <button
        type="button"
        className="wide"
        onClick={() => downloadText('paper-stages.csv', paperStagesToCsv(studio.stages), 'text/csv;charset=utf-8')}
      >
        下载当前阶段数据 CSV
      </button>
    </>
  ) : (
    <DataTable sheet={studio.sheet} filename={`${studio.templateId}.csv`} onChange={studio.setSheet} />
  )

  return (
    <div className={`studio studio-workbench${leftOpen?'':' left-collapsed'}${rightOpen?'':' right-collapsed'}`}>
        <div className="canvas-toolbar workbench-toolbar">
          <ChartTypeSelect value={studio.templateId} onChange={studio.loadTemplate} />
          <div className="canvas-actions">
            <button type="button" aria-pressed={focusMode} data-testid="studio-focus" onClick={()=>{setLeftOpen(focusMode);setRightOpen(focusMode)}}>
              {focusMode?'显示两侧工具':'专注绘图'}
            </button>
            <button type="button" onClick={() => studio.saveProject()}>
              <Save size={13} /> 保存
            </button>
            <button type="button" onClick={resetCurrent}>
              重置
            </button>
            <button type="button" onClick={() => void figureRef.current?.exportPng(300)}>
              <Download size={13} /> 导出 PNG
            </button>
            <button type="button" onClick={() => void figureRef.current?.exportSvg()}>
              导出 SVG
            </button>
            {(studio.templateId === 'surface-3d' || studio.templateId === 'surface-contour' || studio.templateId === 'spectral-waterfall-3d' || studio.templateId === 'surface-observations') && (
              <button type="button" onClick={() => figureRef.current?.resetView()}>
                <RotateCcw size={13} /> 视角复位
              </button>
            )}
          </div>
        </div>
        <aside className="studio-side studio-data" aria-label="数据工具" data-testid="studio-data-panel">
          {leftOpen ? <>
            <div className="panel-head">
              <span>数据与图表</span>
              <button type="button" className="icon-quiet" onClick={()=>setLeftOpen(false)} aria-label="收起数据工具" aria-expanded={leftOpen}><PanelLeft size={15}/></button>
            </div>
            <div className="side-scroll">
              <div className="table-toolbar">
                <span className="inspector-label">数据表</span>
                <button type="button" className="inspector-btn" onClick={()=>setTableOpen(true)}>展开大表格</button>
              </div>
              {dataEditor}
            </div>
          </> : <div className="collapsed-rail">
            <button type="button" className="icon-quiet" onClick={()=>setLeftOpen(true)} aria-label="展开数据工具" aria-expanded={leftOpen}><PanelLeft size={15}/></button>
          </div>}
        </aside>
        <section className="studio-canvas" aria-label="绘图区" data-testid="studio-drawing-area">
        {metrics.length > 0 && (
          <div className="metric-strip">
            {metrics.map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        )}
        <div className="canvas-stage">
          <div className="canvas-stage-stack">
            <p className="chart-format-hint" data-testid="chart-format-hint">
              提示：点击文字/数字/图形可调格式，按住图例或标题可自由拖拽位置，图例可横排或竖排
            </p>
            <div className="canvas-paper-area" ref={paperAreaRef} data-testid="studio-paper-area">
            <FigureStage
              ref={figureRef}
              fitViewport={paperViewport}
              templateId={studio.templateId}
              sheet={studio.sheet}
              stages={studio.stages}
              style={studio.style}
              evaluation={studio.evaluation}
              winrate={studio.winrate}
              sampleCount={studio.usePresetWinrate ? 20000 : studio.sampleCount}
              onStyleChange={studio.setStyle}
            />
            </div>
          </div>
        </div>
        {paper && (
          <div className="mc-bar">
            <label>
              蒙特卡洛次数
              <input
                type="number"
                min={500}
                max={20000}
                step={500}
                value={studio.sampleCount}
                onChange={(event) => studio.setSampleCount(Number(event.target.value))}
              />
            </label>
            <button type="button" onClick={() => studio.runMonteCarlo()} disabled={studio.mcBusy}>
              {studio.mcBusy ? '正在重抽样…' : '实时重抽样'}
            </button>
            <span>
              {studio.usePresetWinrate
                ? '当前显示论文脚本的 20,000 次预设胜率'
                : `当前为前端实时重抽样结果（${studio.sampleCount.toLocaleString('zh-CN')} 次）`}
            </span>
          </div>
        )}
      </section>

      <aside className="studio-side inspector studio-inspector" aria-label="样式与导出工具" data-testid="studio-style-panel">
        {rightOpen ? (
          <>
            <div className="panel-head">
              <span>样式与导出</span>
              <button type="button" className="icon-quiet" onClick={() => setRightOpen(false)} aria-label="收起检查器" aria-expanded={rightOpen}>
                <PanelRight size={15} />
              </button>
            </div>
            <div className="side-tabs workbench-style-tabs">
              <button type="button" className={tab === 'style' ? 'active' : ''} onClick={() => setTab('style')}>
                样式
              </button>
              <button type="button" className={tab === 'export' ? 'active' : ''} onClick={() => setTab('export')}>
                导出
              </button>
            </div>
            <div className="side-scroll">
              {tab === 'style' && <StylePanel style={studio.style} templateId={studio.templateId} onChange={studio.setStyle} />}
              {tab === 'export' && (
                <div className="export-panel">
                  <button type="button" className="inspector-btn" onClick={() => void figureRef.current?.exportPng(300)}>
                    <Download size={13} /> 导出 PNG 300 dpi
                  </button>
                  <button type="button" className="inspector-btn" onClick={() => void figureRef.current?.exportPng(600)}>
                    <Download size={13} /> 导出 PNG 600 dpi
                  </button>
                  <button type="button" className="inspector-btn" onClick={() => void figureRef.current?.exportSvg()}>
                    <Download size={13} /> 导出 SVG
                  </button>
                  <button
                    type="button"
                    className="inspector-btn"
                    onClick={() => {
                      void navigator.clipboard.writeText(code)
                      setCopied(true)
                      window.setTimeout(() => setCopied(false), 1500)
                    }}
                  >
                    <Copy size={13} /> {copied ? '已复制' : '复制 Python 代码'}
                  </button>
                  <button
                    type="button"
                    className="inspector-btn"
                    onClick={() => downloadText(`${studio.templateId}.py`, code, 'text/x-python')}
                  >
                    <Download size={13} /> 下载 .py
                  </button>
                  {paper && (
                    <a className="download-link inspector-btn" href="./e_critic_topsis_eval.py" download>
                      下载完整计算脚本
                    </a>
                  )}
                  <pre>{code}</pre>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="collapsed-rail">
            <button type="button" className="icon-quiet" onClick={() => setRightOpen(true)} aria-label="展开检查器" aria-expanded={rightOpen}>
              <PanelRight size={15} />
            </button>
          </div>
        )}
      </aside>

      {tableOpen && (
        <div className="modal-backdrop" onClick={() => setTableOpen(false)}>
          <div className="modal-card modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h2>展开大表格</h2>
              <button type="button" onClick={() => setTableOpen(false)}>
                关闭
              </button>
            </div>
            {dataEditor}
          </div>
        </div>
      )}
    </div>
  )
}
