import { test, expect } from 'claude-code/testing'
import {
  bar,
  base64,
  cellWords,
  countdown,
  describe,
  filled,
  mascot,
  MASCOT_ALT,
  mood,
  pill,
  sprite,
  spriteCells,
  SPR_H,
  SPR_W,
  TICK_MS,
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

const MOODS = ['cheerful', 'focused', 'worried', 'panicking'] as const
const DEFAULT = 0x01000000
const BLACK = 0x0f0b0a
// every state the sprite is drawn in: [isWorking, lift]
const STATES = [[false, 0], [true, 0.3], [true, 0.8], [true, 1], [false, 0.5]] as const
const times = (seconds: number): number[] =>
  Array.from({ length: Math.round((seconds * 1000) / TICK_MS) }, (_, i) => (i * TICK_MS) / 1000)
const isDark = (bg: number | null): boolean => bg !== null && bg >> 16 < 0x70 && (bg & 255) < 0x60

test('sprite fits its canvas in every mood, state and frame', async () => {
  for (const m of MOODS) {
    for (const [isWorking, lift] of STATES) {
      for (const t of times(5)) {
        const cells = sprite(m, t, isWorking, lift)
        expect(cells.length).toBe(SPR_H)
        expect(cells.every(row => row.length === SPR_W && row.every(c => c.ch.length === 1))).toBe(true)
      }
    }
  }
})

test('sprite moves fluidly: many distinct frames a second, and a face of its own for each mood', async () => {
  for (const m of MOODS) {
    for (const isWorking of [true, false]) {
      const frames = new Set(times(5).map(t => spriteCells(sprite(m, t, isWorking))))
      expect(frames.size).toBeGreaterThan(8)
    }
  }
  expect(new Set(MOODS.map(m => spriteCells(sprite(m, 1, true)))).size).toBe(4)
})

test('base64 matches the known encoding', async () => {
  expect(base64(Uint8Array.of(77, 97, 110))).toBe('TWFu')
  expect(base64(Uint8Array.of(77, 97))).toBe('TWE=')
  expect(base64(Uint8Array.of(77))).toBe('TQ==')
})

test('sprite cells are three words per cell', async () => {
  const cells = spriteCells(sprite('focused', 0))
  expect(cells.length).toBe(Math.ceil((SPR_W * SPR_H * 12) / 3) * 4)
})

test('an empty cell keeps the terminal colors; a body cell is a background-filled space', async () => {
  const cells = sprite('focused', 1, false)
  const words = cellWords(cells)
  expect(words.slice(0, 3)).toEqual([0x20, DEFAULT, DEFAULT])
  const i = (1 * SPR_W + 18) * 3 // the body's top row, away from the face
  expect(words[i]).toBe(0x20)
  expect(words[i + 2]).not.toBe(DEFAULT)
  expect(cells[1]![18]!.bg).not.toBeNull()
})

test('the laptop slides out beside the mascot, then opens, and goes back the same way', async () => {
  const left = (lift: number): string[] => filled(sprite('focused', 0.5, true, lift)).map(row => row.slice(0, 10))
  const count = (rows: string[]): number => rows.join('').split('#').length - 1
  expect(count(left(0))).toBe(0)
  let last = 0
  for (let lift = 0.05; lift <= 1.001; lift += 0.05) {
    const n = count(left(lift))
    expect(n).toBeGreaterThanOrEqual(last)
    last = n
  }
  // shut while it slides: only the base shows
  expect(left(0.5).slice(0, SPR_H - 1).join('')).not.toContain('#')
  expect(left(0.5)[SPR_H - 1]).toContain('#')
  // open: a lid three rows tall and nine cells wide, on a wider base
  const open = left(1)
  expect(open.slice(3, 6)).toEqual(['#########.', '#########.', '#########.'])
  expect(open[SPR_H - 1]).toBe('##########')
  expect(open.slice(0, 3).join('')).not.toContain('#')
})

test('the screen shows lines of code only once the laptop is open, and they scroll', async () => {
  const code = (t: number, lift: number): string =>
    sprite('focused', t, true, lift).map(row => row.slice(1, 8).map(c => c.ch).join('')).join('\n')
  expect(code(1, 1)).toMatch(/[▔━▁]/)
  expect(code(1, 0.8)).not.toMatch(/━/)
  expect(new Set(times(3).map(t => code(t, 1))).size).toBeGreaterThan(10)
})

test('no dark cell lands on the edge of the body, and none on the laptop frame', async () => {
  for (const m of MOODS) {
    for (const [isWorking, lift] of STATES) {
      for (const t of times(5)) {
        const cells = sprite(m, t, isWorking, lift)
        // the body's rows, read from a column that holds no leg
        const body = cells.flatMap((row, y) => (row[18]!.bg === null ? [] : [y]))
        const dark = cells.flatMap((row, y) => (row.some((c, x) => x >= 10 && isDark(c.bg)) ? [y] : []))
        if (dark.length === 0) continue
        expect(Math.min(...dark)).toBeGreaterThan(Math.min(...body))
        expect(Math.max(...dark)).toBeLessThan(Math.max(...body))
      }
    }
  }
})

test('no half block touches another across a row edge, where a seam would show', async () => {
  for (const m of MOODS) {
    for (const [isWorking, lift] of STATES) {
      for (const t of times(5)) {
        const cells = sprite(m, t, isWorking, lift)
        cells.forEach((row, y) =>
          row.forEach((c, x) => {
            // a lower half must not meet an upper half or the same color below it,
            // and an upper half must not meet a lower half or the same color above it
            const other = c.ch === '▄' ? cells[y + 1]?.[x] : c.ch === '▀' ? cells[y - 1]?.[x] : undefined
            if (!other) return
            expect(other.bg).not.toBe(c.fg)
            expect(other.ch).not.toBe(c.ch === '▄' ? '▀' : '▄')
          }),
        )
      }
    }
  }
})

test('open eyes are solid black with a white highlight, and > < is wider than it is tall', async () => {
  const glyphs = (m: (typeof MOODS)[number], t: number): { ch: string; fg: number | null; x: number; y: number }[] =>
    sprite(m, t, false).flatMap((row, y) => row.map((c, x) => ({ ch: c.ch, fg: c.fg, x, y }))).filter(c => c.ch !== ' ')
  for (const m of ['cheerful', 'focused'] as const) {
    const cells = sprite(m, 1, false)
    const lit = cells.flat().filter(c => c.ch === '▗' && c.fg === 0xffffff)
    expect(lit.length).toBe(2)
    expect(lit.every(c => c.bg === BLACK)).toBe(true)
    // two eyes of three cells by two rows
    expect(cells.flat().filter(c => c.bg === BLACK).length).toBe(12)
  }
  const dark = glyphs('worried', 1).filter(c => (c.ch === '▀' || c.ch === '▄') && c.fg === BLACK)
  const left = dark.filter(c => c.x < 21)
  const wide = Math.max(...left.map(c => c.x)) - Math.min(...left.map(c => c.x)) + 1
  const halves = new Set(left.map(c => c.y * 2 + (c.ch === '▄' ? 1 : 0)))
  expect(dark.length).toBe(left.length * 2)
  expect(wide).toBe(4)
  // a column is half as wide as a row is tall, so a half row is one column tall
  expect(Math.max(...halves) - Math.min(...halves) + 1).toBeLessThan(wide)
})

test('no eye has a grey rim: every dark cell on the body is the one black', async () => {
  for (const m of MOODS) {
    for (const [isWorking, lift] of STATES) {
      for (const t of times(9)) {
        const murky = sprite(m, t, isWorking, lift)
          .flatMap(row => row.slice(13)) // the body; the laptop stays left of it
          .filter(c => c.bg !== null && c.bg >> 16 < 0x90 && c.bg !== BLACK)
        expect(murky.length).toBe(0)
      }
    }
  }
})

test('the body is wider than it is tall, with thick arms three cells long', async () => {
  for (const m of MOODS) {
    // 3.3 seconds in, no mood is leaning, hopping or shaking
    const cells = sprite(m, 3.3, false)
    const body = filled(cells).filter(row => row.slice(13, 29) === '#'.repeat(16))
    expect(body.length).toBe(5)
    // a column is half as wide as a row is tall
    expect(16).toBeGreaterThan(body.length * 2)
    // each arm is whole painted cells, three long (two while it shivers), on one row
    for (const [from, to] of [[10, 13], [29, 32]] as const) {
      const arm = cells.map(row => row.slice(from, to).filter(c => c.bg !== null).length)
      expect(arm.filter(n => n > 0).length).toBe(1)
      expect(Math.max(...arm)).toBeGreaterThanOrEqual(2)
    }
    // no half block is left on an arm: the only ones are the black line eyes
    expect(cells.flat().some(c => (c.ch === '▀' || c.ch === '▄') && c.fg !== BLACK)).toBe(false)
  }
})

test('the smiling and crying eyes sit farther apart than the worried ones', async () => {
  // the columns between the two line eyes, read from their half blocks
  const gap = (cells: ReturnType<typeof sprite>): number => {
    const xs = cells.flatMap(row => row.flatMap((c, x) => ((c.ch === '▀' || c.ch === '▄') && c.fg === BLACK ? [x] : [])))
    const leftEnd = Math.max(...xs.filter(x => x < 21))
    const rightStart = Math.min(...xs.filter(x => x >= 21))
    return rightStart - leftEnd - 1
  }
  const worried = gap(sprite('worried', 1, false))
  expect(gap(sprite('panicking', 1, false))).toBeGreaterThan(worried)
  expect(gap(sprite('cheerful', 2, false))).toBeGreaterThan(worried) // 2s in: beaming
})

test('the crying eyes sit half a row lower than the smiling ones', async () => {
  // the highest half row a line eye reaches: a row counts two, a lower half one more
  const top = (cells: ReturnType<typeof sprite>): number =>
    Math.min(
      ...cells.flatMap((row, y) =>
        row.flatMap(c => ((c.ch === '▀' || c.ch === '▄') && c.fg === BLACK ? [y * 2 + (c.ch === '▄' ? 1 : 0)] : [])),
      ),
    )
  expect(top(sprite('panicking', 1, false)) - top(sprite('cheerful', 2, false))).toBe(1)
})

test('the desktop eyes are round with highlights, and its > < is wider than tall', async () => {
  for (const m of ['cheerful', 'focused'] as const) {
    expect(mascot(m)).toContain('<ellipse cx="26" cy="36" rx="4.4" ry="5.6"')
    expect(mascot(m)).toContain('fill="#FFFFFF"')
  }
  expect(mascot('worried')).toContain('M21 33 L30 36.5 L21 40')
})

test('idle sprite blinks, glances, waves and hops over time', async () => {
  expect(new Set(times(9).map(t => spriteCells(sprite('focused', t, false)))).size).toBeGreaterThan(12)
  // a cheerful hop lifts the body into the top row
  const tops = times(5).map(t => filled(sprite('cheerful', t, false))[0]!.includes('#'))
  expect(tops).toContain(true)
  expect(tops).toContain(false)
})

test('idle differs from working, in the sprite and on desktop', async () => {
  for (const m of MOODS) {
    expect(spriteCells(sprite(m, 0, true))).not.toBe(spriteCells(sprite(m, 0, false)))
    expect(mascot(m, true)).not.toBe(mascot(m, false))
  }
})

test('only working mascots shake, smoke and flicker', async () => {
  expect(mascot('panicking', true)).toContain('0.18s')
  expect(mascot('panicking', false)).not.toContain('0.18s')
  expect(mascot('panicking', true)).toContain('#e5534b')
  expect(mascot('panicking', false)).not.toContain('#e5534b')
})
