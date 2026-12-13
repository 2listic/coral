import { afterEach, describe, expect, it } from 'vitest'
import { addNode, getNodes, setNodes } from '../stores/nodes.svelte'
import { nearestFreePosition } from './nodePlacement'

describe('nearest free node position', () => {
  it('keeps an unobstructed requested position', () => {
    const position = { x: 120, y: 30 }
    expect(
      nearestFreePosition({ position }, [{ position: { x: -250, y: 30 } }])
    ).toBe(position)
  })

  it('finds the nearest diagonal corner when both direct moves overlap', () => {
    expect(
      nearestFreePosition({ position: { x: 0, y: 0 }, width: 20, height: 20 }, [
        { position: { x: 0, y: -20 }, width: 20, height: 12 },
        { position: { x: -20, y: 0 }, width: 12, height: 20 },
      ])
    ).toEqual({ x: 16, y: 16 })
  })
})

describe('canvas node placement', () => {
  afterEach(() => setNodes([]))

  it('uses the first measurement without moving neighbors or later resizing', () => {
    const existing = {
      id: 'existing',
      position: { x: 0, y: 0 },
      data: {},
      width: 200,
      height: 120,
    }
    setNodes([existing])
    addNode({
      id: 'new',
      position: { x: 350, y: 20 },
      origin: [0.5, 0],
      data: {},
    })
    expect(getNodes()[1].position).toEqual({ x: 350, y: 20 })

    setNodes([
      existing,
      { ...getNodes()[1], measured: { width: 400, height: 180 } },
    ])
    expect(getNodes()[0]).toBe(existing)
    expect(getNodes()[1].position).toEqual({ x: 424, y: 20 })

    setNodes([
      existing,
      { ...getNodes()[1], measured: { width: 600, height: 180 } },
    ])
    expect(getNodes()[1].position).toEqual({ x: 424, y: 20 })
  })
})
