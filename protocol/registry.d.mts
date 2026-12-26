export function publicRegistry<H>(
  registry: Record<string, unknown> & { __backend: H }
): Record<string, unknown> & { __backend: H }

export const PRIMITIVE_NODE_TYPES: string[]
export const PRIMITIVE_VALUE_PATH: string[]

export function canvasRegistry<H>(
  registry: Record<string, unknown> & { __backend: H }
): Record<string, unknown> & { __backend: H }

export function publishTemplate<T>(entry: T): T
export function sharedPort(
  inputs: Record<string, unknown>,
  id: string,
  port: object
): boolean
