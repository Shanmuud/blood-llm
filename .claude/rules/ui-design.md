# UI Design Rules

Visual quality standards for ONE BIT LIAR (`web/`). The UI design reviewer reads this file and uses it to evaluate screenshots and code changes. The design below is Linear RIS-28, with the stealth duel, the explainer and receipt URLs of RIS-32; it replaces the light "paper" look of `PLAN.md` 7.3. The words and verdict rules of `PLAN.md` 1.3, 1.5 and 5.2 still hold.

**The brief:** a dark `blood-lang.org` workbench. In five seconds a stranger knows what this is: an honest engine and a 1-bit flipped engine side by side, writing the same words while their layer hashes split. It opens alive, shows what the engine is really doing, and lets them flip one bit and watch the tab find it.

## Design System

### Colour tokens (`web/styles.css`)

One dark theme (`color-scheme: dark`), whatever the operating system asks for.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#090909` | page |
| `--surface` | `#111010` | panels, strip cells, idle tabs |
| `--card` | `#161514` | fields, buttons, hash cells |
| `--line` | `#262422` | hairline rules and grid gaps, never text |
| `--line-strong` | `#383531` | borders of things that can be pressed, never text |
| `--ink` | `#F2F2F2` | headings, stories, figures, hashes, primary button fill |
| `--ink-soft` | `#E3E1DD` | body text |
| `--muted` | `#A2A2A2` | secondary text, words shared with the first story |
| `--crimson` | `#DC1F3A` | brand, stamp, SIMD switch, current tab, the Replay button, the flipped card and step rules; text on it is `#FFFFFF`; never text on `--bg` (4.1:1) |
| `--lie` | `#FF5C72` | only under `.lie`, which only a `tamper_detected` result gets |
| `--ok` | `#34D399` | a `verified` result; in the duel, the honest card's top rule and the `✓ same` mark of a flipped hash equal to the honest one beside it. Never a hash on its own |
| `--fork` | `#60A5FA` | your version, links, focus ring, search midpoint |

No other colours. Dim with `--muted`, never with `opacity`. The page's grain is a data-URI noise at 5% alpha over `--bg`.

### Type

- Interface, figures and hashes: system mono, `tabular-nums`.
- Stories: `ui-serif, Georgia, serif`, 18 px or more.
- Brand lockup: condensed system sans, uppercase (`BLOOD // LLM`).
- No web fonts. No images needed to understand anything. All sizes in `rem`.

### Marks

- The droplet is inline SVG.
- `.stamp` is the crimson ink stamp: solid fill behind white text, with a ragged copy behind it (`#bs-stamp-ink`, turbulence and displacement). It marks the first affected word and layer, and the brand badge. Reduced motion keeps the stamp and drops the ragged edge.

### Layout

- Header, telemetry strip, three tabs, screen, How it works, receipts drawer, credits. Page width 76rem at most; every screen but the lab is 45rem at most.
- The lab, top to bottom: the headline, a plain lede and the three steps (`01 RUN IN YOUR TAB`, `02 FLIP 1 WEIGHT BIT`, `03 CATCH IT BY HASH`); the duel bar (Replay stealth corruption, Flip a new 1-bit weight, the `IDENTICAL TEXT · 77/77 TOKENS` badge and where it diverged); the two duel cards; a forked version below them; then the controls card and the receipt URL card. On a laptop the duel starts above the fold.
- The duel cards sit side by side from 48em, one column below. The honest card (`#first`) holds the only tappable story and its hashes (`#matrix`); the flipped card (`#flipped`) holds the flip's coordinates, its story as plain text and its hashes (`#flip-matrix`), each held against the honest one: `✓ same`, `≠ differs`, or the stamped `✕ L3 DIVERGED was …`. Both stories use 2.25rem line boxes so they read in lockstep.
- Before any flip of their own, the duel shows the recorded round's flip, labelled "recorded round". Replay plays it without the engine. A story of their own shows no flip until they make one.
- The controls and receipt cards are two columns from 62em.
- How it works (`#how-it-works`) is static HTML outside `main`: four cards, two by two from 48em. It and the SIMD note are hidden on the link screens and the evals tab.
- Up to 45em wide the top stays short: strip labels are for screen readers only, and the tabs share one row.
- Opening Blind Guess scrolls its question to the top, so at 375 × 667 the question and both cards are on screen with nothing else to press.
- A shared link opens the verifier alone: no tabs, badge, SIMD switch or run label, before or after the verdict.
- One spacing scale (`--s1` to `--s4`), one radius (`--radius`), 1 px hairlines. No inline `style` and no `<style>` (CSP `style-src 'self'`).
- A job's progress, Cancel and errors appear beside the control that started it, on screen.
- A job belongs to the screen that started it: leaving the screen cancels it. Disabled buttons look disabled.
- Cancel and failure keep keyboard focus, and a failure offers a way on (try again, or back).
- A late result takes focus only from someone still waiting for it: on the control that started it, its status line, or nowhere. Anyone who has moved on keeps their control and caret, and hears the result announced. So after Enter in the prompt field, focus stays in the field when the story arrives.

### Telemetry honesty

- Every figure in the strip is measured or a fact of the committed build. Unknown shows a dash, never a guess.
- Speed comes from token timings in this tab. Size is the gzip size of the build in use. Allocations are the engine's own counter over answer tokens.
- The SIMD switch is disabled until the engine has passed its self-test, and in a browser without SIMD. After a switch the lab says whether both builds gave the same final SHA-256.
- A model that is not saved in the browser downloads only after a press on a button that states its size.
- The SIMD note under the strip names both builds. It is hidden up to 45em, where How it works says the same.

## Screenshot Capture

`node tests/verify_ui.mjs --screenshots` writes every state at 375 px and 1280 px to `tests/ui-fakes/screenshots/`, against the stand-in engine (`tests/ui-fakes/`), so its hashes and timings are invented.

## Navigation

Three tabs: **X-Ray & Tamper Lab** (default), **Blind Guess** (`guess` → `reveal`, then into the lab) and **Verified Evals** (opens the receipts drawer; nothing heavy loads before that). A receipt URL is made inside the lab, or on the `dare` screen ("Make a verifiable receipt URL.") reached from a verdict by "Make your own receipt". From a link: `checking` / `landing` → `verdict`. Focus moves to each new headline; a visitor who is elsewhere on the page (the credits, the drawer) is not pulled away, and the headline is announced instead. One `aria-live="polite"` region announces results.

## Visual Standards

- Buttons, fields and `summary`: at least 48 × 48 px.
- Contrast at least 4.5:1 for every text pair in every state (measured from computed styles by the test).
- 375 px and 200% text: nothing is cut off and nothing scrolls sideways.
- `prefers-reduced-motion`: no beam, no pulse; results appear at once.

## Words and honesty

- Only the verdict `tamper_detected` may use the words *liar, lie, caught, tampered, cheated* or the `--lie` colour on the verdict screen. The lab stamps a word only on that verdict.
- Say "First word affected", never "the word they attacked". Say "Found in N comparisons", never that it replaced a full run.
- Every receipt URL box, preview and share text reads the same whether the story is honest or flipped. The flipped receipt carries the flip on screen. With only the recorded flip on screen, it makes a new flip of the story and the cards then show that one, so the URL and the cards never disagree.
- A flip or a search the visitor walks away from is never left half-shown: on the way back the card shows the recorded flip or the finished search.
- No dare copy: never "Dare a friend", "Dare someone back" or "Send this to a friend. Can they tell?" (RIS-32 overrides that line of `PLAN.md` 7.3). Receipts are for checking in another browser or on a phone.

## Accessibility Requirements

- Colour never carries meaning alone: a word or an icon goes with it (✕ tampered, ✓ honest, ⑂ your version, bold and underline for new words).
- Decorative icons are `aria-hidden`; controls have visible text or a label.
- Whole loop works with keyboard only, and with touch only.
- All text reaches the DOM through `textContent`.

## Exceptions / Intentional Violations

- The 1 px side padding on story words, and underline and border widths, are typographic, not spacing.
- The flipped story is plain text: only the honest story can be tapped.
- **Words inside a story are buttons with 32 px line boxes, not 48 px targets.** `PLAN.md` 7.3 asks for this: running text at 48 px per word would not read as a story. Line boxes never overlap.
- The brand badge reads "ONE BIT LIAR", the guess screen's question says "tampered" and "liar", and so do the reveal and the two landing buttons. How it works says "lie" and "caught", so it is never shown on a link screen. The accusation rule applies to verdicts; the badge is hidden on the link screens.
