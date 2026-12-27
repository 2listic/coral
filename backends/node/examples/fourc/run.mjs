import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import YAML from 'yaml'
import { run } from '../docker.mjs'

const [, , image, settings, model, mesh] = process.argv
const read = (file) => YAML.parse(readFileSync(file, 'utf8'))
const { pressure } = read(settings)
const input = read(model)
const load = input['DESIGN SURF NEUMANN CONDITIONS'][0]
if (!Number.isFinite(pressure) || load.TYPE !== 'orthopressure')
  throw Error('Expected a numeric surface pressure')
if (pressure !== load.VAL[0]) {
  // The upstream regression values are specific to the original pressure.
  delete input['RESULT DESCRIPTION']
  load.VAL[0] = pressure
}
copyFileSync(mesh, 'tutorial_vtu.vtu')
writeFileSync('solid.4C.yaml', YAML.stringify(input))
run(process.cwd(), image, ['solid.4C.yaml', 'result'])
