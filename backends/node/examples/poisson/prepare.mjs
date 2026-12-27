import { resolve } from 'node:path'
import { initialize, profile } from '../profile.mjs'

const [, , workspace, cpp, dealii, immersx] = process.argv
if (!workspace || !cpp || !dealii || !immersx)
  throw Error('Expected WORKSPACE CORAL_CPP DEALII_PLUGIN IMMERSX_PLUGIN')
initialize()
const plugin = (node_id, plugin_id, path) => ({
  target: 'local',
  node_id,
  binary: resolve(cpp),
  plugin: resolve(path),
  plugin_id,
})
profile(
  {
    Mesh: plugin('CoralLocal', 'dealii', dealii),
    Poisson: plugin('immersx::coral', 'immersx', immersx),
  },
  { Parameters: { target: 'local', filename: 'poisson.prm' } }
)
