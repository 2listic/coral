import { resolve } from 'node:path'
import { initialize, profile } from '../profile.mjs'

const [, , workspace, cpp, dealii, immersx] = process.argv
if (!workspace || !cpp || !dealii || !immersx)
  throw Error('Expected WORKSPACE CORAL_CPP DEALII_PLUGIN IMMERSX_PLUGIN')
initialize()
const plugin = (node_id, path) => ({
  target: 'local',
  kind: 'V1 compatible backend',
  transport: 'CLI',
  node_id,
  binary: resolve(cpp),
  environment: { CORAL_PLUGIN: resolve(path) },
})
profile(
  {
    Mesh: { ...plugin('CoralLocal', dealii), dependency_ports: true },
    Poisson: plugin('immersx::coral', immersx),
  },
  { Parameters: { target: 'local', filename: 'poisson.prm' } }
)
