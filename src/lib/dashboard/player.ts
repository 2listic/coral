import type { DashboardPanel } from './model'
import { dashboardColumns, validGridPosition } from './layout'

export function playerPosition(panel: DashboardPanel) {
  return panel.grid && validGridPosition(panel.grid) ? panel.grid : undefined
}

export function isFigure(kind: string) {
  return [
    'image',
    'video',
    'local_video',
    'local_csv_plot',
    'csv_plot',
  ].includes(kind)
}

// Use the narrowest authored span for each widget type. The threshold is
// independent of current results, so completing a run never reorders panels.
export function minimumGridWidth(
  panels: DashboardPanel[],
  style: string,
  scale: number
) {
  const figure =
    style === 'Compact' ? 350 : style === 'Presentation' ? 450 : 400
  let minimum = 0
  for (const panel of panels) {
    const span = playerPosition(panel)?.w ?? 6
    const width = panel.items.some((item) => isFigure(item.kind))
      ? figure
      : panel.items.some((item) =>
            [
              'inputs',
              'file_input',
              'slider',
              'stages',
              'ai_assistant',
            ].includes(item.kind)
          )
        ? 260
        : 124
    minimum = Math.max(minimum, (width * dashboardColumns) / span)
  }
  return Math.ceil(minimum * scale)
}

const formatter = (notation: 'standard' | 'engineering' | 'scientific') =>
  new Intl.NumberFormat('en-US', {
    notation,
    useGrouping: false,
    maximumSignificantDigits: 17,
  })

const numberFormats = {
  Decimal: formatter('standard'),
  Engineering: formatter('engineering'),
  Scientific: formatter('scientific'),
}

export function displayNumber(
  value: string | number | boolean,
  format: string
) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    (format !== 'Engineering' &&
      format !== 'Scientific' &&
      format !== 'Decimal')
  )
    return String(value)
  return numberFormats[format].format(value).toLowerCase()
}
