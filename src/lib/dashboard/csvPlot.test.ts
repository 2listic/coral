import { describe, expect, it } from 'vitest'
import { readCsvPlot } from './csvPlot'

describe('CSV dashboard plot', () => {
  it('selects numeric columns by header and tolerates CRLF, quoted headers and multiline records', () => {
    const csv =
      '\ufeffnote,"t,s","inlet ""Pa""",outlet\r\n"line 1\r\nline 2",0,10,5\r\n"comma,note",0.5,12,6'
    expect(readCsvPlot(csv, 't,s', ['inlet "Pa"', 'outlet'])).toEqual([
      {
        name: 'inlet "Pa"',
        points: [
          { x: 0, y: 10 },
          { x: 0.5, y: 12 },
        ],
      },
      {
        name: 'outlet',
        points: [
          { x: 0, y: 5 },
          { x: 0.5, y: 6 },
        ],
      },
    ])
  })

  it('rejects missing headers, ambiguous headers and incomplete rows', () => {
    expect(() => readCsvPlot('t,p\n0,10', 't', ['pressure'])).toThrow(
      'Missing or ambiguous'
    )
    expect(() => readCsvPlot('t,p,p\n0,10,11', 't', ['p'])).toThrow(
      'Missing or ambiguous'
    )
    expect(() => readCsvPlot('t,p\n0,', 't', ['p'])).toThrow('numeric values')
  })
})
