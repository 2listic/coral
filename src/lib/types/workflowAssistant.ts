export type AssistantStatus = { model: string; configured: boolean }

export type AssistantProposal = { changes: string[] }

export type AssistantEvent =
  | { kind: 'text'; delta: string }
  | { kind: 'tool'; name: string }

export interface WorkflowAssistantAPI {
  status(): Promise<AssistantStatus>
  connect(key: string): Promise<AssistantStatus>
  prompt(text: string): Promise<{ proposal?: AssistantProposal }>
  abort(): Promise<void>
  apply(): Promise<void>
  discard(): Promise<void>
  reset(): Promise<void>
  subscribe(listener: (event: AssistantEvent) => void): () => void
}
