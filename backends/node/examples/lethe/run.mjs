import { copyFileSync } from 'node:fs'
import { run } from '../docker.mjs'

const [, , image, parameters] = process.argv
copyFileSync(parameters, 'cavity.prm')
run(
  process.cwd(),
  image,
  ['lethe-fluid', 'cavity.prm'],
  ['--platform', 'linux/amd64']
)
