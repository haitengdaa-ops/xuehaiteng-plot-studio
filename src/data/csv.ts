import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import type { Sheet } from '../types'

export function sheetToCsv(sheet: Sheet): string {
  return Papa.unparse({ fields: sheet.columns, data: sheet.rows })
}

export function parseDelimited(text: string): Sheet {
  const parsed = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true })
  const table = parsed.data.filter((row) => row.some((cell) => String(cell).trim() !== ''))
  if (table.length === 0) return { columns: ['列1'], rows: [['']] }
  const width = Math.max(...table.map((row) => row.length))
  const first = table[0].map((cell, index) => String(cell || `列${index + 1}`))
  const looksHeader = first.some((cell) => Number.isNaN(Number(cell)))
  const columns = looksHeader
    ? Array.from({ length: width }, (_, index) => first[index] || `列${index + 1}`)
    : Array.from({ length: width }, (_, index) => `列${index + 1}`)
  const body = looksHeader ? table.slice(1) : table
  const rows = body.map((row) => Array.from({ length: width }, (_, index) => String(row[index] ?? '')))
  return { columns, rows: rows.length ? rows : [Array.from({ length: width }, () => '')] }
}

export async function readTableFile(file: File): Promise<Sheet> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    const buffer = await file.arrayBuffer()
    const workbook = XLSX.read(buffer, { type: 'array' })
    const sheetName = workbook.SheetNames[0]
    const worksheet = workbook.Sheets[sheetName]
    const table = XLSX.utils.sheet_to_json<(string | number)[]>(worksheet, { header: 1, raw: false })
    const text = table.map((row) => row.map((cell) => String(cell ?? '')).join('\t')).join('\n')
    return parseDelimited(text)
  }
  return parseDelimited(await file.text())
}

export function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function downloadDataUrl(filename: string, dataUrl: string) {
  const anchor = document.createElement('a')
  anchor.href = dataUrl
  anchor.download = filename
  anchor.click()
}
