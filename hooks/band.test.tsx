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

test('the terminal draws line bars and a text face', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-27T10:00:00Z') }))
  on('state.get', (_, e) => ({
    value: { value: e.key === 'snapshot' ? seed(92) : false, version: 1 },
  }))

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /5h/ }))?.text).toBe('5h ')
  expect((await ui.find({ type: 'Text', text: /━/ }))?.text).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /⌨/ }))?.text).toBe('(T_T)⌨')
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  await ui.unmount()
})

test('the desktop draws a pill bar and the mascot image', async ($, on) => {
  on('clock.now', () => ({ value: Date.parse('2026-11-27T10:00:00Z') }))
  on('state.get', (_, e) => ({
    value: { value: e.key === 'snapshot' ? seed(40) : false, version: 1 },
  }))

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /⌨/ })).toBeUndefined()
  await ui.unmount()
})
