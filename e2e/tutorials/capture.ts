import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const enabled = process.env.DEALIIX_TUTORIAL_DIR !== undefined

type Frame = { file: string; seconds: number }
type Shot = { target?: Locator; seconds?: number }

export function tutorial(id: string) {
  const frames: Frame[] = []
  const directory = join(test.info().outputDir, 'tutorial', id)

  return {
    enabled,

    async pinNodesPanel(page: Page) {
      if (!enabled) return
      const pin = page.getByTitle('Switch between fixed and collapsible menu')
      if ((await pin.getAttribute('aria-pressed')) === 'false')
        await pin.click()
      await expect(pin).toHaveAttribute('aria-pressed', 'true')
      await expect(page.getByTestId('sidebar-search')).toBeVisible()
      await expect
        .poll(
          async () => (await page.getByTestId('sidebar').boundingBox())?.width
        )
        .toBeCloseTo(await page.evaluate(() => innerWidth / 4), 0)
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

    async step(
      page: Page,
      caption: string,
      { target, seconds = 2 }: Shot = {}
    ) {
      if (!enabled) return
      const box = target ? await target.boundingBox() : null
      if (target && !box)
        throw new Error(`Tutorial target is hidden: ${caption}`)

      await mkdir(directory, { recursive: true })
      const overlay = await page.evaluateHandle(
        ({ caption, box }) => {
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
          document.body.append(element)
          element.showPopover()
          return element
        },
        { caption, box }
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
