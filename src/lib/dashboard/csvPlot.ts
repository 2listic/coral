export type PlotSeries = { name: string; points: { x: number; y: number }[] }

function* csvRecords(input: string, complete = true) {
  const csv = input.replace(/^\ufeff/, '')
  const token = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\n|\r|$)/gy
  let row: string[] = []
  let offset = 0

  while (offset < csv.length) {
    token.lastIndex = offset
    const match = token.exec(csv)
    if (!match || token.lastIndex === offset) throw new Error('Invalid CSV')
    row.push(match[1] !== undefined ? match[1].replace(/""/g, '"') : match[2])
    offset = token.lastIndex
    if (match[3] !== ',') {
      if (!complete && match[3] === '') return
      yield row
      row = []
    }
  }
  if (complete && row.length) yield [...row, '']
}

export function readCsvHeader(input: string, complete = true) {
  const first = csvRecords(input, complete).next()
  return first.done ? undefined : first.value
}

/** Reads numeric series by header, including quoted fields and multiline records. */
export function readCsvPlot(
  input: string,
  xColumn: string,
  yColumns: string[]
): PlotSeries[] {
  const rows = [...csvRecords(input)]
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
