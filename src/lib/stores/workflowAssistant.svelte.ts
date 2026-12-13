import type {
  AssistantProposal,
  AssistantStatus,
} from '../types/workflowAssistant'

type Message = { role: 'You' | 'Assistant'; text: string }

let status = $state<AssistantStatus>()
let messages = $state<Message[]>([])
let streaming = $state('')
let activity = $state('')
let error = $state('')
let busy = $state(false)
let proposal = $state<AssistantProposal>()
let generation = 0

function showError(reason: unknown) {
  const message = reason instanceof Error ? reason.message : String(reason)
  error = message.replace(/^Error invoking remote method '[^']+': Error: /, '')
}

export const workflowAssistant = {
  get status() {
    return status
  },
  get messages() {
    return messages
  },
  get streaming() {
    return streaming
  },
  get activity() {
    return activity
  },
  get error() {
    return error
  },
  get busy() {
    return busy
  },
  get proposal() {
    return proposal
  },
  initialize() {
    const api = window.electron?.assistant
    if (!api) {
      error = 'The assistant requires the desktop app.'
      return
    }
    void api.status().then((value) => {
      status = value
    }, showError)
    return api.subscribe((event) => {
      if (!busy) return
      if (event.kind === 'text') {
        streaming += event.delta
        activity = ''
      } else {
        activity = event.name
      }
    })
  },
  async connect(key: string) {
    if (busy) return false
    busy = true
    error = ''
    try {
      status = await window.electron.assistant!.connect(key)
      messages = []
      return true
    } catch (reason) {
      showError(reason)
      return false
    } finally {
      busy = false
    }
  },
  async send(text: string) {
    if (busy || !status?.configured || !text.trim()) return
    const current = generation
    messages.push({ role: 'You', text: text.trim() })
    proposal = undefined
    error = ''
    busy = true
    activity = 'Thinking…'
    try {
      const reply = await window.electron.assistant!.prompt(text)
      if (current === generation) proposal = reply.proposal
    } catch (reason) {
      if (current === generation) showError(reason)
    } finally {
      if (current === generation) {
        if (streaming) messages.push({ role: 'Assistant', text: streaming })
        streaming = ''
        busy = false
        activity = ''
      }
    }
  },
  async stop() {
    activity = 'Stopping…'
    await window.electron.assistant!.abort().catch(showError)
  },
  async resolveProposal(apply: boolean) {
    if (busy || !proposal) return
    busy = true
    proposal = undefined
    error = ''
    try {
      const api = window.electron.assistant!
      if (apply) {
        await api.apply()
        messages.push({ role: 'Assistant', text: 'Applied to the workflow.' })
      } else {
        await api.discard()
      }
    } catch (reason) {
      showError(reason)
    } finally {
      busy = false
    }
  },
  reset() {
    generation++
    messages = []
    streaming = ''
    proposal = undefined
    activity = ''
    if (status) error = ''
    busy = false
    void window.electron?.assistant?.reset().catch(showError)
  },
}
