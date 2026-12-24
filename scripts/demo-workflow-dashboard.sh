#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
project_dir=$(pwd -P)
if [ ! -x node_modules/.bin/electron ]; then
  npm ci
fi
npm run build

demo_dir=$(mktemp -d "${TMPDIR:-/tmp}/dealiix-dashboard.XXXXXX")
mkdir -p "$demo_dir/userdata"
node --input-type=module - "$project_dir" "$demo_dir" <<'NODE'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [project, demo] = process.argv.slice(2)
const fixture = (...parts) => JSON.parse(readFileSync(join(project, ...parts), 'utf8'))
const workflow = fixture('examples', 'workflows', 'dashboard-preview.json')
workflow.extensions = {
  ...workflow.extensions,
  'dealiix.dashboard.v1': fixture('test_files', 'dashboard-preview', 'dashboard.json'),
}
writeFileSync(join(demo, 'dashboard-preview.json'), JSON.stringify(workflow, null, 2) + '\n')
const preference = (value) => ({ value, default_value: value, documentation: '', pattern: '', pattern_description: '' })
writeFileSync(join(demo, 'userdata', 'frontend.config.json'), JSON.stringify({
  'Workflow directory': preference(demo),
  Theme: preference('auto'),
  'VTK visualizer URL': preference(''),
  'Project server URL': preference(''),
  'Backend configuration file': preference(''),
  'Backend command': preference(JSON.stringify([
    process.execPath,
    join(project, 'test_files', 'dashboard-preview', 'backend.cjs'),
    join(demo, 'runs'),
  ])),
}))
NODE

printf '\nWorkflow: %s/dashboard-preview.json\n' "$demo_dir"
printf 'In Electron, use Import / Export → Import Graph, then Open dashboard → Start run.\n\n'
unset CORAL_SETTINGS_PRESET DEALIIX_SETTINGS_PRESET CORAL_DEFAULT_SETTINGS_PRESET
export ELECTRON_USERDATA="$demo_dir/userdata"
exec electron --no-sandbox "$@" .
