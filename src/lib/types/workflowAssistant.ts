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
