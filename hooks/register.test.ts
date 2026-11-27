import { test, expect } from 'claude-code/testing'
import {
  bar,
  countdown,
  describe,
  mascot,
  MASCOT_ALT,
  mood,
  pill,
  LAPTOP_OUT,
  sprite,
  spriteCells,
  cellWords,
  bgRows,
  base64,
  SPR_W,
  SPR_H,
  toggleText,
  tone,
} from './register'

test('toggleText says how to bring the band back', async () => {
  expect(toggleText(true)).toContain('/usage-band')
  expect(toggleText(false)).toBe('Usage band shown.')
})

test('countdown formats spans', async () => {
  const now = Date.parse('2026-10-10T00:00:00Z')
  expect(countdown('2026-10-10T02:14:00Z', now)).toBe('resets in 2h 14m')
  expect(countdown('2026-10-12T05:00:00Z', now)).toBe('resets in 2d 5h')
  expect(countdown(undefined, now)).toBe('reset unknown')
})

test('describe shows used, left and reset', async () => {
  const now = Date.parse('2026-10-10T00:00:00Z')
  const s = describe({ kind: 'five_hour', percentUsed: 23.5, resetsAt: '2026-10-10T01:00:00Z' }, now)
  expect(s).toBe('5h: 23.5% used, 76.5% left, resets in 1h 0m')
})

test('terminal bar fills in proportion and clamps', async () => {
  expect(bar(0)).toBe('─'.repeat(20))
  expect(bar(50)).toBe('━'.repeat(10) + '─'.repeat(10))
  expect(bar(130)).toBe('━'.repeat(20))
})

test('tone shifts from green to red', async () => {
  expect(tone(10)).toBe('success')
  expect(tone(60)).toBe('warning')
  expect(tone(90)).toBe('error')
})

test('pill is rounded and colored by tone', async () => {
  const low = pill(20)
  expect(low).toContain('rx="5"')
  expect(low).toContain('#2ea043')
  expect(pill(70)).toContain('#d29922')
  expect(pill(95)).toContain('#e5534b')
  expect(pill(0)).toContain('width="10"')
})

test('mood gets more rattled as usage climbs', async () => {
  expect(mood(10)).toBe('cheerful')
  expect(mood(45)).toBe('focused')
  expect(mood(70)).toBe('worried')
  expect(mood(99)).toBe('panicking')
})

test('mascot draws each mood as one svg', async () => {
  for (const m of ['cheerful', 'focused', 'worried', 'panicking'] as const) {
    const s = mascot(m)
    expect(s.startsWith('<svg')).toBe(true)
    expect(s.endsWith('</svg>')).toBe(true)
    expect(s.length).toBeLessThan(131072)
    expect(MASCOT_ALT[m].length).toBeGreaterThan(0)
  }
  expect(mascot('panicking')).toContain('#79C0FF')
  expect(mascot('cheerful')).not.toContain('#79C0FF')
})

test('worried is teary squints, panicking is crying streams', async () => {
  const w = mascot('worried')
  const p = mascot('panicking')
  expect(p).toContain('stroke-dashoffset')
  expect(w).not.toContain('stroke-dashoffset')
  expect(w).toContain('#BEE9FF')
  expect(p).toContain('#BEE9FF')
})

test('sprite fits its canvas in every mood and frame', async () => {
  for (const m of ['cheerful', 'focused', 'worried', 'panicking'] as const) {
    for (let f = 0; f < 12; f++) {
      const cells = sprite(m, f)
      expect(cells.length).toBe(SPR_H)
      for (const row of cells) expect(row.length).toBe(SPR_W)
    }
  }
})

test('sprite moves: hands tap, and each mood has its own face', async () => {
  const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
  expect(same(sprite('focused', 0), sprite('focused', 2))).toBe(false)
  expect(same(sprite('panicking', 0), sprite('panicking', 1))).toBe(false)
  expect(same(sprite('cheerful', 0), sprite('worried', 0))).toBe(false)
})

test('base64 matches the known encoding', async () => {
  expect(base64(Uint8Array.of(77, 97, 110))).toBe('TWFu')
  expect(base64(Uint8Array.of(77, 97))).toBe('TWE=')
  expect(base64(Uint8Array.of(77))).toBe('TQ==')
})

test('sprite cells are three words per cell', async () => {
  const cells = spriteCells(sprite('cheerful', 0))
  const bytes = SPR_W * SPR_H * 12
  expect(cells.length).toBe(Math.ceil(bytes / 3) * 4)
})

test('a body cell is a background-filled space; a face is a glyph on the body', async () => {
  const ORANGE = 0xd97757
  const DARK = 0x2b211c
  const DEFAULT = 0x01000000
  const words = cellWords([
    [
      { bg: 'O', ch: ' ', fg: '.' },
      { bg: 'O', ch: '^', fg: 'D' },
      { bg: '.', ch: ' ', fg: '.' },
    ],
  ])
  expect(words.slice(0, 3)).toEqual([0x20, DEFAULT, ORANGE])
  expect(words.slice(3, 6)).toEqual([0x5e, DARK, ORANGE])
  expect(words.slice(6, 9)).toEqual([0x20, DEFAULT, DEFAULT])
})

test('the laptop slides out beside the mascot and back, one step at a time', async () => {
  const lidCols = (lift: number): number[] =>
    [...bgRows(sprite('focused', 0, true, lift))[2]!].flatMap((c, i) => (c === 'G' ? [i] : []))
  expect(lidCols(0)).toEqual([]) // stowed: nothing to see
  expect(lidCols(1)).toEqual([]) // still wholly behind the body
  expect(lidCols(2).length).toBeGreaterThan(0) // the edge peeks out
  let prev = Math.min(...lidCols(2))
  for (let p = 3; p <= LAPTOP_OUT; p++) {
    const left = Math.min(...lidCols(p))
    expect(left).toBeLessThan(prev) // each step moves it further left
    prev = left
  }
  const out = bgRows(sprite('focused', 0, true, LAPTOP_OUT))
  const body = out[2]!.indexOf('O')
  expect(Math.max(...lidCols(LAPTOP_OUT))).toBeLessThan(body) // clear of the body
})

test('no eye ever lands on the laptop', async () => {
  const cols = (cells: ReturnType<typeof sprite>, letter: string): number[] =>
    cells.flatMap(row => row.flatMap((c, i) => (c.bg === letter ? [i] : [])))
  for (const m of ['cheerful', 'focused', 'worried', 'panicking'] as const) {
    for (const isWorking of [true, false]) {
      for (let f = 0; f < 64; f++) {
        const cells = sprite(m, f, isWorking, isWorking ? LAPTOP_OUT : 0)
        const eyes = cols(cells, 'D')
        const lid = [...cols(cells, 'G'), ...cols(cells, 'g')]
        expect(eyes.length).toBeGreaterThan(0)
        if (lid.length > 0) expect(Math.max(...lid)).toBeLessThan(Math.min(...eyes))
      }
    }
  }
})

test('the laptop is wider than it is tall', async () => {
  const cells = sprite('focused', 0, true, LAPTOP_OUT)
  const lid = cells.map(row => row.filter(c => c.bg === 'G').length)
  const rows = lid.filter(n => n > 0).length
  expect(Math.max(...lid)).toBeGreaterThanOrEqual(rows * 3) // a cell is half as wide as tall
})

test('no face glyph lands on the laptop', async () => {
  for (const m of ['cheerful', 'focused', 'worried', 'panicking'] as const) {
    for (const isWorking of [true, false]) {
      for (let f = 0; f < 64; f++) {
        const cells = sprite(m, f, isWorking, isWorking ? LAPTOP_OUT : 0)
        for (const row of cells) {
          for (const c of row) {
            const isFace = c.ch !== ' ' && c.ch !== '*' && c.ch !== '♪'
            if (isFace) expect(c.bg === 'G' || c.bg === 'g').toBe(false)
          }
        }
      }
    }
  }
})

test('idle sprite blinks, glances and waves over time', async () => {
  const seen = new Set<string>()
  for (let f = 0; f < 128; f += 4) seen.add(JSON.stringify(sprite('focused', f, false)))
  expect(seen.size).toBeGreaterThan(5)
})

test('idle differs from working, in the sprite and on desktop', async () => {
  for (const m of ['cheerful', 'focused', 'worried', 'panicking'] as const) {
    expect(JSON.stringify(sprite(m, 0, true))).not.toBe(JSON.stringify(sprite(m, 0, false)))
    expect(mascot(m, true)).not.toBe(mascot(m, false))
  }
})

test('only working mascots shake, smoke and flicker', async () => {
  expect(mascot('panicking', true)).toContain('0.18s')
  expect(mascot('panicking', false)).not.toContain('0.18s')
  expect(mascot('panicking', true)).toContain('#e5534b')
  expect(mascot('panicking', false)).not.toContain('#e5534b')
})

test('no eye cell touches the body edge, so none can look clipped', async () => {
  // find the body's rows and columns from a rest frame, then check every mood's eyes
  for (const m of ['cheerful', 'focused', 'worried', 'panicking'] as const) {
    for (const isWorking of [true, false]) {
      for (let f = 0; f < 64; f++) {
        const cells = sprite(m, f, isWorking, isWorking ? LAPTOP_OUT : 0)
        const rows = cells.flatMap((row, y) => (row.some(c => c.bg === 'D') ? [y] : []))
        // the body spans rows 0 to 4: eyes keep out of the top row and the bottom row
        expect(Math.min(...rows)).toBeGreaterThan(0)
        expect(Math.max(...rows)).toBeLessThan(4)
      }
    }
  }
})
