import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { editions } from './manual-editions.mjs'
import { base as siteBase } from './site-base.mjs'

const site = fileURLToPath(new URL('../dist/', import.meta.url))
const base = siteBase.slice(1)
const origin = 'http://manual.invalid'
const website = 'https://2listic.github.io'
const browser = await chromium.launch({
  executablePath: process.env.CORAL_CHROMIUM,
})
try {
  const page = await browser.newPage()
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    const prefix = `/${base}/`
    if (url.origin !== origin || !url.pathname.startsWith(prefix))
      return route.abort()
    const relative = url.pathname.slice(prefix.length)
    const file = path.join(
      site,
      relative,
      relative.endsWith('/') ? 'index.html' : ''
    )
    const contentTypes = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.png': 'image/png',
      '.svg': 'image/svg+xml',
    }
    try {
      await route.fulfill({
        contentType: contentTypes[path.extname(file)],
        body: await readFile(file),
      })
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      await route.fulfill({ status: 404 })
    }
  })
  for (const edition of editions) {
    const response = await page.goto(
      `${origin}/${base}/manual/print/${edition.id}/`
    )
    if (!response?.ok())
      throw new Error('Build the manual website before printing.')
    await page.evaluate(
      async ({ base, website }) => {
        const figures = [...document.querySelectorAll('.manual-figure img')]
        if (
          figures.length !== document.querySelectorAll('.manual-figure').length
        )
          throw new Error(
            'Build the manual with the generated figures before printing.'
          )
        const logo = document.querySelector('img.manual-logo')
        if (!logo)
          throw new Error('The printable manual is missing the Coral logo.')
        const images = [...document.images]
        for (const img of images) img.loading = 'eager'
        await Promise.all(images.map((img) => img.decode()))
        await document.fonts.ready

        const chapters = [...document.querySelectorAll('article[id]')]
        for (const chapter of chapters) {
          for (const heading of chapter.querySelectorAll(
            'h2, h3:not(:first-child), h4'
          )) {
            const nested = document.createElement(
              `h${Number(heading.tagName[1]) + 2}`
            )
            // The chapter title is already an h3.
            if (
              heading.tagName === 'H3' &&
              heading === chapter.firstElementChild
            )
              continue
            nested.append(...heading.childNodes)
            if (heading.id) nested.id = `${chapter.id}/${heading.id}`
            heading.replaceWith(nested)
          }
        }
        for (const link of document.querySelectorAll('article a[href]')) {
          const owner = link.closest('article')
          const raw = link.getAttribute('href')
          if (raw.startsWith('#')) {
            link.setAttribute('href', `#${owner.id}/${raw.slice(1)}`)
            continue
          }
          const target = new URL(raw, `${location.origin}/${base}/${owner.id}/`)
          if (target.origin !== location.origin) continue
          const chapter = target.pathname
            .slice(base.length + 2)
            .replace(/\/$/, '')
          const id = target.hash
            ? `${chapter}/${target.hash.slice(1)}`
            : chapter
          if (document.getElementById(id)) link.setAttribute('href', `#${id}`)
          else
            link.href = website + target.pathname + target.search + target.hash
        }
      },
      { base, website }
    )
    await page.pdf({
      path: path.join(site, 'manual', `${edition.id}.pdf`),
      preferCSSPageSize: true,
      printBackground: true,
      tagged: true,
      outline: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate:
        '<div style="width:100%;margin:0 17mm;color:#415b65;font:9px system-ui;display:flex;justify-content:space-between"><span>Coral user documentation</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
    })
    console.log(`Rendered ${edition.title} → ${edition.id}.pdf`)
  }

  const downloads = await page.goto(`${origin}/${base}/manual/downloads/`)
  if (!downloads?.ok()) throw new Error('The manual download page is missing.')
  const actual = await page
    .locator('a[download]')
    .evaluateAll((anchors) =>
      anchors.map((anchor) => anchor.getAttribute('href')).sort()
    )
  const expected = editions.map(({ id }) => `/${base}/manual/${id}.pdf`).sort()
  if (actual.join('\n') !== expected.join('\n'))
    throw new Error(
      'The manual download page does not match the generated PDF editions.'
    )
} finally {
  await browser.close()
}
