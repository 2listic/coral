import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import {
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from '@playwright/test'
import { format, resolveConfig } from 'prettier'
import ts from 'typescript'
import { pinNodesPanel } from '../../e2e/tutorials/capture.ts'

const root = fileURLToPath(new URL('../..', import.meta.url))
const catalogPath = path.join(root, 'site/src/data/video-tutorials.json')
const actionsThatUseLocators = new Map([
  ['click', 'Click the highlighted control.'],
  ['dblclick', 'Double-click the highlighted control.'],
  ['fill', 'Enter a value in the highlighted field.'],
  ['check', 'Select the highlighted option.'],
  ['uncheck', 'Clear the highlighted option.'],
  ['selectOption', 'Choose an option in the highlighted menu.'],
  ['press', 'Use the keyboard on the highlighted control.'],
  ['hover', 'Move the pointer to the highlighted control.'],
])

function actionSource({ code, caption, dragTarget, position }) {
  if (dragTarget) {
    const label = caption || 'Drag the highlighted node onto the canvas.'
    return `  await clip.dragNodeToCanvas(page, ${JSON.stringify(label)}, ${dragTarget}, ${JSON.stringify(position)})`
  }

  const source = ts.createSourceFile(
    'action.ts',
    code,
    ts.ScriptTarget.Latest,
    true
  )
  const statement = source.statements[0]
  const awaited = ts.isExpressionStatement(statement) && statement.expression
  const call = awaited && ts.isAwaitExpression(awaited) && awaited.expression
  const method = call && ts.isCallExpression(call) && call.expression
  const name =
    method && ts.isPropertyAccessExpression(method) && method.name.text
  const target =
    name &&
    actionsThatUseLocators.has(name) &&
    method.expression.getText(source)
  const label = caption || (target && actionsThatUseLocators.get(name))
  const checkpoint = label
    ? `  await clip.step(page, ${JSON.stringify(label)}${target ? `, { target: ${target} }` : ''})\n`
    : ''
  return (
    checkpoint +
    code
      .trim()
      .split('\n')
      .map((line) => `  ${line}`)
      .join('\n')
  )
}

export async function connectRecorder(page, onAction) {
  const context = page.context()
  // Playwright's CLI uses this recorder. Its programmatic event sink is internal.
  if (typeof context._enableRecorder !== 'function')
    throw new Error(
      'The installed Playwright does not expose the recording bridge.'
    )

  const initialUrl = page.url()
  function receive(actionPage, data, code, updated) {
    if (actionPage !== page || !code.trim()) return
    if (data.action.name === 'navigate' && data.action.url === initialUrl)
      return
    onAction(code, updated)
  }

  await context._enableRecorder(
    {
      language: 'playwright-test',
      mode: 'recording',
      recorderMode: 'api',
      omitCallTracking: true,
    },
    {
      actionAdded: (page, data, code) => receive(page, data, code, false),
      actionUpdated: (page, data, code) => receive(page, data, code, true),
    }
  )
  return () => context._disableRecorder()
}

async function recordPaletteDrops(page, onDrop) {
  await page.exposeBinding(
    'recordTutorialPaletteDrop',
    (_, { label, index, matches, x, y }) => {
      const tile = `page.getByTestId('sidebar-node').filter({ has: page.getByText(${JSON.stringify(label)}, { exact: true }) })`
      const dragTarget = matches > 1 ? `${tile}.nth(${index})` : tile
      onDrop({ dragTarget, position: { x, y } })
    }
  )

  await page.evaluate(() => {
    const tileSelector = '[data-testid="sidebar-node"]'
    const tileLabel = (tile) =>
      tile
        .querySelector(':scope > span')
        ?.textContent?.trim()
        .replace(/\s+/g, ' ')
    let source
    window.addEventListener(
      'dragstart',
      (event) => {
        source =
          event.target instanceof Element
            ? event.target.closest(tileSelector)
            : undefined
      },
      true
    )
    window.addEventListener(
      'dragend',
      () => {
        source = undefined
      },
      true
    )
    window.addEventListener(
      'drop',
      (event) => {
        const tile = source
        source = undefined
        if (!tile || !(event.target instanceof Element)) return
        const canvas = event.target.closest('.svelte-flow')
        const label = tileLabel(tile)
        if (!canvas || !label) return

        const rect = canvas.getBoundingClientRect()
        if (!rect.width || !rect.height) return
        const sameLabel = Array.from(
          document.querySelectorAll(tileSelector)
        ).filter((candidate) => tileLabel(candidate) === label)
        const index = sameLabel.indexOf(tile)
        if (index < 0) return
        const x = (event.clientX - rect.left) / rect.width
        const y = (event.clientY - rect.top) / rect.height
        if (x < 0 || x > 1 || y < 0 || y > 1) return
        void window.recordTutorialPaletteDrop({
          label,
          index,
          matches: sameLabel.length,
          x,
          y,
        })
      },
      true
    )
  })
}

async function recordActions() {
  const profile = await mkdtemp(path.join(tmpdir(), 'coral-tutorial-author-'))
  let app
  let terminal
  try {
    app = await electron.launch({
      args: [root],
      cwd: root,
      env: {
        ...process.env,
        E2E_TEST: '1',
        ELECTRON_USERDATA: profile,
        CORAL_SETTINGS_PRESET:
          process.env.CORAL_SETTINGS_PRESET ??
          process.env.DEALIIX_SETTINGS_PRESET ??
          'docker/presets/dev-stack.json',
        CORAL_TUTORIAL_DIR: profile,
        CORAL_TUTORIAL_INTERACTIVE: '1',
      },
    })
    const page = await app.firstWindow()
    await page.getByTestId('flow-canvas').waitFor({ state: 'visible' })
    await pinNodesPanel(page)

    const actions = []
    let caption = ''
    const { promise: finished, resolve: finish } = Promise.withResolvers()
    app.once('close', () => finish(true))
    page.once('close', () => finish(true))
    if (process.stdin.isTTY) {
      terminal = createInterface({
        input: process.stdin,
        output: process.stdout,
      })
      terminal.on('SIGINT', () => finish(false))
      terminal.once('close', () => finish(true))
      terminal.on('line', (line) => {
        if (!line.trim()) finish(true)
        else {
          caption = line.trim()
          console.log('Caption set for the next action.')
        }
      })
    }
    await page.exposeBinding('finishTutorialRecording', () => finish(true))
    await page.evaluate(() => {
      window.addEventListener(
        'keydown',
        (event) => {
          if (event.altKey && event.shiftKey && event.code === 'KeyS') {
            event.preventDefault()
            event.stopImmediatePropagation()
            window.finishTutorialRecording()
          }
        },
        true
      )
    })
    const appendAction = (action) => {
      actions.push({ ...action, caption })
      caption = ''
    }
    await recordPaletteDrops(page, appendAction)
    const stop = await connectRecorder(page, (code, updated) => {
      if (updated && actions.length && !actions.at(-1).dragTarget)
        actions.at(-1).code = code
      else appendAction({ code })
    })
    console.log(
      'Recording in Electron. Press Alt+Shift+S or Enter in this terminal to finish.'
    )
    console.log(
      'Optional: type a caption here for the next action, then press Enter.'
    )
    const save = await finished
    if (!page.isClosed()) await stop()
    return save ? actions : []
  } finally {
    terminal?.close()
    try {
      await app?.close()
    } finally {
      await rm(profile, { recursive: true, force: true })
    }
  }
}

async function generateTest(id, title, actions) {
  const file = path.join(root, 'e2e', `${id}.spec.ts`)
  const source = `import { test, expect } from './fixtures'
import { pinNodesPanel, tutorial } from './tutorials/capture'

test(${JSON.stringify(title)}, async ({ page }) => {
  const clip = tutorial(${JSON.stringify(id)})
  const pin = page.getByTitle('Switch between fixed and collapsible menu')
  const initiallyPinned = await pin.getAttribute('aria-pressed')
  await pinNodesPanel(page)
  try {
${actions
  .map(actionSource)
  .join('\n\n')
  .split('\n')
  .map((line) => line && '  ' + line)
  .join('\n')}

    await expect(page.getByTestId('flow-canvas')).toBeVisible()
    await clip.step(page, 'Review the result.')
    await clip.finish()
  } finally {
    if ((await pin.getAttribute('aria-pressed')) !== initiallyPinned) await pin.click()
  }
})
`
  const config = await resolveConfig(file)
  return format(source, { ...config, filepath: file })
}

function run(command, args) {
  const child = spawnSync(command, args, { cwd: root, stdio: 'inherit' })
  if (child.error) throw child.error
  if (child.status !== 0)
    throw new Error(
      `${command} exited with status ${child.status ?? child.signal}`
    )
}

async function main(args) {
  const usage =
    'Usage: ./start_recording.sh "Area" "Subsection" "Tutorial title" [--no-build] [--source-only]'
  if (args.includes('--help')) {
    console.log(usage)
    return
  }
  const [area, section, title, ...options] = args.map((arg) => arg.trim())
  if (
    !area ||
    !section ||
    !title ||
    options.some((option) => !['--no-build', '--source-only'].includes(option))
  )
    throw new Error(usage)
  const id = title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  if (!id || id.length > 100)
    throw new Error(
      'Choose a tutorial title that yields a name of 1–100 ASCII characters.'
    )

  const catalog = JSON.parse(await readFile(catalogPath, 'utf8'))
  const existing = catalog.find(
    (entry) => entry.id === id || entry.title === title
  )
  const specName = `tutorial-${id}`
  const spec = path.join(root, 'e2e', `${specName}.spec.ts`)
  if (!existing && existsSync(spec))
    throw new Error(`The test already exists: ${path.relative(root, spec)}`)
  if (!options.includes('--no-build')) run('npm', ['run', 'build'])

  const actions = await recordActions()
  if (!actions.length) {
    console.log('No recorded actions to save.')
    return
  }
  if (existing) {
    const drafts = path.join(root, 'test-results/tutorial-drafts')
    await mkdir(drafts, { recursive: true })
    const draft = await mkdtemp(path.join(drafts, `${existing.id}-`))
    const file = path.join(draft, `${existing.id}.spec.ts`)
    await writeFile(
      file,
      await generateTest(existing.id, existing.test, actions)
    )
    console.log(`Recorded draft: ${path.relative(root, file)}`)
    console.log(
      `Review and copy the recorded steps into e2e/${existing.spec}.spec.ts.`
    )
    return
  }

  const latest = JSON.parse(await readFile(catalogPath, 'utf8'))
  if (latest.some((item) => item.id === id || item.title === title))
    throw new Error(`The tutorial was added during recording: ${id}`)
  await writeFile(spec, await generateTest(id, title, actions), { flag: 'wx' })
  latest.push({
    id,
    area,
    section,
    title,
    description: title,
    spec: specName,
    test: title,
    firstSteps: false,
  })
  const temporary = `${catalogPath}.${process.pid}.tmp`
  await writeFile(temporary, JSON.stringify(latest, null, 2) + '\n')
  await rename(temporary, catalogPath)
  console.log(`Saved e2e/${specName}.spec.ts and its tutorial catalog entry.`)
  if (!options.includes('--source-only'))
    run('npm', ['run', 'tutorials:record', '--', id, '--no-build'])
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
