# ONE BIT LIAR: agent guide

A web page that re-runs a small language model in the visitor's tab and finds a single flipped bit. **`PLAN.md` is the contract.** Read section 0, section 7.0 and your ticket first.

- **Stay in your files** (PLAN.md section 2). Need a change elsewhere? Comment `contract` on your ticket and stop.
- **New worktree:** `npm ci && npx playwright install chromium && bash script/test_fast`
- **Inner loop:** `./script/test_fast`. **Before finishing:** `./script/test`, then `prove_it signal done`. Never edit `.claude/prove_it/config.json` or bypass a hook.
- **Blood 0.0.23.** Read `.claude/skills/blood/SKILL.md` and `references/traps.md` before writing `.blood` code. Never run two builds of one package at once.
- **Never change a golden hash to make a test pass.** Stop and ask.
- **Never write `% tot` in the sampler**, `--export-memory` in `ld_flags`, or `innerHTML` anywhere.
- **Only the verdict `tamper_detected` may be shown as a lie.**
