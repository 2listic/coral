/** The fields of a Pi model that identify it. */
export type PiModelIdentity = { provider: string; id: string; api: string }

/**
 * Labels the model a Pi session will use.
 * @param model - The session's model. Pi supplies a placeholder whose provider, id and api are all `unknown` when the profile configures none.
 * @returns `provider/id`, or `undefined` for a missing or placeholder model.
 */
export function piModelLabel(
  model: PiModelIdentity | undefined
): string | undefined {
  if (!model || isPlaceholder(model)) return undefined
  return `${model.provider}/${model.id}`
}

// ── Private helpers ──

function isPlaceholder({ provider, id, api }: PiModelIdentity) {
  return provider === 'unknown' && id === 'unknown' && api === 'unknown'
}
