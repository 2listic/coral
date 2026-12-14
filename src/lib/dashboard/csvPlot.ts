export type PlotSeries = { name: string; points: { x: number; y: number }[] }

/**
 * Reads numeric series from a CSV artifact by header.
 * Quoted fields and multiline records follow the same rules as ordinary CSV.
 */
export function readCsvPlot(
  input: string,
  xColumn: string,
  yColumns: string[]
): PlotSeries[] {
  const csv = input.replace(/^\ufeff/, '')
  const token = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\n|\r|$)/gy
  const rows: string[][] = []
  let row: string[] = []
  let offset = 0

  while (offset < csv.length) {
    token.lastIndex = offset
    const match = token.exec(csv)
    if (!match || token.lastIndex === offset) throw new Error('Invalid CSV')
    row.push(match[1] !== undefined ? match[1].replace(/""/g, '"') : match[2])
    offset = token.lastIndex
    if (match[3] !== ',') {
      rows.push(row)
      row = []
    }
  }
  if (row.length) rows.push([...row, ''])
  const header = rows.shift() ?? []
  const columns = [xColumn, ...yColumns].map((name) => {
    const index = header.indexOf(name)
    if (index < 0 || header.lastIndexOf(name) !== index)
      throw new Error('Missing or ambiguous CSV column: ' + name)
    return index
  })
  const series: PlotSeries[] = yColumns.map((name) => ({ name, points: [] }))
  for (const cells of rows) {
    if (cells.length === 1 && cells[0] === '') continue
    const values = columns.map((index) => {
      const field = cells[index]?.trim()
      return field ? Number(field) : NaN
    })
    const [x, ...samples] = values
    if (!samples.length || !values.every(Number.isFinite))
      throw new Error('Plot columns must contain numeric values')
    samples.forEach((y, index) => series[index].points.push({ x, y }))
  }
  return series
}
