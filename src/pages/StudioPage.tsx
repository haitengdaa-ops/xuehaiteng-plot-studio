import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, PanelLeft, PanelRight, RotateCcw, Save } from 'lucide-react'
import { DataTable } from '../components/DataTable'
import { FigureStage, type FigureHandle } from '../components/FigureStage'
import { PaperTable } from '../components/PaperTable'
import { StylePanel } from '../components/StylePanel'
import { downloadText } from '../data/csv'
import { clonePaperStages } from '../data/paper'
import { CATEGORIES, isPaperTemplate, TEMPLATES, templateById } from '../data/templates'
import { buildPythonCode, paperStagesToCsv } from '../export/pythonCode'
import { defaultStyle } from '../theme/presets'
import { useStudio } from '../state/StudioContext'
import type { TemplateId } from '../types'

export function StudioPage() {
  const studio = useStudio()
  const figureRef = useRef<FigureHandle>(null)
  const [tab, setTab] = useState<'data' | 'style' | 'export'>('data')
  const [copied, setCopied] = useState(false)
  const [railOpen, setRailOpen] = useState(true)
  const [sideOpen, setSideOpen] = useState(true)
  const [tableOpen, setTableOpen] = useState(false)
  const meta = templateById(studio.templateId)
  const paper = isPaperTemplate(studio.templateId)

  useEffect(() => {
    if (!paper) return
    if (studio.usePresetWinrate) return
    studio.runMonteCarlo()
    // recompute when paper data changes away from the published snapshot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studio.stages, paper])

  const code = useMemo(
    () => buildPythonCode(studio.templateId, studio.sheet, studio.style, studio.stages),
    [studio.templateId, studio.sheet, studio.style, studio.stages],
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
      studio.setStyle(defaultStyle(studio.templateId))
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
    <div className={`studio${railOpen ? '' : ' rail-collapsed'}${sideOpen ? '' : ' side-collapsed'}`}>
      <aside className="studio-rail">
        {railOpen ? (
          <>
            <div className="panel-head">
              <span>模板</span>
              <button type="button" className="icon-quiet" onClick={() => setRailOpen(false)} aria-label="收起模板栏">
                <PanelLeft size={15} />
              </button>
            </div>
            <div className="rail-scroll">
              {CATEGORIES.filter((category) => category.id !== 'all').map((category) => (
                <div key={category.id} className="rail-group">
                  <h2>{category.name}</h2>
                  {TEMPLATES.filter((template) => template.category === category.id).map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      className={template.id === studio.templateId ? 'template-item active' : 'template-item'}
                      onClick={() => studio.loadTemplate(template.id as TemplateId)}
                      title={template.name}
                    >
                      {template.name}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="collapsed-rail">
            <button type="button" className="icon-quiet" onClick={() => setRailOpen(true)} aria-label="展开模板栏">
              <PanelLeft size={15} />
            </button>
          </div>
        )}
      </aside>

      <section className="studio-canvas">
        <div className="canvas-toolbar">
          <h1>{meta.name}</h1>
          <div className="canvas-actions">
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
            {studio.templateId === 'surface-3d' && (
              <button type="button" onClick={() => figureRef.current?.resetView()}>
                <RotateCcw size={13} /> 视角复位
              </button>
            )}
          </div>
        </div>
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
          <FigureStage
            ref={figureRef}
            templateId={studio.templateId}
            sheet={studio.sheet}
            stages={studio.stages}
            style={studio.style}
            evaluation={studio.evaluation}
            winrate={studio.winrate}
            sampleCount={studio.usePresetWinrate ? 20000 : studio.sampleCount}
          />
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

      <aside className="studio-side">
        {sideOpen ? (
          <>
            <div className="panel-head">
              <span>检查器</span>
              <button type="button" className="icon-quiet" onClick={() => setSideOpen(false)} aria-label="收起检查器">
                <PanelRight size={15} />
              </button>
            </div>
            <div className="side-tabs">
              <button type="button" className={tab === 'data' ? 'active' : ''} onClick={() => setTab('data')}>
                数据
              </button>
              <button type="button" className={tab === 'style' ? 'active' : ''} onClick={() => setTab('style')}>
                样式
              </button>
              <button type="button" className={tab === 'export' ? 'active' : ''} onClick={() => setTab('export')}>
                导出
              </button>
            </div>
            <div className="side-scroll">
              {tab === 'data' && (
                <>
                  <div className="table-toolbar">
                    <p className="hint">表格可直接编辑</p>
                    <button type="button" onClick={() => setTableOpen(true)}>
                      展开大表格
                    </button>
                  </div>
                  {dataEditor}
                </>
              )}
              {tab === 'style' && <StylePanel style={studio.style} onChange={studio.setStyle} />}
              {tab === 'export' && (
                <div className="export-panel">
                  <button type="button" onClick={() => void figureRef.current?.exportPng(300)}>
                    <Download size={14} /> 导出 PNG 300 dpi
                  </button>
                  <button type="button" onClick={() => void figureRef.current?.exportPng(600)}>
                    <Download size={14} /> 导出 PNG 600 dpi
                  </button>
                  <button type="button" onClick={() => void figureRef.current?.exportSvg()}>
                    <Download size={14} /> 导出 SVG
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(code)
                      setCopied(true)
                      window.setTimeout(() => setCopied(false), 1500)
                    }}
                  >
                    <Copy size={14} /> {copied ? '已复制' : '复制 Python 代码'}
                  </button>
                  <button type="button" onClick={() => downloadText(`${studio.templateId}.py`, code, 'text/x-python')}>
                    <Download size={14} /> 下载 .py
                  </button>
                  {paper && (
                    <a className="download-link" href="./e_critic_topsis_eval.py" download>
                      下载完整 E-CRITIC-TOPSIS 计算脚本
                    </a>
                  )}
                  <pre>{code}</pre>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="collapsed-rail">
            <button type="button" className="icon-quiet" onClick={() => setSideOpen(true)} aria-label="展开检查器">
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
