import { readFileSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { restricted } from './configuration.mjs'
import { regular, entries, fail, read, relative, sha } from './core.mjs'
import { quote, shell } from './machine.mjs'

const limit = 8 * 1024 * 1024
export function exportRun(run) {
  if (restricted())
    fail(
      'unsupported_operation',
      'Bash export is disabled for managed profiles'
    )
  function invalid() {
    fail('export_unavailable', 'Missing or incomplete command recording')
  }
  if (read(join(run, 'state.json')).state !== 'succeeded') invalid()
  try {
    const plan = read(join(run, 'plan.json'))
    const journal = join(run, 'commands.jsonl')
    if (statSync(journal).size > limit) invalid()
    const rows = readFileSync(journal, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((s) => JSON.parse(s))
    const completed = new Set(),
      fresh = new Set()
    for (const { stage, kind } of rows) {
      if (
        completed.has(stage) ||
        !plan.parents[stage].every((k) => completed.has(k))
      )
        invalid()
      completed.add(stage)
      if (kind !== 'cached') fresh.add(stage)
    }
    if (completed.size !== Object.keys(plan.stages).length) invalid()
    const pattern = new RegExp(
      '(?<=/)' + basename(run) + '(?=/([A-Za-z0-9_-]+))',
      'g'
    )
    function word(text) {
      const parts = []
      let start = 0
      for (const m of text.matchAll(pattern))
        if (fresh.has(m[1])) {
          parts.push(quote(text.slice(start, m.index)))
          start = m.index + m[0].length
        }
      parts.push(quote(text.slice(start)))
      return parts.join('"$replay_id"')
    }
    const command = (argv) => argv.map(word).join(' ')
    const lines = [
      '#!/usr/bin/env bash',
      '# Recorded by Coral. Review commands and embedded settings before running.',
      'set -euo pipefail',
      'umask 077',
      'replay_id="replay-$(date +%s)-$$-$RANDOM"',
      'echo "Replay directory ID: $replay_id"',
    ]
    let bytes = 0
    for (const row of rows) {
      const { stage, kind, directory, inputs } = row
      if (!/^[A-Za-z0-9_-]+$/.test(stage)) invalid()
      lines.push('', '# Stage ' + stage)
      if (kind === 'cached') {
        lines.push('# Cache hit. Reuse the original outputs.')
        continue
      }
      if (!directory.endsWith('/' + basename(run) + '/' + stage)) invalid()
      const body = [
        'mkdir -p -- ' + quote(dirname(dirname(directory))) + '/"$replay_id"',
        'mkdir -- ' + word(directory),
        'cd -- ' + word(directory),
      ]
      const folders = new Set(row.delegated ? ['status'] : [])
      for (const name of [
        ...Object.keys(plan.stages[stage].outputs),
        ...Object.keys(inputs),
      ]) {
        if (!relative(name)) invalid()
        if (dirname(name) !== '.') folders.add(dirname(name))
      }
      for (const folder of folders) body.push('mkdir -p -- ' + quote(folder))
      for (const [name, hash] of entries(inputs)) {
        const root = join(run, 'inputs', stage),
          file = join(root, name)
        if (!regular(root, file) || (bytes += statSync(file).size) > limit)
          invalid()
        const text = readFileSync(file, 'utf8')
        if (sha(text) !== hash) invalid()
        body.push("printf '%s' " + word(text) + ' > ' + quote(name))
      }
      if (kind === 'execute') body.push(command(row.argv) + ' </dev/null')
      else if (kind === 'slurm')
        body.push(
          command([
            ...row.sbatch.filter(
              (arg) =>
                !/^--(hold|dependency=|kill-on-invalid-dep=|job-name=)/.test(
                  arg
                )
            ),
            '--wait',
            'job.sh',
          ]) + ' </dev/null'
        )
      else if (!['transfer', 'materialize', 'internal'].includes(kind))
        invalid()
      if (row.ssh.length) {
        const delimiter = 'CORAL_' + sha(body.join('\n')).slice(0, 16)
        lines.push(
          shell(row.ssh) + ' bash -s -- "$replay_id" <<\'' + delimiter + "'",
          'set -euo pipefail',
          'umask 077',
          'replay_id=$1',
          ...body,
          delimiter
        )
      } else lines.push('(', ...body, ')')
      if (kind === 'transfer' && row.commands.length)
        lines.push(row.commands.map(command).join(' | '))
    }
    const script = lines.join('\n') + '\n'
    if (Buffer.byteLength(script) > limit || script.includes('\0')) invalid()
    return { run_id: basename(run), script }
  } catch {
    invalid()
  }
}
