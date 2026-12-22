type Token = {
  text: string
  kind?: 'key' | 'string' | 'number' | 'boolean' | 'null'
  offset: number
}

type Line = {
  index: number
  text: string
  tokens: Token[]
  section?: string
  end?: number
}

/**
 * Index the pretty-printed JSON once, before filtering folded sections.
 * @param json The output of JSON.stringify(value, null, 2).
 * @returns Lines with token colours and paired opening/closing delimiters.
 */
export function definitionLines(json: string): Line[] {
  const stack: Line[] = []
  return json.split('\n').map((text, index) => {
    const tokens: Token[] = []
    const line: Line = { index, text, tokens }
    let offset = 0
    // Brackets, commas and escaped quotes inside strings stay inside one token.
    for (const match of text.matchAll(
      /"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?|true|false|null/g
    )) {
      const value = match[0]
      if (match.index > offset)
        tokens.push({ text: text.slice(offset, match.index), offset })
      offset = match.index + value.length
      let kind: Token['kind']
      if (text[offset] === ':') kind = 'key'
      else if (value.startsWith('"')) kind = 'string'
      else if (value === 'null') kind = 'null'
      else if (value === 'true' || value === 'false') kind = 'boolean'
      else kind = 'number'
      tokens.push({ text: value, kind, offset: match.index })
    }
    if (offset < text.length) tokens.push({ text: text.slice(offset), offset })
    if (text.endsWith('{') || text.endsWith('[')) {
      const key = tokens.find((token) => token.kind === 'key')
      line.section = key ? JSON.parse(key.text) : `line ${index + 1}`
      stack.push(line)
    } else if (/^\s*[}\]]/.test(text)) {
      const start = stack.pop()
      if (start) start.end = index
    }
    return line
  })
}

/**
 * Find literal, case-insensitive matches, including inside folded sections.
 * @param lines The full, unfiltered definition.
 * @param query Text entered in the search field.
 * @returns Source line and character offsets in document order.
 */
export function definitionMatches(lines: Line[], query: string) {
  if (!query) return []
  const pattern = new RegExp(
    query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    'giu'
  )
  return lines.flatMap(({ index, text }) =>
    Array.from(text.matchAll(pattern), (match) => ({
      line: index,
      start: match.index,
      end: match.index + match[0].length,
    }))
  )
}
