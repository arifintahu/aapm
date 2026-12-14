# Design Language

The app is an **odds ticket**: warm paper, ink, and one bright highlight. It should feel like a consumer app, not
a trading terminal, and make two things readable at a glance on a phone: **which way the crowd leans** and **what
I get if I am right**.

## Tokens (`apps/web/src/index.css`)

| Token | Hex | Use |
|---|---|---|
| `paper` | `#F4F1EA` | Page background |
| `surface` / `sunken` | `#FFFFFF` / `#EEEAE0` | Cards and sheets / inset stats and tracks |
| `ink` | `#14161A` | Text, primary buttons, selected tabs |
| `muted` | `#5B5F66` | Secondary text (5.3:1 or better on every surface) |
| `yes` / `yes-soft` | `#0B6E51` / `#DCF1E8` | YES: text, fills and button backgrounds |
| `no` / `no-soft` | `#B03A0B` / `#FBE5D8` | NO: text, fills and button backgrounds |
| `zap` | `#D4F25A` | "Free / gasless" highlight. A fill behind ink text only, never text |

Every YES/NO colour pair is at least 5:1 contrast and always ships with an icon (check / cross, arrow up / down)
and a word, so colour is never the only signal.

Type: **Bricolage Grotesque** (`.display`) for questions, percentages and money; **Inter** for everything else.
Tabular numbers throughout.

## Signature element

**Odds bar** (`OddsBar.tsx`): YES and NO share of the pool as two pills split at the crowd's lean, with large
percentages above. NO is derived from the rounded YES so the labels always add up to 100. Screen readers get one
label ("YES 60%, NO 40%"). The fill animates its width when odds move.

## Layout and interaction

- Mobile first: one column on phones, two from `md`, three from `xl`; max width 6xl.
- Sheets are a native `<dialog>`: bottom sheet on phones, centred card from `sm`. Focus trap and Esc come from the
  platform; toasts are a `popover`, so they sit above open sheets.
- Every write shows where it is ("Sign to confirm…", "Placing bet…"), and the toast links to the explorer.
- Blocked actions explain themselves: not enough balance offers the faucet; closed markets say they await a result.
- Touch targets ≥ 44px, visible focus rings, a skip link, `prefers-reduced-motion` respected, Lucide icons only.
