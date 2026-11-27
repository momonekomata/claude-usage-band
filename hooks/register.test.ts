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
      const rows = sprite(m, f)
      expect(rows.length).toBe(SPR_H)
      for (const row of rows) expect(row.length).toBe(SPR_W)
    }
  }
})

test('sprite moves: arms tap and panicking sheds a different stream', async () => {
  expect(sprite('focused', 0).join('')).not.toBe(sprite('focused', 2).join(''))
  expect(sprite('panicking', 0).join('')).not.toBe(sprite('panicking', 1).join(''))
  expect(sprite('cheerful', 0).join('')).not.toBe(sprite('worried', 0).join(''))
})

test('base64 matches the known encoding', async () => {
  expect(base64(Uint8Array.of(77, 97, 110))).toBe('TWFu')
  expect(base64(Uint8Array.of(77, 97))).toBe('TWE=')
  expect(base64(Uint8Array.of(77))).toBe('TQ==')
})

test('sprite cells are three words per cell', async () => {
  const cells = spriteCells(sprite('cheerful', 0))
  const bytes = (SPR_W * (SPR_H / 2)) * 12
  expect(cells.length).toBe(Math.ceil(bytes / 3) * 4)
})

test('idle differs from working, in the sprite and on desktop', async () => {
  for (const m of ['cheerful', 'focused', 'worried', 'panicking'] as const) {
    expect(sprite(m, 0, true).join('')).not.toBe(sprite(m, 0, false).join(''))
    expect(mascot(m, true)).not.toBe(mascot(m, false))
  }
})

test('idle sprite breathes, blinks and waves over time', async () => {
  const seen = new Set<string>()
  for (let f = 0; f < 128; f += 4) seen.add(sprite('focused', f, false).join(''))
  expect(seen.size).toBeGreaterThan(5)
  for (let f = 0; f < 128; f++) for (const row of sprite('focused', f, false)) expect(row.length).toBe(SPR_W)
})

test('only working mascots shake, smoke and flicker', async () => {
  expect(mascot('panicking', true)).toContain('0.18s')
  expect(mascot('panicking', false)).not.toContain('0.18s')
  expect(mascot('panicking', true)).toContain('#e5534b')
  expect(mascot('panicking', false)).not.toContain('#e5534b')
})

test('the laptop slides out beside the mascot and back, one step at a time', async () => {
  const at = (lift: number): string[] => sprite('focused', 0, true, lift)
  const lidCols = (rows: string[]): number[] =>
    [...(rows[3] ?? '')].flatMap((c, i) => (c === 'G' ? [i] : []))
  expect(lidCols(at(0))).toEqual([]) // stowed: nothing to see
  const first = lidCols(at(1))
  expect(first.length).toBeGreaterThan(0)
  let prev = Math.min(...first)
  for (let p = 2; p <= LAPTOP_OUT; p++) {
    const left = Math.min(...lidCols(at(p)))
    expect(left).toBeLessThan(prev) // each step moves it further left
    prev = left
  }
  const out = at(LAPTOP_OUT)
  const body = (out[1] ?? '').indexOf('O')
  expect(Math.max(...lidCols(out))).toBeLessThan(body) // clear of the body
})

test('no pixel of a face lands on the laptop', async () => {
  for (const m of ['cheerful', 'focused', 'worried', 'panicking'] as const) {
    for (const isWorking of [true, false]) {
      for (let f = 0; f < 64; f++) {
        const rows = sprite(m, f, isWorking, isWorking ? LAPTOP_OUT : 0)
        const lid = [...(rows[3] ?? '')].flatMap((c, i) => (c === 'G' ? [i] : []))
        for (const r of rows) for (const i of lid) expect(r[i] === 'D').toBe(false)
      }
    }
  }
})

test('solid cells fill their background so no seam shows between rows', async () => {
  const ORANGE = 0xd97757
  const DEFAULT = 0x01000000
  const blank = '.'.repeat(SPR_W)
  const solid = 'O' + '.'.repeat(SPR_W - 1)
  const words = cellWords([solid, solid, blank, blank, blank, blank, blank, blank])
  expect(words.slice(0, 3)).toEqual([0x20, DEFAULT, ORANGE]) // a space on an orange background
  for (let i = 0; i < words.length; i += 3) expect(words[i]).not.toBe(0x2588) // never the full-block glyph
})
