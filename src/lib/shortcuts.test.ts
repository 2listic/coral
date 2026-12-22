import { expect, it } from 'vitest'
import {
  defaultShortcuts,
  readShortcuts,
  shortcutConflict,
  shortcutSection,
} from './shortcuts'

it('applies defaults to legacy settings and round-trips partial bindings', () => {
  expect(readShortcuts({})).toEqual(defaultShortcuts)
  const draft = { ...defaultShortcuts, Undo: 'Mod+J' }
  const { Undo } = shortcutSection(draft)
  expect(readShortcuts({ Shortcuts: { Undo } })).toEqual(draft)
})

it('rejects duplicate keys, editor shortcuts and the default redo alias', () => {
  expect(shortcutConflict(defaultShortcuts)).toBeUndefined()
  expect(shortcutConflict({ ...defaultShortcuts, Undo: 'Mod+Y' })).toContain(
    'Redo'
  )
  expect(
    shortcutConflict({ ...defaultShortcuts, Undo: 'Mod+Y', Redo: 'Mod+J' })
  ).toBeUndefined()
  expect(shortcutConflict({ ...defaultShortcuts, Undo: 'Mod+F' })).toContain(
    'Find canvas nodes'
  )
  expect(
    shortcutConflict({ ...defaultShortcuts, 'Selection box': 'Mod' })
  ).toContain('Multi-select')
})
