<script lang="ts">
  import type { PlotSeries } from '../dashboard/csvPlot'
  let {
    series,
    xColumn,
    label,
    revision,
  }: {
    series: PlotSeries[]
    xColumn: string
    label: string
    revision: string
  } = $props()
  let canvas: HTMLCanvasElement
  const colors = ['#1484e6', '#e87932', '#299765', '#a765dc', '#d44875']

  $effect(() => {
    const ctx = canvas.getContext('2d')
    const curves = series
    if (!ctx) return
    const width = canvas.width
    const height = canvas.height
    const left = 64
    const top = 14
    const right = width - 18
    const bottom = height - 33
    const theme = getComputedStyle(canvas)
    ctx.clearRect(0, 0, width, height)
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

    const grid = theme.getPropertyValue('--border-color')
    ctx.lineWidth = 1
    ctx.strokeStyle = grid
    ctx.fillStyle = theme.color
    ctx.font = '12px sans-serif'
    const labelValue = (value: number) =>
      Number(value.toPrecision(4)).toString()
    for (let step = 0; step <= 4; step++) {
      const ratio = step / 4
      const x = left + ratio * (right - left)
      const y = bottom - ratio * (bottom - top)
      ctx.beginPath()
      ctx.moveTo(left, y)
      ctx.lineTo(right, y)
      ctx.moveTo(x, top)
      ctx.lineTo(x, bottom)
      ctx.stroke()
      ctx.textAlign = 'right'
      ctx.fillText(labelValue(minY + ratio * (maxY - minY)), left - 6, y + 4)
      ctx.textAlign = 'center'
      ctx.fillText(labelValue(minX + ratio * (maxX - minX)), x, bottom + 16)
    }
    ctx.fillText(xColumn, (left + right) / 2, height - 2)
    curves.forEach((curve, index) => {
      ctx.strokeStyle = colors[index % colors.length]
      ctx.fillStyle = ctx.strokeStyle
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

<figure>
  <div role="img" aria-label={label} data-revision={revision}>
    <canvas bind:this={canvas} width="640" height="250" aria-hidden="true"
    ></canvas>
  </div>
  <figcaption>
    {#each series as curve, index (curve.name)}
      <span
        ><i style:background={colors[index % colors.length]}
        ></i>{curve.name}</span
      >
    {/each}
  </figcaption>
</figure>

<style>
  figure {
    margin: 0;
  }
  canvas {
    display: block;
    width: 100%;
  }
  figcaption {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    font-size: 0.85rem;
  }
  span {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  i {
    width: 0.65rem;
    height: 0.65rem;
    border-radius: 50%;
  }
</style>
