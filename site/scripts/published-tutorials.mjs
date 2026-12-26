import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'

// Only a production Pages build may recover a failed clip. Never use a PR
// preview or a leftover file from an earlier local recording as the source.
export function publishedTutorials(env = process.env) {
  const base = env.CORAL_PUBLISHED_TUTORIALS
  if (
    !base ||
    env.CORAL_PREVIEW_PR ||
    env.GITHUB_REF !== 'refs/heads/main' ||
    !['push', 'schedule', 'workflow_dispatch'].includes(env.GITHUB_EVENT_NAME)
  )
    return undefined
  if (new URL(base).protocol !== 'https:' || !base.endsWith('/'))
    throw new Error('Expected the HTTPS directory of published tutorials.')

  async function get(name) {
    const response = await fetch(new URL(name, base), {
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    })
    if (!response.ok)
      throw new Error(
        `Cannot retrieve published ${name} (HTTP ${response.status})`
      )
    return response
  }

  let manifest
  return async (id, output) => {
    manifest ??= await (await get('manifest.json')).json()
    const clip = manifest[id]
    if (
      clip?.video !== `${id}.webm` ||
      clip.poster !== `${id}.webp` ||
      !Number.isFinite(clip.seconds) ||
      clip.seconds <= 0 ||
      !/^[a-f0-9]{12}$/.test(clip.version)
    )
      throw new Error(`No valid published recording for ${id}`)

    const { video, poster, version, seconds, bytes } = clip
    const download = async (file) =>
      Buffer.from(await (await get(`${file}?v=${version}`)).arrayBuffer())
    const data = await download(video)
    if (
      data.length !== bytes ||
      createHash('sha256').update(data).digest('hex').slice(0, 12) !== version
    )
      throw new Error(
        `Published recording does not match the manifest for ${id}`
      )
    const cover = await download(poster)
    // Decode the entire clip and poster before replacing either published file.
    for (const input of [data, cover]) {
      execFileSync(
        'ffmpeg',
        [
          '-v',
          'error',
          '-xerror',
          '-abort_on',
          'empty_output',
          '-protocol_whitelist',
          'pipe',
          '-i',
          'pipe:0',
          '-map',
          '0:v:0',
          '-f',
          'null',
          '-',
        ],
        { input }
      )
    }
    await writeFile(path.join(output, video), data)
    await writeFile(path.join(output, poster), cover)
    console.warn(
      `::warning::Using previous recording for ${id} (version ${version})`
    )
    return { video, poster, seconds, bytes, version, previous: true }
  }
}
