function isPlainNumber(value: string): boolean {
  return value.trim() !== '' && Number.isFinite(Number(value))
}

export function escapeCsvCell(value: string): string {
  let cell = value
  if (!isPlainNumber(cell) && /^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`
  if (/[",\n\r]/.test(cell)) cell = `"${cell.replace(/"/g, '""')}"`
  return cell
}

export function toSafeCsv(columns: string[], rows: Array<Array<string | number>>): string {
  const lines = [columns, ...rows].map((row) => row.map((cell) => escapeCsvCell(String(cell))).join(','))
  return `\uFEFF${lines.join('\r\n')}`
}
