import { auth } from '../stores/auth.svelte'
import { frontendSettingsState } from '../stores/frontendSettings.svelte'

export const login = async (data: { username: string; password: string }) => {
  const baseUrl = frontendSettingsState.projectServerUrl
  const response = await fetch(`${baseUrl}/api/users/login`, {
    method: 'POST',
    redirect: 'error',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username: data.username,
      password: data.password,
    }),
  })

  if (!response.ok) {
    throw new Error(`${response.statusText}, HTTP status: ${response.status}`)
  }

  const result = await response.json()
  if (baseUrl !== frontendSettingsState.projectServerUrl)
    throw new Error('Project server changed during sign-in.')
  await auth.signIn({
    server: baseUrl,
    token: result.token,
    username: data.username,
  })
  return result
}
