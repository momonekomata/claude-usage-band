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
  on('state.get', (_, e) => ({
    value: { value: e.key === 'snapshot' ? seed(92) : e.key === 'anim' ? { frame: 0, lift: 13 } : false, version: 1 },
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
  let lift = 0
  on('state.get', (_, e) => ({
    value: { value: e.key === 'snapshot' ? seed(40) : e.key === 'anim' ? { frame: 0, lift } : false, version: 1 },
  }))

  const cells: string[] = []
  const svgs: string[] = []
  for (const isWorking of [true, false]) {
    lift = isWorking ? 13 : 0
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
