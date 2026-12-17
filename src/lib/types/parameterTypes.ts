export type ConfigurationSchema = boolean | Record<string, unknown>

export type ParameterLeaf = {
  value: string
  default_value: string
  documentation: string
  editor?: {
    kind: string
    choices?: string[]
    minimum?: number
    maximum?: number
    port_type?: string
  }
  pattern?: string
  pattern_description?: string
  actions?: string
  selection_options?: string
  __extra?: boolean
}

/** boolean | undefined — required by TypeScript to accommodate `__extra?: boolean` in the index signature. */
export type Extra = boolean | undefined

export type ParameterNode = ParameterLeaf | ParameterTree

export interface ParameterTree {
  __extra?: boolean
  [key: string]: ParameterNode | Extra
}
