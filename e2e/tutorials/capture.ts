import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { connectHandles, simulateDragToCanvas } from '../helpers.ts'

const enabled = process.env.DEALIIX_TUTORIAL_DIR !== undefined

type Frame = { file: string; seconds: number }
type Point = { x: number; y: number }
type Shot = {
  target?: Locator
  seconds?: number
  drag?: { pointer: Point; label?: string }
}

export async function pinNodesPanel(page: Page) {
  const pin = page.getByTitle('Switch between fixed and collapsible menu')
  if ((await pin.getAttribute('aria-pressed')) === 'false') await pin.click()
  await expect(pin).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('sidebar-search')).toBeVisible()
  await expect
    .poll(async () => (await page.getByTestId('sidebar').boundingBox())?.width)
    .toBeCloseTo(await page.evaluate(() => innerWidth / 4), 0)
}

export function tutorial(id: string) {
  const frames: Frame[] = []
  const directory = join(test.info().outputDir, 'tutorial', id)

  async function step(
    page: Page,
    caption: string,
    { target, seconds = 2, drag }: Shot = {}
  ) {
    if (!enabled) return
    const box = target ? await target.boundingBox() : null
    if (target && !box) throw new Error(`Tutorial target is hidden: ${caption}`)

    await mkdir(directory, { recursive: true })
    const overlay = await page.evaluateHandle(
      ({ caption, box, drag }) => {
        const element = document.createElement('div')
        element.setAttribute('popover', 'manual')
        Object.assign(element.style, {
          position: 'fixed',
          inset: '0',
          width: '100vw',
          height: '100vh',
          padding: '0',
          margin: '0',
          border: '0',
          background: 'transparent',
          pointerEvents: 'none',
          overflow: 'hidden',
        })
        const label = document.createElement('div')
        label.textContent = caption
        Object.assign(label.style, {
          position: 'absolute',
          right: '24px',
          bottom: '20px',
          maxWidth: '65%',
          background: '#182633',
          color: '#fff',
          borderRadius: '8px',
          padding: '9px 14px',
          font: '600 19px/1.35 system-ui',
        })
        element.append(label)
        if (box) {
          const marker = document.createElement('div')
          Object.assign(marker.style, {
            position: 'absolute',
            left: `${box.x - 4}px`,
            top: `${box.y - 4}px`,
            width: `${box.width + 8}px`,
            height: `${box.height + 8}px`,
            borderRadius: '6px',
            boxShadow: '0 0 0 2px #fff, 0 0 0 5px #1383a0',
          })
          element.append(marker)
        }
        if (drag) {
          const { pointer, label } = drag
          const cursor = document.createElement('div')
          Object.assign(cursor.style, {
            position: 'absolute',
            left: `${pointer.x - 8}px`,
            top: `${pointer.y - 8}px`,
            width: '16px',
            height: '16px',
            borderRadius: '50%',
            background: '#1383a0',
            boxShadow: '0 0 0 2px #fff, 0 0 0 4px #1383a0',
          })
          element.append(cursor)
          if (label) {
            const draggedTile = document.createElement('div')
            draggedTile.textContent = label
            Object.assign(draggedTile.style, {
              position: 'absolute',
              left: `${pointer.x + 14}px`,
              top: `${pointer.y + 14}px`,
              maxWidth: '14rem',
              padding: '6px 10px',
              border: '2px solid #1383a0',
              borderRadius: '6px',
              background: '#fff',
              color: '#182633',
              font: '600 16px/1.3 system-ui',
              boxShadow: '0 2px 6px #0003',
            })
            element.append(draggedTile)
          } else {
            const style = document.createElement('style')
            style.textContent =
              '.svelte-flow__connection-path { stroke: #1383a0; stroke-width: 3px; }'
            element.append(style)
          }
        }
        document.body.append(element)
        element.showPopover()
        return element
      },
      { caption, box, drag }
    )
    const file = `frame-${frames.length + 1}.png`
    try {
      await page.screenshot({
        path: join(directory, file),
        scale: 'css',
        animations: 'disabled',
      })
      frames.push({ file, seconds })
    } finally {
      await overlay.evaluate((element) => element.remove())
      await overlay.dispose()
    }
  }

  return {
    enabled,

    async pinNodesPanel(page: Page) {
      if (enabled) await pinNodesPanel(page)
    },

    async frameNodes(canvas: Locator, ...nodes: Locator[]) {
      if (!enabled) return
      await expect
        .poll(async () => {
          const area = await canvas.boundingBox()
          const boxes = await Promise.all(
            nodes.map((node) => node.boundingBox())
          )
          return (
            !!area &&
            boxes.every(
              (box) =>
                !!box &&
                box.x >= area.x &&
                box.y >= area.y &&
                box.x + box.width <= area.x + area.width &&
                box.y + box.height <= area.y + area.height
            )
          )
        })
        .toBe(true)
    },

    step,

    async connectPorts(
      page: Page,
      caption: string,
      source: Locator,
      target: Locator
    ) {
      if (!enabled) return connectHandles(page, source, target)

      await step(page, caption, { target: source, seconds: 1 })
      await connectHandles(page, source, target, (pointer) =>
        step(page, caption, { seconds: 0.125, drag: { pointer } })
      )
    },

    async dragNodeToCanvas(
      page: Page,
      caption: string,
      tile: Locator,
      position: Point = { x: 0.5, y: 0.5 }
    ) {
      if (!enabled) return simulateDragToCanvas(page, tile, position)

      const canvas = page.locator('.svelte-flow')
      const origin = await tile.boundingBox()
      const destination = await canvas.boundingBox()
      if (!origin || !destination)
        throw new Error(
          'The node tile and canvas must be visible to record a drag.'
        )

      const label = (await tile.innerText()).trim()
      const start = {
        x: origin.x + origin.width / 2,
        y: origin.y + origin.height / 2,
      }
      const end = {
        x: destination.x + destination.width * position.x,
        y: destination.y + destination.height * position.y,
      }
      await step(page, caption, { target: tile, seconds: 0.75 })
      await page.mouse.move(start.x, start.y)
      await page.mouse.down()
      try {
        const frames = 12
        for (let frame = 1; frame <= frames; frame++) {
          const progress = frame / frames
          const pointer = {
            x: start.x + (end.x - start.x) * progress,
            y: start.y + (end.y - start.y) * progress,
          }
          await page.mouse.move(pointer.x, pointer.y, { steps: 2 })
          await step(page, caption, {
            seconds: 0.125,
            drag: { pointer, label },
          })
        }
      } finally {
        await page.mouse.up()
      }
    },

    async finish() {
      if (!enabled) return
      if (!frames.length) throw new Error(`No frames recorded for ${id}`)
      await writeFile(
        join(directory, 'recording.json'),
        JSON.stringify({ id, frames })
      )
    },
  }
}
