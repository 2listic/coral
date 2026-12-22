import { expect, it } from 'vitest'
import { definitionLines, definitionMatches } from './definitionJson'

it('preserves pretty JSON while distinguishing escaped keys, strings and scalars', () => {
  const value = {
    'a"b': ['}]: "quoted"\\', false, null, -1.3e-25, {}, []],
    after: true,
  }
  const json = JSON.stringify(value, null, 2)
  const lines = definitionLines(json)
  const tokens = lines.flatMap((line) => line.tokens)
  expect(
    lines
      .map((line) => line.tokens.map((token) => token.text).join(''))
      .join('\n')
  ).toBe(json)
  expect(
    tokens
      .filter((token) => token.kind)
      .map((token) => [token.kind, token.text])
  ).toEqual([
    ['key', JSON.stringify('a"b')],
    ['string', JSON.stringify(value['a"b'][0])],
    ['boolean', 'false'],
    ['null', 'null'],
    ['number', '-1.3e-25'],
    ['key', '"after"'],
    ['boolean', 'true'],
  ])
  expect(lines[1].section).toBe('a"b')
  expect(lines[lines[1].end!].text).toBe('  ],')
  expect(lines.filter((line) => line.end)).toHaveLength(2)
})

it('finds literal text across tokens and repeated matches on the same line', () => {
  const lines = definitionLines(JSON.stringify({ key: '[A] [a]' }, null, 2))
  expect(definitionMatches(lines, '[a]')).toEqual([
    { line: 1, start: 10, end: 13 },
    { line: 1, start: 14, end: 17 },
  ])
  expect(definitionMatches(lines, 'KEY": "[')).toEqual([
    { line: 1, start: 3, end: 11 },
  ])
  expect(definitionMatches(lines, '')).toEqual([])
})
