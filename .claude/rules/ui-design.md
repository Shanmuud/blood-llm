# UI Design Rules

Visual quality standards for ONE BIT LIAR (`web/`). The UI design reviewer reads this file and uses it to evaluate screenshots and code changes. The contract behind it is `PLAN.md` sections 1.3, 5.2 and 7.3.

**The brief:** a stranger understands it in 2 seconds and shares it in 60.

## Design System

### Colour tokens (`web/styles.css`, follow `prefers-color-scheme`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#FBF8F1` | `#15130F` | page |
| `--card` | `#FFFFFF` | `#201D17` | cards, fields, buttons |
| `--ink` | `#1C1A16` | `#F4EFE4` | text |
| `--muted` | `#5E584C` | `#B9B1A0` | secondary text, words shared with the first story |
| `--lie` | `#A62114` | `#FF9A8B` | only for a `tamper_detected` result |
| `--ok` | `#1E6B3C` | `#7FD6A0` | only for a `verified` result |
| `--fork` | `#1F4FA3` | `#9DBDFF` | your version, links, focus ring |
| `--line` | `#8A8373` | `#857D6C` | borders only, never text |

No other colours. Dim with `--muted`, never with `opacity`.

### Type

- Stories: `ui-serif, Georgia, serif`, 18 px or more.
- Interface: system sans. Hashes and links: system mono.
- No web fonts. No images needed to understand anything. All sizes in `rem`.

### Layout

- One column, 720 px at most. Above 720 px the two story cards (and the two story versions) sit side by side.
- The first screen at 375 × 667 shows the question and both cards, and nothing else to press. Credits and the receipts drawer are below the fold.
- One spacing scale (`--s1` to `--s4`), one radius (`--radius`).
- A job's progress, Cancel and errors appear beside the control that started it, on screen.
- A job belongs to the screen that started it: leaving the screen cancels it. Disabled buttons look disabled.
- Cancel and failure keep keyboard focus, and a failure offers a way on (try again, or back).
- A late result takes focus only from someone still waiting for it: on the control that started it, its status line, or nowhere. Anyone who has moved on keeps their control and caret, and hears the result announced. So after Enter in the story field, focus stays in the field when the story arrives.

## Screenshot Capture

`node tests/verify_ui.mjs --screenshots` writes every state, both themes, at 375 px and 1280 px, to `tests/ui-fakes/screenshots/`.

## Navigation

Seven states, one screen each: `guess` → `reveal` → `play` → `dare`, and from a link `checking` / `landing` → `verdict`. Focus moves to each new headline; a visitor who is elsewhere on the page (the credits, the drawer) is not pulled away, and the headline is announced instead. One `aria-live="polite"` region announces results.

## Visual Standards

- Buttons, fields and `summary`: at least 48 × 48 px.
- Contrast at least 4.5:1 for every text pair, in both themes and every state (measured from computed styles by the test).
- 200% text: nothing is cut off and nothing scrolls sideways.
- `prefers-reduced-motion`: no beam, no movement; results appear at once.

## Words and honesty

- Only the verdict `tamper_detected` may use the words *liar, lie, caught, tampered, cheated* or the `--lie` colour on the verdict screen.
- Say "First word affected", never "the word they attacked". Say "Found in N comparisons", never that it replaced a full run.
- Every dare link, preview and share text reads the same whether the story is honest or not.

## Accessibility Requirements

- Colour never carries meaning alone: a word or an icon goes with it (✕ tampered, ✓ honest, ⑂ your version, bold and underline for new words).
- Decorative icons are `aria-hidden`; controls have visible text or a label.
- Whole loop works with keyboard only, and with touch only.
- All text reaches the DOM through `textContent`.

## Exceptions / Intentional Violations

- The 1 px side padding on story words, and underline and border widths, are typographic, not spacing.
- **Words inside a story are buttons with 32 px line boxes, not 48 px targets.** PLAN.md 7.3 asks for this: running text at 48 px per word would not read as a story. Line boxes never overlap.
- The guess screen's question says "tampered" and "liar" before any verdict. So do the reveal, the two landing buttons and "Hide one lie". The accusation rule applies to verdicts.
