import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'usage-band',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

const seed = (percentUsed: number) => ({
  limits: [{ kind: 'five_hour', percentUsed, resetsAt: '2026-11-27T12:00:00Z' }],
  usd: 1.23,
})

test('the terminal draws line bars and a pixel sprite of text cells', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-27T10:00:00Z') }))
  on('clock.every', () => ({ value: undefined }))
  on('ui.blit', () => ({ value: {} }))
  on('state.get', (_, e) => ({
    value: { value: e.key === 'snapshot' ? seed(92) : false, version: 1 },
  }))

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /5h/ }))?.text).toBe('5h ')
  expect((await ui.find({ type: 'Text', text: /━/ }))?.text).toBeDefined()
  expect(await ui.find({ type: 'Raster' })).toBeDefined()
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  await ui.unmount()
})

test('the desktop draws a pill bar and the mascot image', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-27T10:00:00Z') }))
  on('clock.every', () => ({ value: undefined }))
  on('ui.blit', () => ({ value: {} }))
  on('state.get', (_, e) => ({
    value: { value: e.key === 'snapshot' ? seed(40) : false, version: 1 },
  }))

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /⌨/ })).toBeUndefined()
  await ui.unmount()
})

test('the band tells working from idle on both surfaces', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-27T10:00:00Z') }))
  on('clock.every', () => ({ value: undefined }))
  on('ui.blit', () => ({ value: {} }))
  on('state.get', (_, e) => ({
    value: { value: e.key === 'snapshot' ? seed(40) : false, version: 1 },
  }))

  const cells: string[] = []
  const svgs: string[] = []
  for (const isWorking of [true, false]) {
    const t = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, isWorking } })
    cells.push(JSON.stringify(await t.find({ type: 'Raster' })))
    await t.unmount()
    const d = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, isWorking } })
    svgs.push(JSON.stringify((await d.findAll({ type: 'Svg' })).at(-1)))
    await d.unmount()
  }
  expect(cells[0]).not.toBe(cells[1])
  expect(svgs[0]).not.toBe(svgs[1])
})

test('the terminal sprite is repainted in place, many times a second, without a redraw', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-27T10:00:00Z') }))
  on('state.get', (_, e) => ({
    value: { value: e.key === 'snapshot' ? seed(92) : false, version: 1 },
  }))
  on('clock.every', () => ({ value: undefined }))
  const blits: { key: string; cells: string }[] = []
  on('ui.blit', (_, e) => {
    if ('cells' in e) blits.push({ key: e.key, cells: e.cells })
    return { value: {} }
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, isWorking: true } })
  const first = (await ui.find({ type: 'Raster' }))?.props
  await new Promise(resolve => setTimeout(resolve, 500))
  await ui.unmount()

  expect(blits.length).toBeGreaterThan(5)
  expect(blits.every(b => b.key === 'mascot')).toBe(true)
  // every frame is the mounted size, and the frames differ from one another
  expect(blits.every(b => b.cells.length === String(first?.cells).length)).toBe(true)
  expect(new Set(blits.map(b => b.cells)).size).toBeGreaterThan(5)
})
