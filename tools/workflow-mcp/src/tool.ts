import { DiagnosticError } from './backend.ts'
import type { JsonObject } from './backend.ts'

function response(data: JsonObject, isError = false) {
  return {
    structuredContent: data,
    content: [{ type: 'text' as const, text: JSON.stringify(data) }],
    ...(isError && { isError }),
  }
}

export async function tool(call: () => JsonObject | Promise<JsonObject>) {
  try {
    return response(await call())
  } catch (error) {
    if (error instanceof DiagnosticError)
      return response({ error: error.diagnostic }, true)
    throw error
  }
}
