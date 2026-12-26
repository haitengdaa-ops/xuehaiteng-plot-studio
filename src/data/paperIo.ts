import { clonePaperStages } from './paper'
import type { PaperStage, Sheet } from '../types'

const STAGE_IDS = ['T0', 'S1', 'S2', 'S3', 'S4'] as const

function stageIdOf(label: string): PaperStage['id'] | null {
  const text = label.trim()
  return STAGE_IDS.find((id) => text === id || text.startsWith(`${id}(`) || text.startsWith(id)) ?? null
}

export function stagesToWideRows(stages: PaperStage[]): { columns: string[]; rows: string[][] } {
  const columns = ['阶段', '模式', 'CCP', 'TSC', 'CNI', 'ICP', 'INP', 'GPR']
  const rows = stages.flatMap((stage) =>
    stage.modes.map((mode, row) => {
      const values = Object.fromEntries(stage.indicators.map((name, col) => [name, String(stage.values[row][col])]))
      return [stage.id, mode, values.CCP ?? '', values.TSC ?? '', values.CNI ?? '', values.ICP ?? '', values.INP ?? '', String(stage.gpr[row])]
    }),
  )
  return { columns, rows }
}

export function sheetToPaperStages(sheet: Sheet): PaperStage[] {
  const header = sheet.columns.map((name) => name.trim())
  const indexOf = (name: string) => header.findIndex((item) => item === name)
  const stageIndex = indexOf('阶段')
  const modeIndex = indexOf('模式')
  const gprIndex = indexOf('GPR')
  if (stageIndex < 0 || modeIndex < 0 || gprIndex < 0) {
    throw new Error('论文数据需要包含「阶段」「模式」和「GPR」列')
  }

  const next = clonePaperStages()
  next.forEach((stage) => {
    const rows = sheet.rows.filter((row) => stageIdOf(row[stageIndex] ?? '') === stage.id)
    if (rows.length === 0) throw new Error(`缺少 ${stage.id} 的数据`)
    stage.modes = rows.map((row) => String(row[modeIndex] ?? '').trim() || '未命名')
    stage.values = rows.map((row) =>
      stage.indicators.map((name) => {
        const col = indexOf(name)
        const value = Number(col >= 0 ? row[col] : '')
        if (!Number.isFinite(value)) throw new Error(`${stage.id} 的 ${name} 不是有效数字`)
        return value
      }),
    )
    stage.gpr = rows.map((row) => {
      const value = Number(row[gprIndex])
      if (!Number.isFinite(value)) throw new Error(`${stage.id} 的 GPR 不是有效数字`)
      return value
    })
  })
  return next
}
