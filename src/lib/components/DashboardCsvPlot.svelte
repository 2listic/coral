<script lang="ts">
  import type { PlotSeries } from '../dashboard/csvPlot'
  import { colorModeState } from '../stores/colorModeStore.svelte'
  import { frontendSettingsState } from '../stores/frontendSettings.svelte'
  import { displayNumber } from '../dashboard/player'
  import { devicePixelRatio } from 'svelte/reactivity/window'
  let {
    player,
    series,
    xColumn,
    label,
    revision,
  }: {
    player: boolean
    series: PlotSeries[]
    xColumn: string
    label: string
    revision: string
  } = $props()
  let canvas: HTMLCanvasElement
  let width = $state(0)
  let height = $state(0)
  const settings = $derived(
    player ? frontendSettingsState.dashboard : undefined
  )
  const colors = $derived.by(() => {
    if (!player) return ['#1484e6', '#e87932', '#299765', '#a765dc', '#d44875']
    const dark = colorModeState.value === 'dark'
    switch (settings?.['Plot color palette'].value) {
      case 'Colorblind friendly':
        return dark
          ? ['#56b4e9', '#e69f00', '#009e73', '#cc79a7', '#f0e442']
          : ['#0072b2', '#d55e00', '#00875f', '#a54c81', '#956200']
      case 'High contrast':
        return dark
          ? ['#fff', '#ffdb00', '#00f6ff', '#ff91f8', '#74ff81']
          : ['#000', '#ad003c', '#0036bf', '#006946', '#74009a']
      default:
        return dark
          ? ['#58a6ff', '#ffb574', '#8fd694', '#d3a7ff', '#ff8a80']
          : ['#176cc6', '#c64a16', '#247c50', '#884aa8', '#c02c57']
    }
  })

  $effect(() => {
    const ctx = canvas.getContext('2d')
    const curves = series
    if (!ctx || !width || !height) return
    const ratio = devicePixelRatio.current ?? 1
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    ctx.scale(ratio, ratio)
    const theme = getComputedStyle(canvas)
    const font = parseFloat(theme.fontSize)
    ctx.font = theme.fontSize + ' sans-serif'
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const curve of curves) {
      for (const { x, y } of curve.points) {
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
      }
    }
    if (!Number.isFinite(minX)) return
    if (maxX === minX) {
      minX -= 0.5
      maxX += 0.5
    }
    if (maxY === minY) {
      minY -= 0.5
      maxY += 0.5
    }

    const format = settings?.['Number format'].value ?? 'Automatic'
    const tick = (value: number) =>
      displayNumber(Number(value.toPrecision(4)), format)
    const labelWidth = (text: string) => ctx.measureText(text).width
    const left = Math.min(
      width * 0.36,
      10 +
        Math.max(
          ...[0, 1, 2, 3, 4].map((i) =>
            labelWidth(tick(minY + (i * (maxY - minY)) / 4))
          )
        )
    )
    const right = width - Math.min(width * 0.24, labelWidth(tick(maxX)) / 2 + 4)
    const top = font
    const bottom = height - 3 * font
    if (bottom <= top || right <= left) return
    ctx.strokeStyle = theme.getPropertyValue('--border-color')
    ctx.fillStyle = theme.color
    const steps = Math.max(
      1,
      Math.min(
        4,
        Math.floor(
          (right - left) /
            (Math.max(
              labelWidth(tick(minX)),
              labelWidth(tick(maxX)),
              4 * font
            ) +
              font)
        )
      )
    )
    ctx.textBaseline = 'middle'
    for (let i = 0; i <= 4; i++) {
      const y = bottom - (i * (bottom - top)) / 4
      ctx.beginPath()
      ctx.moveTo(left, y)
      ctx.lineTo(right, y)
      ctx.stroke()
      ctx.textAlign = 'right'
      ctx.fillText(tick(minY + (i * (maxY - minY)) / 4), left - 6, y, left - 6)
    }
    ctx.textAlign = 'center'
    for (let i = 0; i <= steps; i++) {
      const x = left + (i * (right - left)) / steps
      ctx.fillText(
        tick(minX + (i * (maxX - minX)) / steps),
        x,
        bottom + font,
        Math.min(2 * x, 2 * (width - x), (right - left) / steps)
      )
    }
    ctx.fillText(xColumn, (left + right) / 2, height - font * 0.6, right - left)
    curves.forEach((curve, index) => {
      ctx.strokeStyle = colors[index % colors.length]
      ctx.fillStyle = ctx.strokeStyle
      ctx.setLineDash(player && index % 2 ? [7, 4] : [])
      ctx.lineWidth = 2
      ctx.beginPath()
      curve.points.forEach(({ x, y }, point) => {
        const px = left + ((x - minX) / (maxX - minX)) * (right - left)
        const py = bottom - ((y - minY) / (maxY - minY)) * (bottom - top)
        if (!point) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
        if (curve.points.length === 1) ctx.fillRect(px - 2, py - 2, 4, 4)
      })
      ctx.stroke()
    })
  })
</script>

<figure class:player>
  <div
    bind:clientWidth={width}
    bind:clientHeight={height}
    role="img"
    aria-label={label}
    data-revision={revision}
  >
    <canvas bind:this={canvas} aria-hidden="true"></canvas>
  </div>
  <figcaption>
    {#each series as curve, index (curve.name)}
      <span
        ><i
          class:dashed={index % 2 === 1}
          style:color={colors[index % colors.length]}
        ></i>{curve.name}</span
      >
    {/each}
  </figcaption>
</figure>

<style>
  figure {
    margin: 0;
  }
  figure > div {
    position: relative;
    aspect-ratio: 640/250;
    min-height: 9em;
    width: 100%;
  }
  canvas {
    position: absolute;
    inset: 0;
    height: 100%;
    font-size: calc(var(--plot-font, 12px) * var(--font-scale, 1));
    display: block;
    width: 100%;
  }
  figcaption {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    font-size: 0.85em;
  }
  span {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  i {
    width: 1.4em;
    border-top: 3px solid;
  }
  figure:not(.player) > div {
    min-height: 0;
  }
  figure:not(.player) i {
    width: 0.65rem;
    height: 0.65rem;
    background: currentColor;
    border: 0;
    border-radius: 50%;
  }
  .player i.dashed {
    border-top-style: dashed;
  }
</style>
