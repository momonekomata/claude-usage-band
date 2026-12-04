# usage-band

A mod for Claude Code and the Claude desktop app. It adds a colored, multi-line band above the input box:

```
5h  ━━━━━─────────────── 23.5% used · 76.5% left · resets in 1h 0m
7d  ━━━━━━━━──────────── 40% used · 60% left · resets in 2d 5h
session $1.23  [Hide]                                  (•_•)⌨
```

Bars turn green, yellow (60%+) and red (85%+) as a window fills. Remaining is shown as percent left per window; the API gives no dollar balance. The same text goes to the status line.

In the desktop app and VS Code the bars are rounded pills, and the little orange pixel Claude, drawn three-quarter, a wide and soft little thing with round anime eyes that carry white highlights, at a laptop, sits in the right corner. It gets more rattled as the fullest window fills: cheerful under 30%, focused to 60%, worried (teary `> <` eyes) to 85%, then crying streams of tears over a smoking laptop. The terminal draws thin line bars and a sprite made of colored text cells, repainted about 30 times a second. Every sprite pixel is one whole cell filled with a background color, so terminal line spacing cannot split it. Detail comes from shading and blending rather than smaller pixels: the body is lit from above, the eyes, blush, sweat and tears are blended into it so they can move by less than a cell, the arms are half a cell thick and move in half rows, and the laptop screen scrolls colored lines of code as Claude types. The face follows the same four moods: round eyes with a white highlight when cheerful or focused, a wide `> <` when worried, and eyes squeezed shut over streams of tears when panicking.

## Hide and show

Press **Hide** to remove the band. Run `/usage-band` to bring it back (and to hide it again). The choice lasts for the session.

## Working and idle

In the terminal the laptop lives beside the mascot, to its left. When a turn starts Claude slides it out from behind its body, the lid opens, and it starts typing; when the turn ends the lid shuts, the laptop slides back, and Claude settles into the idle animation.

The mascot switches with the session. While Claude is working it types: the arms tap, and at the top moods it shakes and smokes. When idle it relaxes: it blinks, glances side to side and gives the odd wave; a cheerful one dances and hops, a worried one shivers and sweats, a panicking one sobs. This is true on desktop (SVG) and in the terminal (colored text cells).

## Install

```
/plugin install usage-band --marketplace momonekomata/claude-usage-band
```

## License

MIT, see [LICENSE](LICENSE).
