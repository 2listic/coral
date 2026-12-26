import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

const ROOT = process.cwd()
const CONTRACT = 'schemas/workflow-contract-v1.md'

// Backticked words of the contract that are not schema fields, with the reason for each.
const NOT_FIELDS: Record<string, string> = {
  self: 'example of a user-declared port ID',
  true: 'JSON literal',
  false: 'JSON literal',
  null: 'JSON literal',
  int: 'C++ type name',
  any: 'Python wildcard',
  bool: 'Python type name',
  float: 'Python type name',
  str: 'Python type name',
  double: 'C++ type name',
  const: 'C++ qualifier in the coral-cpp spelling rules',
  exchange: 'backend command-line subcommand',
  text: 'editor kind; `kind` is a free string',
  stale_configuration: 'diagnostic code',
  stale_candidate: 'diagnostic code',
  unsupported_language: 'diagnostic code',
  artifact_changed: 'diagnostic code; codes are free strings',
  invalid_configuration: 'diagnostic code; codes are free strings',
  configure_validation: 'optional service feature ID',
  run_policy: 'optional backend-defined stage configuration parameter',
  title: 'JSON Schema annotation keyword',
  examples: 'JSON Schema annotation keyword',
}

describe('workflow contract', () => {
  const defined = schemaNames()
  const named = contractNames()

  it('names only fields a schema defines', () => {
    const unknown = [...named].filter(
      (name) => !defined.has(name) && !(name in NOT_FIELDS)
    )
    expect(unknown).toEqual([])
  })

  it('allowlists only words the contract uses and no schema defines', () => {
    const stale = Object.keys(NOT_FIELDS).filter(
      (name) => !named.has(name) || defined.has(name)
    )
    expect(stale).toEqual([])
  })
})

// ── Private helpers ──

/** Snake_case words written alone in backticks in the contract. */
function contractNames(): Set<string> {
  const text = readFileSync(join(ROOT, CONTRACT), 'utf8').replace(
    /^```[^\n]*$/gm,
    ''
  )
  return new Set(
    [...text.matchAll(/`([^`]+)`/g)]
      .map((match) => match[1])
      .filter((token) => /^[a-z][a-z0-9_]*$/.test(token))
  )
}

/** Property, `$defs`, `enum` and `const` names in the workflow protocol schemas. */
function schemaNames(): Set<string> {
  const names = new Set<string>()
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(visit)
    } else if (node !== null && typeof node === 'object') {
      const record = node as Record<string, unknown>
      for (const key of ['properties', 'patternProperties', '$defs']) {
        const fields = record[key]
        if (fields !== null && typeof fields === 'object') {
          Object.keys(fields).forEach((name) => names.add(name))
        }
      }
      if (Array.isArray(record.enum)) {
        record.enum
          .filter((value) => typeof value === 'string')
          .forEach((value) => names.add(value))
      }
      if (typeof record.const === 'string') names.add(record.const)
      Object.values(record).forEach(visit)
    }
  }
  schemaFiles('schemas')
    .filter(
      (path) =>
        path !== 'schemas/dashboard-v1.schema.json' &&
        !path.startsWith('schemas/desktop/')
    )
    .forEach((path) =>
      visit(JSON.parse(readFileSync(join(ROOT, path), 'utf8')))
    )
  return names
}

/** Every `*.schema.json` below `folder`, as paths relative to the repository root. */
function schemaFiles(folder: string): string[] {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = `${folder}/${entry.name}`
      if (entry.isDirectory()) return schemaFiles(path)
      return entry.name.endsWith('.schema.json') ? [path] : []
    }
  )
}
