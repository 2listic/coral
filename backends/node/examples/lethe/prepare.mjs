import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parsePrm, parameterText } from '../../src/parameters.mjs'
import { initialize, profile, work } from '../profile.mjs'
import { download, run, solver } from '../docker.mjs'

const image =
  'ghcr.io/chaos-polymtl/lethe@sha256:5b84ae500b832b311c36571eaa8cbbba8ef981434404e101f90d8d7ca836d8be'
initialize()
run(
  work,
  image,
  ['navier_stokes_parameter_template'],
  ['--platform', 'linux/amd64']
)
const defaults = parsePrm(readFileSync(join(work, 'template-2d.prm'), 'utf8'))
const cavity = parsePrm(
  download(
    'https://raw.githubusercontent.com/chaos-polymtl/lethe/b4d6bc2b070ed52727e8b8b0fd9bda82e874f558/examples/incompressible-flow/2d-lid-driven-cavity/cavity.prm',
    'upstream.prm',
    '3382e988d5e14b8d2577311219d4f22729ae74413cacba6f07538dfb88b54337'
  )
)
// The generator declares one sample boundary. The cavity defines two.
// Keep the upstream sections and take the output name from the installed solver.
cavity['simulation control']['output name'] =
  defaults['simulation control']['output name']
writeFileSync(
  join(work, 'cavity-template.prm'),
  parameterText(cavity, 'cavity.prm')
)
profile(
  {
    Lethe: solver(
      'Lethe',
      join(import.meta.dirname, 'run.mjs'),
      image,
      ['settings'],
      'out.pvd'
    ),
  },
  { Cavity: { target: 'local', filename: 'cavity.prm' } }
)
