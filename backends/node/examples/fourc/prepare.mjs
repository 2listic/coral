import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
import YAML from 'yaml'
import { initialize, profile, work } from '../profile.mjs'
import { download, solver } from '../docker.mjs'

const image = process.argv[3]
if (!image || image.startsWith('-'))
  throw Error('Expected WORKSPACE FOURC_IMAGE')
initialize()
const base =
  'https://raw.githubusercontent.com/4C-multiphysics/4C/85375f44a6016ed39516ba1d3c9f501e6ae02888/tests/tutorials/solid/'
const input = 'tutorial_solid_vtu.4C.yaml'
const yaml = YAML.parse(
  download(
    base + input,
    input,
    'a0ba95a67fc837a5b66e7b1fab859a023a03b7f1410a78e5c243d6771584256b'
  )
)
download(
  base + 'tutorial_vtu.vtu',
  'tutorial_vtu.vtu',
  '200fd9b926c91a05b2ff4135f9517541ecd031b8ae0d0fbe6f4398566c00d27a'
)
// Expose one numeric control instead of asking the reader to edit a YAML sequence.
const load = yaml['DESIGN SURF NEUMANN CONDITIONS'][0]
if (load.TYPE !== 'orthopressure') throw Error('Expected an orthopressure load')
writeFileSync(
  join(work, 'load.yaml'),
  YAML.stringify({ pressure: load.VAL[0] })
)
profile(
  {
    FourC: solver(
      'FourC',
      join(import.meta.dirname, 'run.mjs'),
      image,
      ['settings', 'model', 'mesh'],
      'result-structure.pvd'
    ),
  },
  { Load: { target: 'local', filename: 'pressure.yaml' } }
)
