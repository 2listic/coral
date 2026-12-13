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
let profileRequest = 0
let loadingProfile = $state(false)

function showError(reason: unknown) {
  const message = reason instanceof Error ? reason.message : String(reason)
  error = message.replace(/^Error invoking remote method '[^']+': Error: /, '')
}

async function loadProfile(request: () => Promise<AssistantStatus>) {
  const current = ++profileRequest
  loadingProfile = true
  try {
    const result = await request()
    if (current === profileRequest) status = result
  } catch (reason) {
    if (current === profileRequest) {
      status = undefined
      showError(reason)
    }
  } finally {
    if (current === profileRequest) loadingProfile = false
  }
}

function clearConversation() {
  generation++
  messages = []
  streaming = ''
  proposal = undefined
  activity = ''
  busy = false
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
  get loadingProfile() {
    return loadingProfile
  },
  initialize() {
    const api = window.electron?.assistant
    if (!api) {
      error = 'The assistant requires the desktop app.'
      return
    }
    void loadProfile(() => api.status())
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
  async reload() {
    const api = window.electron?.assistant
    if (!api) return
    clearConversation()
    error = ''
    await loadProfile(() => api.reload())
  },
  async send(text: string) {
    if (busy || loadingProfile || !status?.model || !text.trim()) return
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
    clearConversation()
    if (status) error = ''
    void window.electron?.assistant?.reset().catch(showError)
  },
}
