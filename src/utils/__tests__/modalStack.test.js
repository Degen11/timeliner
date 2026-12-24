import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const tick = (ms = 60) => new Promise((r) => setTimeout(r, ms))
const idx = () => window.history.state?.idx

describe('modalStack and the back button', () => {
  let stack
  const realMatchMedia = window.matchMedia

  beforeEach(async () => {
    vi.resetModules()
    window.matchMedia = (query) => ({ matches: query.includes('coarse') })
    window.history.replaceState({ idx: 3, key: 'page' }, '', '/')
    stack = await import('../modalStack')
  })
  afterEach(() => {
    window.matchMedia = realMatchMedia
  })

  it('closes the top layer on back and leaves the one under it open', async () => {
    const closed = []
    const under = stack.pushModal(() => { closed.push('under'); stack.popModal(under.id) })
    await tick()
    const top = stack.pushModal(() => { closed.push('top'); stack.popModal(top.id) })
    await tick()
    expect(idx()).toBe(5)

    window.history.back()
    await tick()
    expect(closed).toEqual(['top'])
    expect(idx()).toBe(4)

    window.history.back()
    await tick()
    expect(closed).toEqual(['top', 'under'])
    expect(idx()).toBe(3)
  })

  it('takes its entry back when the layer closes by itself', async () => {
    const onBack = vi.fn()
    const layer = stack.pushModal(onBack)
    await tick()
    expect(idx()).toBe(4)
    stack.popModal(layer.id)
    await tick()
    expect(idx()).toBe(3)
    expect(onBack).not.toHaveBeenCalled()
  })

  it('keeps one entry when a layer hands over to the next', async () => {
    const first = stack.pushModal(vi.fn())
    await tick()
    stack.popModal(first.id)
    const second = stack.pushModal(vi.fn())
    await tick()
    expect(idx()).toBe(4)
    stack.popModal(second.id)
    await tick()
    expect(idx()).toBe(3)
  })

  it('leaves history alone with a mouse', async () => {
    window.matchMedia = () => ({ matches: false })
    const layer = stack.pushModal(vi.fn())
    await tick()
    expect(idx()).toBe(3)
    stack.popModal(layer.id)
  })
})
