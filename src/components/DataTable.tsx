import { useRef } from 'react'
import { Download, Plus, Trash2, Upload } from 'lucide-react'
import { downloadText, parseDelimited, readTableFile, sheetToCsv } from '../data/csv'
import { addLineSeries, lineSeriesKeys, removeLineSeries } from '../charts/lineStyles'
import { addChartSeries, chartSeriesKeys, removeChartSeries, seriesEditKind } from '../charts/chartStyles'
import type { Sheet, TemplateId } from '../types'

type Props = {
  sheet: Sheet
  filename: string
  templateId?: TemplateId
  onChange: (sheet: Sheet) => void
}

export function DataTable({ sheet, filename, templateId, onChange }: Props) {
  const lineChart = templateId === 'multi-line-ci'
  const seriesKind = templateId ? seriesEditKind(templateId) : null
  const seriesCount = lineChart ? lineSeriesKeys(sheet).length : templateId && seriesKind ? chartSeriesKeys(templateId, sheet).length : 0
  const fileRef = useRef<HTMLInputElement>(null)

  const updateCell = (row: number, col: number, value: string) => {
    const rows = sheet.rows.map((item, index) =>
      index === row ? item.map((cell, colIndex) => (colIndex === col ? value : cell)) : item,
    )
    onChange({ ...sheet, rows })
  }

  const updateHeader = (col: number, value: string) => {
    onChange({
      ...sheet,
      columns: sheet.columns.map((item, index) => (index === col ? value : item)),
    })
  }

  const addRow = () => {
    onChange({ ...sheet, rows: [...sheet.rows, sheet.columns.map(() => '')] })
  }

  const addCol = () => {
    onChange({
      columns: [...sheet.columns, `列${sheet.columns.length + 1}`],
      rows: sheet.rows.map((row) => [...row, '']),
    })
  }

  const removeRow = (index: number) => {
    if (sheet.rows.length <= 1) return
    onChange({ ...sheet, rows: sheet.rows.filter((_, row) => row !== index) })
  }

  const removeCol = (index: number) => {
    if (sheet.columns.length <= 1) return
    onChange({
      columns: sheet.columns.filter((_, col) => col !== index),
      rows: sheet.rows.map((row) => row.filter((_, col) => col !== index)),
    })
  }

  return (
    <div className="data-table">
      <div className="data-actions">
        <button type="button" className="inspector-btn" onClick={addRow}>
          <Plus size={13} /> 增行
        </button>
        <button type="button" className="inspector-btn" onClick={addCol}>
          <Plus size={13} /> 增列
        </button>
        {seriesKind && templateId && (
          <>
            <button type="button" className="inspector-btn" data-testid="table-add-series" onClick={() => onChange(lineChart ? addLineSeries(sheet) : addChartSeries(templateId, sheet))}>
              <Plus size={13} /> 增序列
            </button>
            <button type="button" className="inspector-btn" data-testid="table-remove-series" disabled={seriesCount <= 1} onClick={() => onChange(lineChart ? removeLineSeries(sheet) : removeChartSeries(templateId, sheet))}>
              <Trash2 size={13} /> 删序列
            </button>
          </>
        )}
        <button type="button" className="inspector-btn workbench-import" onClick={() => fileRef.current?.click()}>
          <Upload size={13} /> 导入数据
        </button>
        <button
          type="button"
          className="inspector-btn"
          onClick={() => downloadText(filename, sheetToCsv(sheet), 'text/csv;charset=utf-8')}
        >
          <Download size={13} /> 示例 CSV
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.tsv,.txt,.xlsx,.xls"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (!file) return
            void readTableFile(file).then(onChange)
            event.target.value = ''
          }}
        />
      </div>
      <div className="workbench-data-meta"><span>{sheet.rows.length} 行 · {sheet.columns.length} 列</span><span className="inspector-hint">支持粘贴 Excel/CSV</span></div>
      <div
        className="table-scroll"
        onPaste={(event) => {
          const text = event.clipboardData.getData('text')
          if (!text.includes('\t') && !text.includes(',') && !text.includes('\n')) return
          event.preventDefault()
          onChange(parseDelimited(text))
        }}
      >
        <table>
          <thead>
            <tr>
              <th className="row-index">#</th>
              {sheet.columns.map((column, col) => (
                <th key={`h-${col}`}>
                  <div className="th-cell">
                    <input value={column} onChange={(event) => updateHeader(col, event.target.value)} />
                    <button type="button" className="icon-btn" onClick={() => removeCol(col)} aria-label="删除列">
                      <Trash2 size={12} />
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((row, rowIndex) => (
              <tr key={`r-${rowIndex}`}>
                <td className="row-index">
                  {rowIndex + 1}
                  <button type="button" className="icon-btn" onClick={() => removeRow(rowIndex)} aria-label="删除行">
                    <Trash2 size={12} />
                  </button>
                </td>
                {sheet.columns.map((_, col) => (
                  <td key={`c-${rowIndex}-${col}`}>
                    <input
                      value={row[col] ?? ''}
                      onChange={(event) => updateCell(rowIndex, col, event.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
