import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../stores/frontendSettings.svelte', () => ({
  frontendSettingsState: { projectServerUrl: 'https://projects.example' },
}))
vi.mock('../stores/canvasActivity.svelte', () => ({
  canvasActivityState: {
    track: (_label: string, operation: () => unknown) => operation(),
  },
}))
vi.mock('../stores/auth.svelte', () => ({ auth: { token: 'fixture-token' } }))

import { ApiError } from './api'
import { updateProjectPermission } from './projects'

afterEach(() => vi.unstubAllGlobals())

describe('editing an existing project grant', () => {
  it('updates the same grant in both directions and reads the saved role', async () => {
    let permission = 'read'
    const fetch = vi.fn(async (_url, request: RequestInit) => {
      permission = JSON.parse(String(request.body)).permission_level
      return Response.json({
        user: { user_id: 7, permission_level: permission },
      })
    })
    vi.stubGlobal('fetch', fetch)

    for (const role of ['write', 'read'] as const) {
      await expect(updateProjectPermission(4, 7, role)).resolves.toEqual({
        user: { user_id: 7, permission_level: role },
      })
      expect(fetch).toHaveBeenLastCalledWith(
        'https://projects.example/api/projects/4/share/7',
        expect.objectContaining({
          body: JSON.stringify({ permission_level: role }),
          headers: expect.objectContaining({
            Authorization: 'Bearer fixture-token',
          }),
          method: 'PUT',
        })
      )
    }
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('propagates a server denial instead of confirming the edit', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ error: 'Permission denied' }, { status: 403 })
      )
    )
    await expect(updateProjectPermission(4, 7, 'write')).rejects.toEqual(
      new ApiError('Permission denied', 403, { error: 'Permission denied' })
    )
  })
})
