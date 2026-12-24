import { fail } from './backend.ts'

export const maxNodes = 256
export const maxScriptLength = 262144
export type Invocation = { line: number; words: string[]; directory?: string }

// Parse data only. No shell, environment lookup, filesystem or subprocess.
export function parseBash(
  script: string,
  args: string[],
  remote = false
): Invocation[] {
  if (remote && /[\r\n\0]/.test(script))
    fail('unsupported_bash', 'Expected one remote command on a single line.')
  const commands: Invocation[] = []
  const variables = new Map<string, string>()
  args.forEach((value, i) => variables.set(String(i + 1), value))
  let budget = 1024 * 1024
  for (const [index, line] of script.split(/\r?\n/).entries()) {
    const reject = (reason: string): never =>
      fail('unsupported_bash', `Line ${index + 1}: ${reason}`)
    if (/^[ \t]*(#|$)/.test(line)) continue
    if (!commands.length && /^[ \t]*set -euo pipefail[ \t]*$/.test(line))
      continue
    // Allow simple local names, but never assignments in a command prefix.
    const assignment = /^[ \t]*([a-z][a-zA-Z0-9_]*)=/.exec(line)
    let i = assignment?.[0].length ?? 0
    const words: string[] = []
    let word = ''
    let started = Boolean(assignment)
    let directory: string | undefined
    let quote = ''
    function finish() {
      if (started) words.push(word)
      started = false
      word = ''
    }
    while (i < line.length) {
      const c = line[i++]
      if (!quote && (c === ' ' || c === '\t')) {
        finish()
        continue
      }
      if (remote && !quote && c === '&' && line[i] === '&') {
        finish()
        if (
          directory ||
          words.length !== 2 ||
          words[0] !== 'cd' ||
          !words[1] ||
          words[1].startsWith('-')
        )
          reject('Only cd DIRECTORY && COMMAND is supported over SSH.')
        directory = words[1]
        words.length = 0
        i++
        continue
      }
      if (!started && c === '#') break
      started = true
      if (c === quote) {
        quote = ''
      } else if (!quote && (c === "'" || c === '"')) {
        quote = c
      } else if (quote === "'") {
        word += c
      } else if (c === '\\') {
        const next = line[i++]
        if (!next || (quote && !['$', '"', '\\', '`'].includes(next)))
          reject('Unsupported escape or line continuation.')
        word += next
      } else if (c === '$' && quote === '"') {
        const match =
          /^(?:([A-Za-z_][A-Za-z0-9_]*|[1-9])|\{([A-Za-z_][A-Za-z0-9_]*|[1-9][0-9]*)\})/.exec(
            line.slice(i)
          )
        if (!match)
          return reject('Use a quoted variable or positional argument.')
        const name = match[1] ?? match[2]
        const value = variables.get(name)
        if (value === undefined)
          return reject(`Missing variable or argument ${name}.`)
        budget -= value.length
        if (budget < 0) reject('Expanded script exceeds 1 MiB.')
        word += value
        i += match[0].length
      } else if (c === '`' || (!quote && !/[a-zA-Z0-9_./:+,@%=-]/.test(c))) {
        reject('Use literal words or quoted variables, one command per line.')
      } else word += c
    }
    if (quote) reject('Unclosed quote.')
    finish()
    if (assignment) {
      if (words.length !== 1) reject('Use a separate line for each assignment.')
      variables.set(assignment[1], words[0])
    } else {
      if (!words[0] || (!words[0].startsWith('/') && words[0].includes('=')))
        reject('Expected a registered executable.')
      // Reserve space for one output per command in registered mode.
      if ((commands.length + 1) * 2 > maxNodes) reject('Too many commands.')
      commands.push({ line: index + 1, words, ...(directory && { directory }) })
    }
  }
  if (!commands.length)
    fail('unsupported_bash', 'No executable commands found.')
  return commands
}
