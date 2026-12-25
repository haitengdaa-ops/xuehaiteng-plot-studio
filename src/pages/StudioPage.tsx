import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Download, RotateCcw, Save } from 'lucide-react'
import { DataTable } from '../components/DataTable'
import { FigureStage, type FigureHandle } from '../components/FigureStage'
import { PaperTable } from '../components/PaperTable'
import { StylePanel } from '../components/StylePanel'
import { downloadText } from '../data/csv'
import { clonePaperStages } from '../data/paper'
import { isPaperTemplate, TEMPLATES, templateById } from '../data/templates'
import { buildPythonCode, paperStagesToCsv } from '../export/pythonCode'
import { useStudio } from '../state/StudioContext'
import type { TemplateId } from '../types'

export function StudioPage() {
  const studio = useStudio()
  const figureRef = useRef<FigureHandle>(null)
  const [tab, setTab] = useState<'data' | 'style' | 'export'>('data')
  const [copied, setCopied] = useState(false)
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

  return (
    <div className="studio">
      <aside className="studio-rail">
        <h2>模板</h2>
        {TEMPLATES.map((template) => (
          <button
            key={template.id}
            type="button"
            className={template.id === studio.templateId ? 'active' : ''}
            onClick={() => studio.loadTemplate(template.id as TemplateId)}
          >
            <span>{template.paperFigure ?? template.categoryName}</span>
            {template.name}
          </button>
        ))}
      </aside>

      <section className="studio-canvas">
        <div className="canvas-head">
          <div>
            <p className="eyebrow">{meta.categoryName}</p>
            <h1>{meta.name}</h1>
          </div>
          <div className="canvas-actions">
            <button type="button" onClick={() => studio.saveProject()}>
              <Save size={14} /> 保存项目
            </button>
            {paper && (
              <button type="button" onClick={() => studio.setStages(clonePaperStages())}>
                恢复论文原始数据
              </button>
            )}
            {studio.templateId === 'surface-3d' && (
              <button type="button" onClick={() => figureRef.current?.resetView()}>
                <RotateCcw size={14} /> 视角复位
              </button>
            )}
          </div>
        </div>
        {metrics.length > 0 && (
          <div className="metric-row">
            {metrics.map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        )}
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
        {tab === 'data' &&
          (paper ? (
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
          ))}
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
      </aside>
    </div>
  )
}
