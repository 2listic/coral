import { expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

/**
 * Selects all nodes on the canvas and deletes them, then waits for the canvas to be empty.
 *
 * @param page - The Playwright Page object for the Electron window under test.
 */
export async function clearCanvas(page: Page): Promise<void> {
  const pane = page.locator('.svelte-flow__pane')
  const box = await pane.boundingBox()
  if (box) {
    await page.mouse.move(box.x + 2, box.y + 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width - 2, box.y + box.height - 2, {
      steps: 5,
    })
    await page.mouse.up()
    await page.keyboard.press('Backspace')
    await expect(page.locator('.svelte-flow__node'))
      .toHaveCount(0, { timeout: 5_000 })
      .catch(() => {})
  }
}

/**
 * Waits for all toast notifications to disappear from the page.
 *
 * @param page - The Playwright Page object for the Electron window under test.
 */
export async function waitForToasts(page: Page): Promise<void> {
  await expect(page.locator('article[role="alert"]')).toHaveCount(0, {
    timeout: 15_000,
  })
}

/**
 * Simulates an HTML5 drag-and-drop from a sidebar node onto the SvelteFlow canvas.
 *
 * Event sequence: dragstart (source) → dragenter → dragover → drop (.svelte-flow) → dragend (source)
 *
 * @param page - The Playwright Page object for the Electron window under test.
 * @param source - The element to drag: a CSS selector (its first match, e.g. `'[data-testid="sidebar-node"]'`) or a locator.
 * @param position - Drop point as fractions of the canvas width and height; the centre by default.
 * @returns A promise that resolves once all drag events have been dispatched.
 * @throws If either the source element or `.svelte-flow` cannot be found in the DOM.
 */
export async function simulateDragToCanvas(
  page: Page,
  source: string | Locator,
  position: { x: number; y: number } = { x: 0.5, y: 0.5 }
): Promise<void> {
  const sourceLocator =
    typeof source === 'string' ? page.locator(source).first() : source
  // evaluate runs inside the Electron renderer — the only place where
  // real DragEvent / DataTransfer objects exist.
  await sourceLocator.evaluate((source, dropAt) => {
    const target = document.querySelector('.svelte-flow')
    if (!target) throw new Error('simulateDragToCanvas: .svelte-flow not found')

    const dt = new DataTransfer()
    const rect = target.getBoundingClientRect()
    const x = rect.left + rect.width * dropAt.x
    const y = rect.top + rect.height * dropAt.y

    source.dispatchEvent(
      new DragEvent('dragstart', { dataTransfer: dt, bubbles: true })
    )
    target.dispatchEvent(
      new DragEvent('dragenter', { dataTransfer: dt, bubbles: true })
    )
    target.dispatchEvent(
      new DragEvent('dragover', {
        dataTransfer: dt,
        bubbles: true,
        clientX: x,
        clientY: y,
      })
    )
    target.dispatchEvent(
      new DragEvent('drop', {
        dataTransfer: dt,
        bubbles: true,
        clientX: x,
        clientY: y,
      })
    )
    source.dispatchEvent(
      new DragEvent('dragend', { dataTransfer: dt, bubbles: true })
    )
  }, position)
}

/**
 * Simulates a pointer drag between two SvelteFlow handles to create an edge.
 *
 * @param page - The Playwright Page object for the Electron window under test.
 * @param source - Locator for the output (right) handle to drag from.
 * @param target - Locator for the input (left) handle to drag to.
 * @param onDragFrame - Optional callback after each pointer move, before releasing the connection.
 * @returns A promise that resolves once the mouse-up event has been dispatched.
 * @throws If either handle's bounding box cannot be determined.
 */
export async function connectHandles(
  page: Page,
  source: Locator,
  target: Locator,
  onDragFrame?: (pointer: { x: number; y: number }) => Promise<void>
): Promise<void> {
  const srcBox = await source.boundingBox()
  const tgtBox = await target.boundingBox()
  if (!srcBox || !tgtBox)
    throw new Error('connectHandles: could not read handle bounding box')

  // Offset 2px inward from each handle centre so the click lands on the node body.
  const sx = srcBox.x + srcBox.width / 2 - 2
  const sy = srcBox.y + srcBox.height / 2
  const tx = tgtBox.x + tgtBox.width / 2 + 2
  const ty = tgtBox.y + tgtBox.height / 2

  await page.mouse.move(sx, sy)
  await page.mouse.down()
  try {
    if (!onDragFrame) {
      await page.mouse.move(tx, ty, { steps: 20 })
      return
    }

    const frames = 12
    for (let frame = 1; frame <= frames; frame++) {
      const progress = frame / frames
      const x = sx + (tx - sx) * progress
      const y = sy + (ty - sy) * progress
      await page.mouse.move(x, y)
      await onDragFrame({ x, y })
    }
  } finally {
    await page.mouse.up()
  }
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
