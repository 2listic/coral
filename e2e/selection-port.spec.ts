import { _electron as electron, expect, test } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { simulateDragToCanvas } from './helpers'

test('dragging a selection input creates a connected literal with the requested choices', async ({}, info) => {
  const helper = info.outputPath('service.cjs')
  await mkdir(dirname(helper), { recursive: true })
  const registry = {
    __backend: {
      id: 'solver',
      operations: ['describe', 'validate', 'submit', 'status'],
      registry_digest: 'sha256:' + '3'.repeat(64),
      configuration_digest: '',
    },
    algorithm: {
      type: 'algorithm',
      display_name: 'Algorithm',
      inputs: {
        method: { name: 'Method', type: 'selection', choices: ['CG', 'GMRES'] },
      },
      outputs: {},
    },
    choose: {
      type: 'choose',
      selection_source: true,
      hidden: true,
      value: 'sample',
      inputs: {},
      outputs: {
        result: {
          name: 'Selected method',
          type: 'selection',
          choices: ['sample'],
        },
      },
    },
  }
  await writeFile(
    helper,
    `
    const {version,operation,network} = JSON.parse(require('node:fs').readFileSync(0,'utf8'))
    let result
    if (operation === 'describe') result = ${JSON.stringify(registry)}
    else if (operation === 'validate') result = { valid:true }
    else if (operation === 'submit') {
      const {nodes,edges}=network.workflow
      const edge=Object.values(edges)[0], source=nodes[edge.source.node]
      if (source.type !== 'choose' || source.value !== 'GMRES' ||
          JSON.stringify(source.choices) !== '["CG","GMRES"]' ||
          edge.source.port !== 'result' || edge.target.port !== 'method') throw Error('Invalid saved selection')
      result={run_id:'run-'+'7'.repeat(32),revision:1,state:'succeeded',nodes:{}}
    }
    console.log(JSON.stringify({version,operation,result}))
  `
  )
  const app = await electron.launch({
    args: [process.cwd(), '--no-sandbox'],
    env: {
      ...process.env,
      E2E_TEST: '1',
      ELECTRON_USERDATA: info.outputPath('user'),
      DEALIIX_BACKEND_COMMAND: JSON.stringify([process.execPath, helper]),
      DEALIIX_CONFIGURATION: '',
    },
  })
  try {
    const page = await app.firstWindow()
    await page.getByTestId('sidebar').hover()
    const tile = page
      .getByTestId('sidebar-node')
      .filter({ hasText: 'Algorithm' })
    await expect(tile).toBeVisible()
    await simulateDragToCanvas(page, tile, { x: 0.62, y: 0.4 })
    const port = page.locator('.svelte-flow__node [data-handleid="input-0"]')
    await expect(port).toBeVisible()
    const box = (await port.boundingBox())!
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 160, y + 100, { steps: 20 })
    await page.mouse.up()
    const choice = page.getByRole('combobox', { name: 'Selected method' })
    await expect(choice.getByRole('option')).toHaveText(['CG', 'GMRES'])
    await choice.selectOption('GMRES')
    await expect(page.locator('.svelte-flow__edge')).toHaveCount(1)
    await page.getByTitle('Run', { exact: true }).click()
    await page.getByRole('button', { name: 'Run new job', exact: true }).click()
    await expect(page.getByText('succeeded', { exact: true })).toBeVisible()
  } finally {
    await app.close()
  }
})
