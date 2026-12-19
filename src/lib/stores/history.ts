export type History<Entry> = { past: Entry[]; future: Entry[] }
export type HistoryDirection = 'undo' | 'redo'

const historyLimit = 50

export function recordHistory<Entry>(
  history: History<Entry>,
  previous: Entry
): History<Entry> {
  return {
    past: [...history.past, previous].slice(-historyLimit),
    future: [],
  }
}

export function stepHistory<Entry>(
  history: History<Entry>,
  direction: HistoryDirection,
  snapshot: () => Entry
) {
  const from = direction === 'undo' ? 'past' : 'future'
  const to = from === 'past' ? 'future' : 'past'
  const stack = history[from]
  if (!stack.length) return undefined

  return {
    entry: stack[stack.length - 1],
    history: {
      past: history.past,
      future: history.future,
      [from]: stack.slice(0, -1),
      [to]: [...history[to], snapshot()],
    },
  }
}
