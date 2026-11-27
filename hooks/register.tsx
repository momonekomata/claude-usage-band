import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Limit, Snapshot } from '../types'

const snapshot = atom({ plugin: 'usage-band', key: 'snapshot' } as const, null)
const isHidden = atom({ plugin: 'usage-band', key: 'isHidden' } as const, false)
const anim = atom({ plugin: 'usage-band', key: 'anim' } as const, { frame: 0, lift: 0 })

const NAMES: Record<string, string> = {
  five_hour: '5h',
  seven_day: '7d',
  spend_limit: 'spend',
}

export const countdown = (resetsAt: string | undefined, now: number): string => {
  if (!resetsAt) return 'reset unknown'
  const ms = Date.parse(resetsAt) - now
  if (Number.isNaN(ms)) return 'reset unknown'
  if (ms <= 0) return 'resetting now'
  const mins = Math.round(ms / 60000)
  const d = Math.floor(mins / 1440)
  const h = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  const span = d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`
  return `resets in ${span}`
}

export const describe = (l: Limit, now: number): string => {
  const left = Math.max(0, Math.round((100 - l.percentUsed) * 10) / 10)
  const name = NAMES[l.kind] ?? l.kind
  return `${name}: ${l.percentUsed}% used, ${left}% left, ${countdown(l.resetsAt, now)}`
}

export const toSnapshot = (
  rateLimits: { kind: string; percentUsed: number; resetsAt?: string }[],
  cost: { usd: number } | undefined,
): Snapshot => ({
  limits: rateLimits.map(r => ({
    kind: r.kind,
    percentUsed: r.percentUsed,
    ...(r.resetsAt ? { resetsAt: r.resetsAt } : {}),
  })),
  usd: cost ? cost.usd : null,
})

const clamp = (percentUsed: number): number => Math.max(0, Math.min(100, percentUsed))

export const tone = (percentUsed: number): 'success' | 'warning' | 'error' =>
  percentUsed >= 85 ? 'error' : percentUsed >= 60 ? 'warning' : 'success'

// Terminal bar: a thin line, filled part in the tone's color, the rest dim.
export const BAR = 20

export const barParts = (percentUsed: number): { filled: string; empty: string } => {
  const n = Math.round((clamp(percentUsed) / 100) * BAR)
  return { filled: '━'.repeat(n), empty: '─'.repeat(BAR - n) }
}

export const bar = (percentUsed: number): string => {
  const { filled, empty } = barParts(percentUsed)
  return filled + empty
}

// Graphical bar: a rounded pill with a gradient fill and a soft highlight.
// Neutral track and highlight read on both light and dark themes.
export const PILL_W = 180
export const PILL_H = 10

const HEX = {
  success: { base: '#2ea043', light: '#56d364' },
  warning: { base: '#d29922', light: '#f2cc60' },
  error: { base: '#e5534b', light: '#ff8b84' },
} as const

export const pill = (percentUsed: number): string => {
  const c = HEX[tone(percentUsed)]
  const r = PILL_H / 2
  const w = Math.round((clamp(percentUsed) / 100) * PILL_W * 10) / 10
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PILL_W}" height="${PILL_H}" viewBox="0 0 ${PILL_W} ${PILL_H}">` +
    `<defs>` +
    `<linearGradient id="g" x1="0" x2="1" y1="0" y2="0">` +
    `<stop offset="0" stop-color="${c.light}"/><stop offset="1" stop-color="${c.base}"/>` +
    `</linearGradient>` +
    `<clipPath id="c"><rect width="${PILL_W}" height="${PILL_H}" rx="${r}"/></clipPath>` +
    `</defs>` +
    `<rect width="${PILL_W}" height="${PILL_H}" rx="${r}" fill="#8b949e" fill-opacity="0.22"/>` +
    `<g clip-path="url(#c)">` +
    `<rect x="${-PILL_H}" width="${w + PILL_H}" height="${PILL_H}" rx="${r}" fill="url(#g)"/>` +
    `<rect x="${r / 2}" y="1.5" width="${Math.max(0, w - r)}" height="2.5" rx="1.25" fill="#ffffff" fill-opacity="0.28"/>` +
    `</g>` +
    `</svg>`
  )
}

// The mascot: the little orange pixel Claude at a laptop, seen three-quarter, more rattled as usage climbs.
export type Mood = 'cheerful' | 'focused' | 'worried' | 'panicking'

export const mood = (percentUsed: number): Mood =>
  percentUsed >= 85 ? 'panicking' : percentUsed >= 60 ? 'worried' : percentUsed >= 30 ? 'focused' : 'cheerful'

export const MASCOT_W = 84
export const MASCOT_H = 66

const ORANGE = '#D97757'
const EYE = '#2B211C'
const SWEAT = '#79C0FF'
const SMOKE = '#9AA0A6'

// Three-quarter view: an oblique projection. A point at depth z (away from us)
// lands up and to the right, so the front, top and right faces of a shape show.
const KX = 0.8
const KY = 0.45
const r1 = (n: number): number => Math.round(n * 10) / 10

type Shades = { front: string; side: string; top: string }
type Pt = [number, number]

const FUR: Shades = { front: ORANGE, side: '#B85F42', top: '#E8906F' }
const LID: Shades = { front: '#8B9099', side: '#6E737B', top: '#B3B8C0' }
const KEYS: Shades = { front: '#6E737B', side: '#565A61', top: '#B3B8C0' }
const BLUSH = '#F48FB1'
const TEAR = '#BEE9FF'

const poly = (pts: Pt[], fill: string): string =>
  `<polygon points="${pts.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ')}" fill="${fill}" shape-rendering="geometricPrecision"/>`

// A flat outline (clockwise from the top-left) pushed `d` deep, its front at depth z0.
const prism = (outline: Pt[], z0: number, d: number, c: Shades): string => {
  const front = outline.map(([x, y]): Pt => [x + z0 * KX, y - z0 * KY])
  const back = front.map(([x, y]): Pt => [x + d * KX, y - d * KY])
  let out = poly(back, c.side)
  for (let i = 0; i < front.length; i++) {
    const [ax, ay] = front[i]!
    const [bx, by] = front[(i + 1) % front.length]!
    // clockwise on screen: an edge running rightward has its outward normal up
    const isTop = bx > ax
    out += poly([[ax, ay], [bx, by], [bx + d * KX, by - d * KY], [ax + d * KX, ay - d * KY]], isTop ? c.top : c.side)
  }
  return out + poly(front, c.front)
}

const rect = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]

// The same with its corners cut, so it reads soft.
const soft = (x: number, y: number, w: number, h: number, c: number): Pt[] => [
  [x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c],
  [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c],
]

const box = (x: number, y: number, w: number, h: number, z0: number, d: number, c: Shades): string =>
  prism(rect(x, y, w, h), z0, d, c)

const TYPING: Record<Mood, string> = {
  cheerful: '0.9s',
  focused: '0.55s',
  worried: '0.35s',
  panicking: '0.16s',
}

export const MASCOT_ALT: Record<Mood, string> = {
  cheerful: 'Claude, the cute orange pixel mascot, typing happily on a laptop',
  focused: 'Claude, the cute orange pixel mascot, typing on a laptop, focused',
  worried: 'Claude, the cute orange pixel mascot, teary-eyed and worried at a laptop',
  panicking: 'Claude, the cute orange pixel mascot, crying streams of tears over a smoking laptop',
}

// A short arm block on one side of the body, tapping the keys.
const arm = (x: number, anim: string): string => `<g>${prism(soft(x, 26, 7, 8, 1.5), 0, 6, FUR)}${anim}</g>`

const tap = (begin: string, dur: string): string =>
  `<animateTransform attributeName="transform" type="translate" values="0 0;0 3;0 0" dur="${dur}" begin="${begin}" repeatCount="indefinite"/>`

// Idle: the right arm lifts in a little wave now and then, the left rests.
const WAVE =
  `<animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 -6;0 -3;0 -6;0 -3;0 0;0 0" keyTimes="0;0.55;0.62;0.7;0.78;0.86;0.93;1" dur="7s" repeatCount="indefinite"/>`

const drop = (x: number, begin: string, dur: string): string =>
  `<path d="M${x} 4 q3 5 0 7 q-3 -2 0 -7z" fill="${SWEAT}">` +
  `<animateTransform attributeName="transform" type="translate" values="0 0;0 8" dur="${dur}" begin="${begin}" repeatCount="indefinite"/>` +
  `<animate attributeName="opacity" values="1;0" dur="${dur}" begin="${begin}" repeatCount="indefinite"/>` +
  `</path>`

const puff = (begin: string): string =>
  `<circle cx="40" cy="10" r="2" fill="${SMOKE}" opacity="0">` +
  `<animate attributeName="cy" values="10;0" dur="1.6s" begin="${begin}" repeatCount="indefinite"/>` +
  `<animate attributeName="r" values="2;5" dur="1.6s" begin="${begin}" repeatCount="indefinite"/>` +
  `<animate attributeName="opacity" values="0.7;0" dur="1.6s" begin="${begin}" repeatCount="indefinite"/>` +
  `</circle>`

// Anime-style: eyes set low on the face and wide apart.
const EYE_L = 26
const EYE_R = 54

const blush = (): string =>
  `<ellipse cx="${EYE_L - 6}" cy="42" rx="3" ry="1.6" fill="${BLUSH}" fill-opacity="0.6"/>` +
  `<ellipse cx="${EYE_R + 6}" cy="42" rx="3" ry="1.6" fill="${BLUSH}" fill-opacity="0.6"/>`

const tear = (x: number): string => `<path d="M${x} 41 q2 3 0 4.5 q-2 -1.5 0 -4.5z" fill="${TEAR}"/>`

// Anime crying: a stream of tears running down the face, then dripping off.
const stream = (x: number): string =>
  `<path d="M${x - 3} 38 C${x - 4} 44 ${x - 2} 50 ${x - 3} 54 L${x + 3} 54 C${x + 4} 50 ${x + 2} 44 ${x + 3} 38 Z" fill="${TEAR}" fill-opacity="0.92"/>` +
  `<path d="M${x} 39 C${x - 1} 45 ${x + 1} 51 ${x} 54" fill="none" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="1.2" stroke-dasharray="3 4">` +
  `<animate attributeName="stroke-dashoffset" values="0;-14" dur="0.5s" repeatCount="indefinite"/>` +
  `</path>`

const drip = (x: number, begin: string): string =>
  `<path d="M${x} 54 q2 3 0 4.5 q-2 -1.5 0 -4.5z" fill="${TEAR}">` +
  `<animateTransform attributeName="transform" type="translate" values="0 0;0 9" dur="0.7s" begin="${begin}" repeatCount="indefinite"/>` +
  `<animate attributeName="opacity" values="1;0" dur="0.7s" begin="${begin}" repeatCount="indefinite"/>` +
  `</path>`

const eyes = (m: Mood): string => {
  const stroke = `fill="none" stroke="${EYE}" stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter"`
  if (m === 'cheerful') {
    return (
      blush() +
      `<path d="M${EYE_L - 4} 38 L${EYE_L} 33 L${EYE_L + 4} 38" ${stroke}/>` +
      `<path d="M${EYE_R - 4} 38 L${EYE_R} 33 L${EYE_R + 4} 38" ${stroke}/>`
    )
  }
  if (m === 'worried') {
    return (
      `<path d="M${EYE_L - 4} 32 L${EYE_L + 1} 36 L${EYE_L - 4} 40" ${stroke}/>` +
      `<path d="M${EYE_R + 4} 32 L${EYE_R - 1} 36 L${EYE_R + 4} 40" ${stroke}/>` +
      tear(EYE_L - 3) +
      tear(EYE_R + 3)
    )
  }
  if (m === 'panicking') {
    const closed = `fill="none" stroke="${EYE}" stroke-width="2.5" stroke-linecap="round"`
    return (
      blush() +
      `<path d="M${EYE_L - 5} 34 Q${EYE_L} 40 ${EYE_L + 5} 34" ${closed}/>` +
      `<path d="M${EYE_R - 5} 34 Q${EYE_R} 40 ${EYE_R + 5} 34" ${closed}/>`
    )
  }
  const blink =
    `<animate attributeName="height" values="8;8;1;8" keyTimes="0;0.92;0.96;1" dur="4s" repeatCount="indefinite"/>` +
    `<animate attributeName="y" values="32;32;36;32" keyTimes="0;0.92;0.96;1" dur="4s" repeatCount="indefinite"/>`
  return (
    blush() +
    `<rect x="${EYE_L - 2}" y="32" width="4" height="8" fill="${EYE}">${blink}</rect>` +
    `<rect x="${EYE_R - 2}" y="32" width="4" height="8" fill="${EYE}">${blink}</rect>`
  )
}

const logo = (m: Mood, isWorking: boolean): string => {
  const color = isWorking && m === 'panicking' ? '#e5534b' : ORANGE
  const pulse =
    isWorking && m === 'panicking'
      ? `<animate attributeName="opacity" values="1;0.3;1" dur="0.5s" repeatCount="indefinite"/>`
      : ''
  return (
    `<g stroke="${color}" stroke-width="1.2" stroke-linecap="round">${pulse}` +
    `<path d="M35.2 45.1 V50.3 M32.6 47.7 H37.8 M33.3 45.8 L37.1 49.6 M37.1 45.8 L33.3 49.6"/>` +
    `</g>`
  )
}

export const mascot = (m: Mood, isWorking = true): string => {
  const dur = TYPING[m]
  const half = `-${parseFloat(dur) / 2}s`
  // working: typing, shaking, smoking; idle: breathing, waving, looking about
  const shake =
    isWorking && m === 'panicking'
      ? `<animateTransform attributeName="transform" type="translate" values="0 0;-1 0;1 0;0 0" dur="0.18s" repeatCount="indefinite"/>`
      : ''
  const extras =
    m === 'cheerful'
      ? `<text x="76" y="16" font-size="10" fill="${ORANGE}" font-family="sans-serif">♪<animate attributeName="opacity" values="0;1;0" dur="2.4s" repeatCount="indefinite"/></text>`
      : m === 'worried'
        ? drop(74, '0s', '1.6s')
        : m === 'panicking'
          ? drop(74, '0s', '0.9s') + drop(8, '0.45s', '0.9s') + (isWorking ? puff('0s') + puff('0.8s') : '')
          : ''
  // back row of legs first, then the body, then the front row
  const legs = (z0: number): string =>
    [18, 24, 54, 60].map(x => box(x, 46, 4, 12, z0, 4, FUR)).join('')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${MASCOT_W}" height="${MASCOT_H}" viewBox="6 0 ${MASCOT_W} ${MASCOT_H}">` +
    `<g>${shake}` +
    (isWorking
      ? ''
      : `<animateTransform attributeName="transform" type="translate" values="0 0;0 -1.5;0 0" dur="2.6s" repeatCount="indefinite"/>`) +
    `<ellipse cx="42" cy="62" rx="34" ry="3" fill="#000" fill-opacity="0.14"/>` +
    legs(4) +
    arm(8, isWorking ? tap(half, dur) : '') +
    // a wide, shallow body with its corners cut
    prism(soft(15, 16, 50, 30, 3), 0, 8, FUR) +
    arm(65, isWorking ? tap('0s', dur) : WAVE) +
    legs(0) +
    (!isWorking && m === 'focused'
      ? `<g>${eyes(m)}<animateTransform attributeName="transform" type="translate" values="0 0;0 0;3 0;3 0;-3 0;-3 0;0 0" keyTimes="0;0.2;0.3;0.5;0.6;0.8;1" dur="8s" repeatCount="indefinite"/></g>`
      : eyes(m)) +
    // laptop in front: keyboard base running back toward Claude, lid facing us
    box(27, 50, 26, 3, -6, 10, KEYS) +
    box(30, 40, 20, 10, -6, 2, LID) +
    logo(m, isWorking) +
    (m === 'panicking'
      ? stream(EYE_L) + stream(EYE_R) + drip(EYE_L, '0s') + drip(EYE_R, '-0.35s')
      : '') +
    `<g>${extras}</g>` +
    `</g>` +
    `</svg>`
  )
}

// The terminal mascot: a small flat sprite of colored text cells. One cell is one
// pixel, filled with a background color (a glyph would leave gaps wherever a terminal
// adds line spacing), and the face is real characters on top of the body.
export const SPR_W = 29
export const SPR_H = 6

const PAL: Record<string, number> = {
  O: 0xd97757,
  D: 0x2b211c,
  G: 0x8b9099,
  g: 0x6e737b,
  R: 0xe5534b,
  P: 0xf48fb1,
  B: 0xbee9ff,
  b: 0xe6f6ff,
}

// How many ticks one beat of each mood lasts; the busier the mood, the quicker.
export const BEAT: Record<Mood, number> = { cheerful: 3, focused: 2, worried: 1, panicking: 1 }
export const TICK_MS = 150
const FRAMES = 1200

// Idle beats are slow and the same for every mood.
export const IDLE_BEAT = 4

// The laptop sits to the left of the mascot. `lift` is how far it is pulled out:
// 0 is stowed behind the body, LAPTOP_OUT is open and ready to type on.
export const LAPTOP_OUT = 13
const BODY_X = 13 // where the body's own column 0 lands on the canvas

// One cell: a background color letter ('.' for none), and a glyph in a foreground color.
export type Cell = { bg: string; ch: string; fg: string }

export const sprite = (m: Mood, frame: number, isWorking = true, lift = isWorking ? LAPTOP_OUT : 0): Cell[][] => {
  const t = Math.floor(frame / (isWorking ? BEAT[m] : IDLE_BEAT))
  const phase = t % 2
  const isOut = lift >= LAPTOP_OUT
  const isTyping = isWorking && isOut
  const g: Cell[][] = Array.from({ length: SPR_H }, () =>
    Array.from({ length: SPR_W }, (): Cell => ({ bg: '.', ch: ' ', fg: '.' })),
  )
  const ox = BODY_X + (isTyping && m === 'panicking' ? (phase === 0 ? -1 : 1) : 0)
  const at = (x: number, y: number): Cell | undefined => g[y]?.[x + ox]
  const paint = (x: number, y: number, bg: string): void => {
    const c = at(x, y)
    if (c) c.bg = bg
  }
  const glyph = (x: number, y: number, ch: string, fg: string): void => {
    const c = at(x, y)
    if (c) {
      c.ch = ch
      c.fg = fg
    }
  }
  const fill = (x0: number, x1: number, y0: number, y1: number, bg: string): void => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) paint(x, y, bg)
  }
  // the laptop first, and only the part that is out from behind the body (left of it):
  // a wide lid (10 by 3 cells reads as a screen, not a tombstone) on a wider keyboard
  if (lift > 0) {
    const lx = 1 - lift
    for (let x = lx; x <= lx + 9; x++) if (x < 0) for (let y = 2; y <= 4; y++) paint(x, y, 'G')
    for (let x = lx - 1; x <= lx + 10; x++) if (x < 0) paint(x, 5, 'g')
    const logo = isTyping && m === 'panicking' && phase === 1 ? 'R' : 'O'
    for (const x of [lx + 4, lx + 5]) if (x < 0) paint(x, 3, logo)
  }
  // the body is five cells tall, so a three-cell eye has a clear row above and below it
  fill(0, 11, 0, 4, 'O')
  for (const x of [1, 3, 8, 10]) paint(x, 5, 'O') // four legs
  if (isTyping) {
    // the left hand taps the keys, the right one taps along
    fill(-2, -1, phase === 0 ? 3 : 4, phase === 0 ? 3 : 4, 'O')
    fill(12, 13, phase === 0 ? 2 : 3, phase === 0 ? 2 : 3, 'O')
  } else if (lift > 0) {
    // hauling the laptop out, or tucking it away
    fill(-2, -1, 3, 3, 'O')
    fill(12, 13, 3, 3, 'O')
  } else {
    // arms at rest; now and then the right one waves
    fill(-2, -1, 3, 3, 'O')
    const wave = t % 8 === 6 ? 1 : t % 8 === 7 ? 2 : 3
    fill(12, 13, wave, wave, 'O')
  }
  const blush = (): void => {
    paint(1, 3, 'P')
    paint(10, 3, 'P')
  }
  // the eyes are drawn with cells too, so they are as big as the desktop's
  const mark = (pts: number[][], dx = 0): void => pts.forEach(([x, y]) => paint(x! + dx, y!, 'D'))
  if (m === 'cheerful') {
    blush()
    // ^ ^
    mark([[3, 2], [2, 3], [4, 3], [8, 2], [7, 3], [9, 3]])
    glyph(14, 4 - (t % 5), '♪', 'O') // a note drifting up
  } else if (m === 'focused') {
    blush()
    const isBlink = isWorking ? t % 12 === 11 : t % 6 === 5
    // at rest: glance left and right
    const look = isWorking ? 0 : [0, 0, 1, 1, 0, 0, -1, -1][t % 8]!
    // tall bars; a blink leaves half of each
    mark(isBlink ? [[3, 3], [8, 3]] : [[3, 2], [3, 3], [8, 2], [8, 3]], look)
  } else if (m === 'worried') {
    // > < in the middle three rows, clear of the body's top and bottom edges
    mark([[2, 1], [3, 2], [2, 3], [9, 1], [8, 2], [9, 3]])
    paint(3, 5, phase === 0 ? 'B' : 'b') // a tear from each eye, down over the legs
    paint(8, 5, phase === 0 ? 'b' : 'B')
  } else {
    blush()
    // closed, crying eyes: u u
    mark([[2, 2], [4, 2], [3, 3], [7, 2], [9, 2], [8, 3]])
    // streams of tears run down the face and over the legs
    for (const x of [3, 8]) for (let y = 4; y <= 5; y++) paint(x, y, (y + t) % 2 === 0 ? 'B' : 'b')
  }
  return g
}

// The background letters alone, one string a row (what a test or a quick look reads).
export const bgRows = (cells: Cell[][]): string[] => cells.map(row => row.map(c => c.bg).join(''))

const DEFAULT = 0x01000000
const color = (c: string): number => PAL[c] ?? DEFAULT

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

export const base64 = (bytes: Uint8Array): string => {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0)
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63]! : '='
    out += i + 2 < bytes.length ? B64[n & 63]! : '='
  }
  return out
}

// A Raster's cells: [code point, foreground, background] for each, row by row.
export const cellWords = (cells: Cell[][]): number[] => {
  const words: number[] = []
  for (const row of cells) {
    for (const c of row) words.push(c.ch.codePointAt(0)!, color(c.fg), color(c.bg))
  }
  return words
}

export const spriteCells = (cells: Cell[][]): string =>
  base64(new Uint8Array(Uint32Array.from(cellWords(cells)).buffer))

// The same moods as text, for the terminal.
export const FACE: Record<Mood, string> = {
  cheerful: '(^‿^)⌨',
  focused: '(•_•)⌨',
  worried: '(>_<;)⌨',
  panicking: '(T_T)⌨',
}

export const summary = (snap: Snapshot, now: number): string => {
  const parts = snap.limits.map(l => describe(l, now))
  if (snap.usd !== null) parts.push(`session $${snap.usd.toFixed(2)}`)
  return parts.length > 0 ? parts.join('  ·  ') : 'No usage limits reported yet'
}

export const toggleText = (nowHidden: boolean): string =>
  nowHidden ? 'Usage band hidden. Run /usage-band to show it again.' : 'Usage band shown.'

export const register: Register = on => {
  let timer: { cancel: () => void } | null = null
  let wantsLaptop = false

  on('session.end', async ($, e, next) => {
    timer?.cancel()
    timer = null
    return next(e)
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'usage-band',
      description: 'Show or hide the usage band above the prompt',
    })
    const u = await $.session.usage()
    const snap = toSnapshot(u.rateLimits, u.cost)
    await update($, snapshot, () => snap)
    $.ui.status(summary(snap, await $.clock.now()))
    return next(e)
  })

  on('command.run', { command: 'usage-band' }, async $ => {
    const nowHidden = !(await read($, isHidden))
    await update($, isHidden, () => nowHidden)
    return { text: toggleText(nowHidden) }
  })

  on('session.measure', async ($, e, next) => {
    const snap = toSnapshot(e.rateLimits, e.cost)
    await update($, snapshot, () => snap)
    $.ui.status(summary(snap, await $.clock.now()))
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const snap = await read($, snapshot)
    if (e.props.hasSurvey || snap === null || (await read($, isHidden))) {
      return next(e)
    }

    const now = await $.clock.now()
    const table = $.ui.resolve(e)
    const { Box, Text, Button } = table
    // the terminal cannot draw an image: it gets line bars and a text face
    const isTerminal = e.surface === 'terminal'
    const Svg = isTerminal ? undefined : 'Svg' in table ? table.Svg : undefined
    const Raster = isTerminal && 'Raster' in table ? table.Raster : undefined
    wantsLaptop = e.props.isWorking
    if (Raster && !timer) {
      // one tick advances the frame and slides the laptop a step toward where it should be
      timer = $.clock.every(TICK_MS, () =>
        update($, anim, a => {
          const target = wantsLaptop ? LAPTOP_OUT : 0
          const lift = a.lift < target ? Math.min(target, a.lift + 2) : Math.max(target, a.lift - 2)
          return { frame: (a.frame + 1) % FRAMES, lift }
        }),
      )
    }
    const tick = Raster ? await read($, anim) : { frame: 0, lift: 0 }
    const width = Math.max(0, ...snap.limits.map(l => (NAMES[l.kind] ?? l.kind).length))
    const m = mood(Math.max(0, ...snap.limits.map(l => l.percentUsed)))

    return (
      <Box flexDirection="row" alignItems="flex-end" justifyContent="space-between">
        <Box flexDirection="column" flexGrow={1}>
          {snap.limits.map(l => {
            const name = (NAMES[l.kind] ?? l.kind).padEnd(width)
            const left = Math.max(0, Math.round((100 - l.percentUsed) * 10) / 10)
            const t = tone(l.percentUsed)
            const parts = barParts(l.percentUsed)
            return (
              <Box key={l.kind} alignItems="center">
                <Text bold>{name} </Text>
                {Svg ? (
                  <Svg
                    source={pill(l.percentUsed)}
                    alt={`${l.percentUsed}% used`}
                    width={PILL_W}
                    height={PILL_H}
                  />
                ) : (
                  <Text color={t}>{parts.filled}</Text>
                )}
                {Svg ? null : <Text dimColor>{parts.empty}</Text>}
                <Text color={t} bold> {l.percentUsed}% used</Text>
                <Text dimColor> · </Text>
                <Text color={t}>{left}% left</Text>
                <Text dimColor> · {countdown(l.resetsAt, now)}</Text>
              </Box>
            )
          })}
          {snap.limits.length === 0 ? <Text dimColor>No usage limits reported yet</Text> : null}
          <Box alignItems="center">
            {snap.usd !== null ? <Text dimColor>session </Text> : null}
            {snap.usd !== null ? <Text color="claude" bold>${snap.usd.toFixed(2)} </Text> : null}
            <Button key="hide" label="Hide" onPress={() => update($, isHidden, () => true)} />
          </Box>
        </Box>
        {Svg ? (
          <Svg source={mascot(m, e.props.isWorking)} alt={MASCOT_ALT[m]} width={MASCOT_W} height={MASCOT_H} />
        ) : Raster ? (
          <Raster key="mascot" columns={SPR_W} rows={SPR_H} cells={spriteCells(sprite(m, tick.frame, e.props.isWorking, tick.lift))} />
        ) : (
          <Text color="claude">{FACE[m]}</Text>
        )}
      </Box>
    )
  })
}
