export type AssistantStatus = { profile: string; model?: string }

export type AssistantProposal = { changes: string[] }

export type AssistantEvent =
  | { kind: 'text'; delta: string }
  | { kind: 'tool'; name: string }

export interface WorkflowAssistantAPI {
  status(): Promise<AssistantStatus>
  reload(): Promise<AssistantStatus>
  prompt(text: string): Promise<{ proposal?: AssistantProposal }>
  abort(): Promise<void>
  apply(): Promise<void>
  discard(): Promise<void>
  reset(): Promise<void>
  subscribe(listener: (event: AssistantEvent) => void): () => void
}

export type PiTerminalSize = { cols: number; rows: number }
type PiTerminalEvent =
  | { kind: 'data'; text: string }
  | { kind: 'exit'; code: number }

export interface NativePiAPI {
  start(
    options: PiTerminalSize & { directory?: string }
  ): Promise<{ cwd: string }>
  input(text: string): Promise<void>
  resize(size: PiTerminalSize): Promise<void>
  stop(): Promise<void>
  subscribe(listener: (event: PiTerminalEvent) => void): () => void
}
