import { expect, it } from 'vitest'
import { assistantTokens } from './assistantMarkdown'
import { webUrl } from '../execution/webUrl'

it('keeps nested list, quote and code tokens distinct', () => {
  const tokens = assistantTokens(
    '> **Title**\n\n- outer\n  - inner\n\n~~~cpp\na < b\n~~~'
  )
  expect(tokens?.filter((t) => t.type !== 'space')).toMatchObject([
    {
      type: 'blockquote',
      tokens: [
        { type: 'paragraph', tokens: [{ type: 'strong', text: 'Title' }] },
      ],
    },
    {
      type: 'list',
      items: [
        {
          tokens: [
            { type: 'text', text: 'outer' },
            { type: 'list', items: [{ text: 'inner' }] },
          ],
        },
      ],
    },
    { type: 'code', text: 'a < b' },
  ])
})

it('preserves empty table cells, autolinks and reference destinations', () => {
  const tokens = assistantTokens(
    '| A | B |\n|---|---|\n| | <https://example.org> |\n| [x][ref] | |\n\n[ref]: https://example.net/page'
  )
  expect(tokens?.[0]).toMatchObject({
    type: 'table',
    rows: [
      [
        { tokens: [] },
        { tokens: [{ type: 'link', href: 'https://example.org' }] },
      ],
      [
        { tokens: [{ type: 'link', href: 'https://example.net/page' }] },
        { tokens: [] },
      ],
    ],
  })
})

it('uses the parsed origin including non-default ports for the visible destination', () => {
  expect(webUrl('HTTPS://Example.org:8443/path?q=1')?.origin).toBe(
    'https://example.org:8443'
  )
  expect(webUrl('http://example.org/page')?.href).toBe(
    'http://example.org/page'
  )
  for (const url of [
    '//example.org',
    'https://',
    'javascript:alert(1)',
    'data:text/html,test',
    'file:///tmp/test',
    'https://a@b.org',
    'https://:p@b.org',
    'http:relative',
  ])
    expect(webUrl(url)).toBeUndefined()
})
