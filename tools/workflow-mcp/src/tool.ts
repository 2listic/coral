import { DiagnosticError } from './backend.ts'
import type { JsonObject } from './backend.ts'

export type ToolImage = {
  type: 'image'
  mimeType: string
  data: string
}

function response(data: JsonObject, isError = false, images: ToolImage[] = []) {
  return {
    structuredContent: data,
    content: [{ type: 'text' as const, text: JSON.stringify(data) }, ...images],
    ...(isError && { isError }),
  }
}

export async function tool(
  call: () => JsonObject | Promise<JsonObject>,
  images: ToolImage[] = []
) {
  try {
    const data = await call()
    return response(data, data.error !== undefined, images)
  } catch (error) {
    if (error instanceof DiagnosticError)
      return response({ error: error.diagnostic }, true)
    throw error
  }
}
