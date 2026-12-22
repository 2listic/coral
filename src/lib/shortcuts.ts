import type { ParameterTree } from './types/parameterTypes'

export const defaultShortcuts = {
  Undo: 'Mod+Z',
  Redo: 'Mod+Shift+Z',
  Delete: 'Backspace',
  'Multi-select': 'Mod',
  'Selection box': 'Shift',
}
export type Shortcuts = typeof defaultShortcuts
export type ShortcutAction = keyof Shortcuts

const actions = Object.keys(defaultShortcuts) as ShortcutAction[]
const mac = globalThis.navigator?.userAgent.includes('Mac')
const reserved: Record<string, string> = {
  'Mod+F': 'Find canvas nodes',
  'Mod+A': 'Select all',
  'Mod+C': 'Copy',
  'Mod+V': 'Paste',
  'Mod+X': 'Cut',
  'Mod+Q': 'Quit',
  'Mod+W': 'Close window',
  'Mod+R': 'Reload',
}

/** Read sparse or legacy settings.
 * @param tree Desktop parameter tree.
 * @returns A complete binding for every action.
 */
export function readShortcuts(tree?: ParameterTree): Shortcuts {
  const values = { ...defaultShortcuts }
  const section = tree?.Shortcuts as ParameterTree | undefined
  for (const action of actions) {
    const leaf = section?.[action]
    if (leaf && typeof leaf === 'object' && typeof leaf.value === 'string')
      values[action] = leaf.value
  }
  return values
}

/** Encode shortcut settings as desktop parameter leaves.
 * @param bindings Chosen keys.
 * @returns A settings section with portable defaults.
 */
export function shortcutSection(bindings: Shortcuts): ParameterTree {
  return Object.fromEntries(
    actions.map((action) => [
      action,
      {
        value: bindings[action],
        default_value: defaultShortcuts[action],
        documentation: `Keyboard shortcut for ${action}.`,
        editor: { kind: 'text' },
      },
    ])
  )
}

/** Check collisions before enabling or saving a draft.
 * @param bindings Active choices.
 * @returns An explanation of the first conflict, if any.
 */
export function shortcutConflict(bindings: Shortcuts) {
  const occupied = new Map(Object.entries(reserved))
  if (bindings.Redo === defaultShortcuts.Redo) occupied.set('Mod+Y', 'Redo')
  for (const action of actions) {
    const value = bindings[action]
    const other = occupied.get(value)
    if (other)
      return `${action} conflicts with ${other}. Choose a different shortcut.`
    occupied.set(value, action)
  }
}

/** Translate portable modifiers into the key names used by Svelte Flow.
 * @param key A selection modifier.
 * @returns The platform's KeyboardEvent.key value.
 */
export function modifierKey(key: string) {
  return key === 'Mod' ? (mac ? 'Meta' : 'Control') : key
}

/** Show the local key names in Settings.
 * @param key A portable binding.
 * @returns The platform-specific label.
 */
export function shortcutLabel(key: string) {
  if (mac && key === 'Backspace') return 'Delete (⌫)'
  if (mac && key === 'Delete') return 'Forward Delete (Fn+⌫)'
  return key
    .replace('Mod', mac ? 'Command' : 'Ctrl')
    .replace('Alt', mac ? 'Option' : 'Alt')
}

/** Match a keyboard event without intercepting text edits.
 * @param event Browser keyboard event.
 * @param bindings Currently saved preferences.
 * @returns The requested history operation, if any.
 */
export function historyShortcut(event: KeyboardEvent, bindings: Shortcuts) {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.altKey ||
    !(event.metaKey || event.ctrlKey)
  )
    return
  const target = event.target
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest('input, textarea, select, [role="textbox"]'))
  )
    return
  const key = `Mod+${event.shiftKey ? 'Shift+' : ''}${event.key.toUpperCase()}`
  if (key === bindings.Undo) return 'undo'
  if (
    key === bindings.Redo ||
    (key === 'Mod+Y' && bindings.Redo === defaultShortcuts.Redo)
  )
    return 'redo'
}
