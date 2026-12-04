import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Limit, Snapshot } from '../types'

const snapshot = atom({ plugin: 'usage-band', key: 'snapshot' } as const, null)
const isHidden = atom({ plugin: 'usage-band', key: 'isHidden' } as const, false)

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

export const MASCOT_W = 88
export const MASCOT_H = 66

const ORANGE = '#D97757'
const EYE = '#0F0B0A'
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
const arm = (x: number, anim: string): string => `<g>${prism(soft(x, 24, 11, 11, 2), 0, 6, FUR)}${anim}</g>`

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

// A round anime eye: a tall dark oval with a white highlight in it, and a second,
// smaller one when it sparkles. `blinks` shuts it for a moment every few seconds.
const roundEye = (x: number, sparkles: number, blinks: boolean): string => {
  const keys = `keyTimes="0;0.92;0.96;1" dur="4s" repeatCount="indefinite"`
  return (
    `<ellipse cx="${x}" cy="36" rx="4.4" ry="5.6" fill="${EYE}">` +
    (blinks ? `<animate attributeName="ry" values="5.6;5.6;0.6;5.6" ${keys}/>` : '') +
    `</ellipse>` +
    `<g fill="#FFFFFF">` +
    `<ellipse cx="${x - 1.4}" cy="33.4" rx="1.5" ry="2"/>` +
    (sparkles > 1
      ? `<circle cx="${x + 1.8}" cy="38.8" r="0.9"><animate attributeName="r" values="0.9;1.3;0.9" dur="1.2s" repeatCount="indefinite"/></circle>`
      : '') +
    (blinks ? `<animate attributeName="opacity" values="1;1;0;1" ${keys}/>` : '') +
    `</g>`
  )
}

const eyes = (m: Mood): string => {
  const stroke = `fill="none" stroke="${EYE}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"`
  if (m === 'cheerful') {
    return blush() + roundEye(EYE_L, 2, false) + roundEye(EYE_R, 2, false)
  }
  if (m === 'worried') {
    // `> <`, wider than tall
    return (
      `<path d="M${EYE_L - 5} 33 L${EYE_L + 4} 36.5 L${EYE_L - 5} 40" ${stroke}/>` +
      `<path d="M${EYE_R + 5} 33 L${EYE_R - 4} 36.5 L${EYE_R + 5} 40" ${stroke}/>` +
      tear(EYE_L - 4) +
      tear(EYE_R + 4)
    )
  }
  if (m === 'panicking') {
    return (
      blush() +
      `<path d="M${EYE_L - 5} 34 Q${EYE_L} 40 ${EYE_L + 5} 34" ${stroke}/>` +
      `<path d="M${EYE_R - 5} 34 Q${EYE_R} 40 ${EYE_R + 5} 34" ${stroke}/>`
    )
  }
  return blush() + roundEye(EYE_L, 1, true) + roundEye(EYE_R, 1, true)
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
    `<svg xmlns="http://www.w3.org/2000/svg" width="${MASCOT_W}" height="${MASCOT_H}" viewBox="2 0 ${MASCOT_W} ${MASCOT_H}">` +
    `<g>${shake}` +
    (isWorking
      ? ''
      : `<animateTransform attributeName="transform" type="translate" values="0 0;0 -1.5;0 0" dur="2.6s" repeatCount="indefinite"/>`) +
    `<ellipse cx="42" cy="62" rx="34" ry="3" fill="#000" fill-opacity="0.14"/>` +
    legs(4) +
    arm(4, isWorking ? tap(half, dur) : '') +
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

// The terminal mascot: a sprite of colored text cells, repainted many times a second.
// One sprite pixel is one whole cell painted by its background, because a glyph does not
// fill a terminal's line spacing and a background does. Detail inside the body comes from
// blending: a shape that covers part of a cell tints it by that much, so eyes, tears and
// blush can move by less than a cell. Glyphs are only used where they stand alone.
export const SPR_W = 37
export const SPR_H = 7
const BODY_W = 16
const BODY_H = 5
const BODY_X = 13
const BODY_Y = 1
const GROUND = BODY_Y + BODY_H

// The sprite's colors, as 0xRRGGBB.
const K = {
  orange: 0xd97757,
  shade: 0x7a2e12,
  white: 0xffffff,
  dark: 0x0f0b0a,
  lid: 0x8b9099,
  base: 0x6e737b,
  screen: 0x1e2430,
  pink: 0xf48fb1,
  tear: 0xbee9ff,
  bead: 0xd6f1ff,
  sweat: 0x9bdcff,
  red: 0xe5534b,
}

const mix = (a: number, b: number, t: number): number => {
  const k = Math.max(0, Math.min(1, t))
  const ch = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

const smooth = (x: number): number => {
  const k = Math.max(0, Math.min(1, x))
  return k * k * (3 - 2 * k)
}
const wave = (t: number, period: number): number => Math.sin((t / period) * Math.PI * 2)

// Taps a second while typing; the busier the mood, the quicker.
export const TAPS: Record<Mood, number> = { cheerful: 5, focused: 7, worried: 10, panicking: 14 }

// What the laptop shows: seven cells a line, a digit a colored word, a dot a gap.
const CODE = ['11.2222', '..33.11', '..2.444', '....3.1', '..11.22', '1.33333', '..4.22.', '11.2...']
const INK: Record<Mood, number[]> = {
  cheerful: [0xc792ea, 0x82aaff, 0xc3e88d, 0xffcb6b],
  focused: [0xc792ea, 0x82aaff, 0xc3e88d, 0xffcb6b],
  worried: [0xffcb6b, 0xf78c6c, 0xffe082, 0xffffff],
  panicking: [0xffb4ab, 0xffffff, 0xff8a80, 0xffdad6],
}
const THIRD = ['▔', '━', '▁']

export type Cell = { bg: number | null; ch: string; fg: number | null }
type Paint = number | ((u: number, v: number) => number)

// `t` is seconds; `lift` runs 0 (laptop stowed) to 1 (open and ready to type on).
export const sprite = (m: Mood, t: number, isWorking = true, lift = isWorking ? 1 : 0): Cell[][] => {
  const g: Cell[][] = Array.from({ length: SPR_H }, () =>
    Array.from({ length: SPR_W }, () => ({ bg: null, ch: ' ', fg: null })),
  )
  const paint = (x: number, y: number, c: number): void => {
    const cell = g[y]?.[x]
    if (cell) cell.bg = c
  }
  const glyph = (x: number, y: number, ch: string, fg: number): void => {
    const cell = g[y]?.[x]
    if (cell) {
      cell.ch = ch
      cell.fg = fg
    }
  }
  // Blend a shape into the cells already painted. `u` counts columns and `v` half rows,
  // so one unit is as wide as it is tall.
  const shape = (inside: (u: number, v: number) => boolean, color: Paint, alpha = 1): void => {
    for (let y = 0; y < SPR_H; y++) {
      for (let x = 0; x < SPR_W; x++) {
        const cell = g[y]![x]!
        if (cell.bg === null) continue
        let n = 0
        for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) if (inside(x + (i + 0.5) / 4, 2 * y + (j + 0.5) / 4)) n++
        if (n > 0) cell.bg = mix(cell.bg, typeof color === 'number' ? color : color(x + 0.5, 2 * y + 1), (alpha * n) / 32)
      }
    }
  }
  const oval = (cu: number, cv: number, ru: number, rv: number) => (u: number, v: number): boolean =>
    ((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2 <= 1
  // a stroke through points, `w` thick
  const stroke = (pts: number[][], w: number) => (u: number, v: number): boolean => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i] as [number, number]
      const [bx, by] = pts[i + 1] as [number, number]
      const dx = bx - ax
      const dy = by - ay
      const k = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)))
      if (Math.hypot(u - ax - k * dx, v - ay - k * dy) <= w / 2) return true
    }
    return false
  }

  const isOut = lift >= 1
  const isTyping = isWorking && isOut
  const isIdle = !isWorking && lift <= 0
  const taps = Math.floor(t * TAPS[m])
  const beat = taps % 2

  // ---- how the body moves ----
  let dx = 0
  let dy = 0
  let isSquashed = false
  if (isTyping) {
    if (m === 'cheerful') dx = Math.floor(t * 2.5) % 4 === 3 ? -1 : 0 // leans in on the beat
    else if (m === 'worried') dx = t % 1.6 < 0.3 && Math.floor(t * 20) % 2 === 1 ? 1 : 0 // a shiver
    else if (m === 'panicking') dx = Math.floor(t * 12) % 2 === 0 ? -1 : 0
  } else if (isIdle) {
    if (m === 'cheerful') {
      dx = [0, 1, 0, -1][Math.floor(t / 0.4) % 4]!
      const hop = t % 4.8
      isSquashed = hop < 0.1 || (hop >= 0.3 && hop < 0.4)
      if (hop >= 0.1 && hop < 0.3) dy = -1
      if (isSquashed || dy !== 0) dx = 0
    } else if (m === 'worried') dx = t % 2.2 < 0.4 && Math.floor(t * 20) % 2 === 1 ? 1 : 0
    else if (m === 'panicking') dx = t % 0.6 < 0.12 ? -1 : 0 // a sob
  }
  const bx = BODY_X + dx
  const by = BODY_Y + dy
  const V0 = 2 * (by + 2) // the top of the eye rows, in half rows

  // ---- the laptop, drawn first so the body hides it while it is tucked away ----
  if (lift > 0) {
    const lx = Math.round((1 - smooth(lift / 0.6)) * (BODY_X + 1))
    const open = Math.max(0, (lift - 0.6) / 0.4)
    const lidRows = Math.ceil(open * 3 - 1e-9)
    const isLeft = (x: number): boolean => x < BODY_X
    for (let x = lx; x <= lx + 10; x++) if (isLeft(x)) paint(x, GROUND, K.base)
    for (let x = lx + 1; x <= lx + 7; x++) if (isLeft(x)) glyph(x, GROUND, '▔', mix(K.base, K.white, 0.35))
    if (lidRows === 0) {
      for (let x = lx; x <= lx + 8; x++) if (isLeft(x)) glyph(x, GROUND - 1, '▁', K.lid)
    }
    const screen =
      m === 'panicking' && isTyping ? mix(0x4a0f12, 0xb3261e, 0.5 + 0.5 * wave(t, 0.35)) : m === 'worried' ? 0x2a2416 : K.screen
    for (let r = 0; r < lidRows; r++) {
      const y = GROUND - 1 - r
      for (let x = lx; x <= lx + 8; x++) {
        if (isLeft(x)) paint(x, y, x === lx || x === lx + 8 ? K.lid : open < 1 ? mix(K.screen, 0x000000, 0.4) : screen)
      }
    }
    if (isOut) {
      const line = Math.floor(taps / 7)
      const col = taps % 7
      const scroll = isTyping ? (col === 0 ? 2 : col === 1 ? 1 : 0) : 0
      for (let d = 0; d <= 3; d++) {
        const p = (2 - d) * 3 + 1 + scroll
        const row = Math.floor(p / 3)
        if (row < 0 || row > 2) continue
        const text = CODE[(((line - d) % CODE.length) + CODE.length) % CODE.length]!
        const shown = d === 0 && isTyping ? col + 1 : 7
        for (let i = 0; i < shown; i++) {
          const ink = text[i]!
          if (ink !== '.') glyph(lx + 1 + i, GROUND - 3 + row, THIRD[p % 3]!, INK[m][Number(ink) - 1]!)
        }
      }
    }
  }

  // ---- body and legs ----
  const x0 = isSquashed ? bx - 1 : bx
  const x1 = isSquashed ? bx + BODY_W : bx + BODY_W - 1
  const rowTint = [mix(K.orange, K.white, 0.12), mix(K.orange, K.white, 0.05), K.orange, K.orange, mix(K.orange, K.shade, 0.1)]
  for (let r = 0; r < BODY_H; r++) {
    for (let x = x0; x <= x1; x++) paint(x, by + r, x === x1 ? mix(rowTint[r]!, K.shade, 0.1) : rowTint[r]!)
  }
  for (const x of isSquashed ? [0, 3, 12, 15] : [1, 3, 12, 14]) paint(BODY_X + x, GROUND + dy, mix(K.orange, K.shade, 0.2))

  // ---- arms: a whole cell thick and three cells long. They move a row at a time,
  // and pull in by a cell to shiver ----
  const rest = by + 2
  const flail = [0, 1, 2, 3, 2, 1]
  let rowL = rest
  let rowR = rest
  let lenL = 3
  let lenR = 3
  if (isTyping) {
    rowL = by + (beat === 0 ? 4 : 3) // down on a key, then up
    if (m === 'cheerful') rowR = rest - [0, 1, 0, -1][Math.floor(t * 4) % 4]!
    else if (m === 'focused') rowR = by + (beat === 0 ? 3 : 4)
    else if (m === 'worried') {
      rowR = by + 1
      lenR = 3 - (Math.floor(t * 10) % 2)
    } else rowR = by + flail[Math.floor(t * 12) % 6]!
  } else if (!isIdle) {
    rowL = by + 4
  } else if (m === 'cheerful') {
    const swing = Math.round(wave(t, 1.6))
    rowL = rest + swing
    rowR = rest - swing
  } else if (m === 'focused') {
    // now and then the right arm goes up and waves
    const hi = t % 8
    rowR = hi < 0.15 ? rest - 1 : hi < 1.5 ? by + (Math.floor(hi * 5) % 2) : hi < 1.65 ? rest - 1 : rest
  } else if (m === 'worried') {
    rowL = by + 1
    rowR = by + 1
    lenL = 3 - (Math.floor(t * 9) % 2)
    lenR = 3 - (Math.floor(t * 9 + 1) % 2)
  } else {
    rowL = by + flail[Math.floor(t * 8) % 6]!
    rowR = by + flail[Math.floor(t * 8 + 3) % 6]!
  }
  for (let i = 1; i <= lenL; i++) paint(x0 - i, rowL, rowTint[rowL - by] ?? K.orange)
  for (let i = 1; i <= lenR; i++) paint(x1 + i, rowR, rowTint[rowR - by] ?? K.orange)

  // ---- face ----
  // An open eye is solid black, three cells wide and two rows tall, with a white
  // highlight. It is whole cells only: a half-dark cell at its edge reads as a grey
  // rim, and a glyph at its corner would leave a hairline where a terminal adds line
  // spacing. `x` is its left column; `shut` runs 0 (open) to 1 (closed).
  const roundEye = (x: number, shut: number, sparkles: number): void => {
    if (shut > 0.7) {
      for (const i of [0, 1, 2]) glyph(x + i, by + 3, '▂', K.dark)
      return
    }
    for (let y = shut > 0.3 ? by + 3 : by + 2; y <= by + 3; y++) for (const i of [0, 1, 2]) paint(x + i, y, K.dark)
    if (shut === 0) {
      glyph(x, by + 2, '▗', K.white)
      if (sparkles > 1) glyph(x + 2, by + 3, '·', K.white)
    }
  }
  // A line eye is drawn with half blocks, half a row thick: `0` is the upper half of
  // its row and `1` the lower. That makes `>` four cells wide and a row and a half
  // tall, wider than tall. No half block sits right above or below another.
  const lineEye = (rows: string[], x: number, isFlipped = false): void => {
    rows.forEach((row, r) => {
      for (let i = 0; i < row.length; i++) {
        const h = row[isFlipped ? row.length - 1 - i : i]
        if (h === '0' || h === '1') glyph(x + i, by + 2 + r, h === '0' ? '▀' : '▄', K.dark)
      }
    })
  }
  const roundX = [bx + 2, bx + 11] // the left column of each three-cell open eye
  const lineX = [bx + 2, bx + 10] // the left column of each four-cell line eye
  const wideX = [bx + 1, bx + 11] // the same, set farther apart: smiling and crying
  const rosy = (alpha: number): void => {
    for (const cu of [bx + 1.7, bx + BODY_W - 1.7]) shape(oval(cu, V0 + 4.8, 1.6, 1.0), K.pink, alpha)
  }
  if (m === 'cheerful') {
    rosy(0.55 + 0.15 * wave(t, 1.6))
    // bright round eyes that squeeze into happy arches now and then, and on every hop
    const isBeaming = t % 2.4 >= 1.9 || dy !== 0 || isSquashed
    if (isBeaming) for (const x of wideX) lineEye(['1001'], x)
    else for (const x of roundX) roundEye(x, 0, 2)
    for (const i of [0, 1]) {
      const p = (t / 1.8 + i * 0.5) % 1
      const row = Math.round(by + 2 - p * (by + 2))
      glyph(SPR_W - 3 + i + Math.round(0.6 * Math.sin(p * 9 + i * 2)), row, i === 0 ? '♪' : '♫', mix(K.orange, K.pink, p))
    }
  } else if (m === 'focused') {
    rosy(0.5)
    // the eyes move a whole cell at a time: toward the laptop while it is in use,
    // side to side when idle
    let look = 0
    if (isTyping) look = taps % 7 < 5 ? -1 : 0
    else if (!isIdle) look = -1
    else look = [0, 0, 1, 1, 0, 0, -1, -1][Math.floor(t) % 8]!
    const every = isTyping ? 4.6 : 3.4
    const shut = t % every < 0.24 ? 1 - Math.abs((t % every) / 0.12 - 1) : 0
    for (const x of roundX) roundEye(x + look, shut, 1)
  } else if (m === 'worried') {
    lineEye(['0011', '00  '], lineX[0]!)
    lineEye(['0011', '00  '], lineX[1]!, true)
    // a tear beads at the outer corner of each eye
    const bead = wave(t, 0.7) > 0 ? '●' : '•'
    glyph(bx + 1, by + 3, bead, K.bead)
    glyph(bx + BODY_W - 2, by + 3, bead, K.bead)
    // and a drop of sweat runs down the side of the head
    const fall = (t % 2.2) / 1.3
    if (fall < 1) shape(oval(bx + BODY_W - 0.5, 2 * by + 1 + 6 * fall * fall, 0.5, 1), K.sweat, 0.95)
  } else {
    rosy(0.5)
    for (const x of wideX) {
      // eyes squeezed shut, set half a row low, a stream of tears pouring from under each
      shape(
        (u, v) => v > V0 + 2 && Math.abs(u - x - 2) < 0.95 + 0.05 * Math.sin(v * 1.5 - t * 9),
        (_, v) => mix(K.tear, K.white, 0.5 * (0.5 + 0.5 * Math.sin(v * 1.7 - t * 11))),
        0.95,
      )
      lineEye(['1  1', ' 00 '], x)
      for (const [i, col] of [[0, x - 1], [1, x + 4]] as const) {
        glyph(col, GROUND + dy, ['.', '·', '˙', ' '][Math.floor(t * 8 + i * 2) % 4]!, K.tear)
      }
    }
    if (isTyping && Math.floor(t * 4) % 2 === 0) for (const x of [7, 8]) glyph(bx + x, by - 1, '!', K.red)
  }
  return g
}

// Where the sprite is painted, one string a row: `#` a painted cell, `.` an empty one.
export const filled = (cells: Cell[][]): string[] => cells.map(row => row.map(c => (c.bg === null ? '.' : '#')).join(''))

// How often the sprite is repainted, and how long the laptop takes to come out.
export const TICK_MS = 33
export const LIFT_MS = 800
const FRAMES = 109000 // about an hour, then the clock starts over

const DEFAULT = 0x01000000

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
    for (const c of row) words.push(c.ch.codePointAt(0)!, c.fg ?? DEFAULT, c.bg ?? DEFAULT)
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
  // What the tick paints. The render hook sets the mood, the state and the site; the
  // tick advances the clock and blits a new frame without asking for a redraw.
  let site: string | null = null
  let shown: { m: Mood; isWorking: boolean } = { m: 'cheerful', isWorking: false }
  let frame = 0
  let lift = 0
  let painted = ''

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
      site = null
      return next(e)
    }

    const now = await $.clock.now()
    const table = $.ui.resolve(e)
    const { Box, Text, Button } = table
    // the terminal cannot draw an image: it gets line bars and a text face
    const isTerminal = e.surface === 'terminal'
    const Svg = isTerminal ? undefined : 'Svg' in table ? table.Svg : undefined
    const Raster = isTerminal && 'Raster' in table ? table.Raster : undefined
    const m = mood(Math.max(0, ...snap.limits.map(l => l.percentUsed)))
    shown = { m, isWorking: e.props.isWorking }
    site = Raster && !e.props.isCollapsed ? e.requestId : null
    if (Raster && !timer) {
      timer = $.clock.every(TICK_MS, () => {
        frame = (frame + 1) % FRAMES
        // the laptop slides a step toward where it should be
        const target = shown.isWorking ? 1 : 0
        const step = TICK_MS / LIFT_MS
        lift = lift < target ? Math.min(target, lift + step) : Math.max(target, lift - step)
        if (site === null) return
        const cells = spriteCells(sprite(shown.m, (frame * TICK_MS) / 1000, shown.isWorking, lift))
        if (cells === painted) return
        painted = cells
        // a refused frame (the band collapsed or gone) is dropped; the next one tries again
        $.ui.blit({ requestId: site, key: 'mascot', cells }).catch(() => {})
      })
    }
    painted = Raster ? spriteCells(sprite(m, (frame * TICK_MS) / 1000, e.props.isWorking, lift)) : ''
    const width = Math.max(0, ...snap.limits.map(l => (NAMES[l.kind] ?? l.kind).length))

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
          <Raster key="mascot" columns={SPR_W} rows={SPR_H} cells={painted} />
        ) : (
          <Text color="claude">{FACE[m]}</Text>
        )}
      </Box>
    )
  })
}
