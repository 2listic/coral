import type { ParameterTree } from '../types/parameterTypes'
import {
  isParameterLeaf,
  isParameterTree,
  parameterTreeAtPath,
} from './parameterFileFormat'

export type ConfigurationSectionRename = {
  path: string[]
  fixed_keys?: string[]
  references?: string[][]
  key_pattern?: string
}

export const sectionRenameRuleAt = (
  rules: ConfigurationSectionRename[],
  path: string[]
): ConfigurationSectionRename | undefined =>
  rules.find(
    (rule) =>
      rule.path.length === path.length &&
      rule.path.every((key, index) => key === path[index])
  )

const isFixedSectionKey = (rule: ConfigurationSectionRename, key: string) =>
  key === '__extra' || Boolean(rule.fixed_keys?.includes(key))

export const canRenameSection = (
  rule: ConfigurationSectionRename | undefined,
  key: string
): boolean => rule !== undefined && !isFixedSectionKey(rule, key)

function renameReferences(
  tree: ParameterTree,
  [key, ...remaining]: string[],
  oldName: string,
  newName: string
): void {
  for (const [name, node] of Object.entries(tree)) {
    if (name === '__extra' || (key !== '*' && name !== key)) continue
    if (remaining.length && isParameterTree(node)) {
      renameReferences(node, remaining, oldName, newName)
    } else if (!remaining.length && isParameterLeaf(node)) {
      if (node.value === oldName) node.value = newName
      if (node.default_value === oldName) node.default_value = newName
    }
  }
}

/** Renames a section in a settings draft and updates the declared references. */
export function renameParameterSection(
  draft: ParameterTree,
  rule: ConfigurationSectionRename,
  oldName: string,
  newName: string
): void {
  const parent = parameterTreeAtPath(draft, rule.path)
  const section = parent?.[oldName]
  if (!parent || !isParameterTree(section) || isFixedSectionKey(rule, oldName))
    throw new Error('This section cannot be renamed.')
  if (!newName) throw new Error('Enter a section name.')
  if (oldName === newName) return
  if (isFixedSectionKey(rule, newName) || Object.hasOwn(parent, newName))
    throw new Error(`The name “${newName}” is already in use in this section.`)
  if (rule.key_pattern && !new RegExp(rule.key_pattern).test(newName))
    throw new Error(`The section name must match ${rule.key_pattern}.`)

  for (const path of rule.references ?? []) {
    renameReferences(draft, path, oldName, newName)
  }
  Object.defineProperty(parent, newName, {
    value: section,
    enumerable: true,
    configurable: true,
    writable: true,
  })
  delete parent[oldName]
}
