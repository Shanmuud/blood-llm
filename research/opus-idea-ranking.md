# BLOOD-LLM: multi-axis ranking and final pick

> Claude Opus 5.6, 2026-12-26. Inputs: `blood-llm-consolidated-v2.md` ("v2") and `blood-llm-hard-review.md`, both read in full.
> Tags: **[M]** measured in v2 · **[N]** measured by me today · **[E]** estimate · **[X]** not done. Scores are my judgement; the totals are computed.

## 0. The decision

**Build HYBRID (catch the lie + fork a word). Ship it as `ONE BIT LIAR`.**

- It scores **7.95**, against 7.50 for WITNESS alone, and wins 6 of 7 weightings.
- It loses one: if shipping safely is all that matters, **FORK** wins. HYBRID is the second-riskiest build, after EVAL among the live ideas.
- The order of work covers that risk. PR 2 is WITNESS, complete and shippable. PR 3 adds the fork. If PR 3 fails, we still have the runner-up.
- **I found a new launch blocker.** As designed, the page can call an honest friend a liar (section 4.3). It is cheap to fix now and very costly after launch.

## 1. Ranking matrix

| Rank | Contender | 1 Unique | 2 Fun in 2 s | 3 Depth | 4 Real use | 5 Viral | 6 Proof today | 7 Safe to ship | **Weighted** |
|---|---|---|---|---|---|---|---|---|---|
| | *Weight* | *20%* | *20%* | *15%* | *15%* | *10%* | *10%* | *10%* | |
| **1** | **HYBRID** | 8 | 8 | 9 | 8 | 9 | 7 | 6 | **7.95** |
| 2 | WITNESS | 7 | 7 | 9 | 7 | 8 | 8 | 7 | **7.50** |
| 3 | FORK | 6 | 9 | 7 | 4 | 7 | 8 | 8 | **6.95** |
| 4 | EVAL | 8 | 5 | 7 | 8 | 4 | 8 | 5 | **6.55** |
| 5 | STEER | 2 | 3 | 5 | 2 | 4 | 1 | 1 | **2.65** |

**Why these weights.** Rishi asked for something nobody has done, and for something simple and fun, so those two lead. Depth and real use come next because he named both. The last three decide how well the idea lands, not whether it is the right idea.

### Why each score

**Axis 1, nobody has done this.** No idea gets above 8: "none found" on one day is not "none exists".
- HYBRID 8: v2 found no project where a visitor's tab re-runs a public model, checks someone else's answer bit for bit, names the first changed word and layer, and replays forks from a link. The extra point over WITNESS is for the replay link alone. Without it HYBRID scores 7.75 and still wins.
- WITNESS 7: BitExact LLM already has receipts, layer search and a tamper button. Its page does not run the model.
- FORK 6: story branching is common. Only the exact replay is new, and a visitor cannot see it.
- EVAL 8: no site found that recomputes its scores in the reader's tab.
- STEER 2: LensLapse already has the in-browser logit lens.
- The other neighbours: `elberacasa/llama.blood` is also bit-identical in v2's test but has no receipts or replay. For `siaf/llm-wasm`, `wllama` and `WebLLM`, v2 found no receipts and no replay links.

**Axis 2, simple and fun.**
- FORK 9: click a word and the world changes. No explanation needed.
- HYBRID 8: loses a point because two verbs are harder to grasp than one.
- WITNESS 7: a strong hook, but the page nearly always wins, so there is little suspense after round one.
- EVAL 5: a scoreboard is not a toy.
- STEER 3: the one recipe tried printed `'s!'!'!'!'!`.

**Axis 3, depth.** HYBRID and WITNESS 9: zero imports, in-Blood SHA-256 chains, a machine-code gate with positive controls. FORK 7: a tidy shared-history tree. EVAL 7: careful method on the same engine. STEER 5: known technique. No 10, because the core is about 1,000 lines running small models.

**Axis 4, real use and evals.** Nobody scores above 8, because re-running only works for models that fit in a tab.
- EVAL 8 and HYBRID 8: re-runnable scores, and replayable runs with a named point of failure.
- WITNESS 7: the audit without the replay link.
- FORK 4: a plain-text link shows the same story.
- **No idea here demolishes a benchmark.** 78.96% on BLiMP beats a word-frequency baseline (54.98%), not bigger models **[M]**. The honest claim is "a score you can re-run", not "a score that wins".

**Axis 5, shareable.** HYBRID 9: two identical stories, one is a lie, plus a link that dares a friend. WITNESS 8: same video, weaker link. FORK 7: a good link, but the video looks like any story tool. EVAL and STEER 4.

**Axis 6, proof today.** WITNESS, FORK and EVAL 8: all measured on x86-64, none on real ARM64, Safari or a phone. HYBRID 7: the page that joins them and the link that names the layer are not built. STEER 1: failed 0 of 5.

**Axis 7, safe to ship.** FORK 8: smallest scope. WITNESS 7: needs the fix in 4.3. HYBRID 6: more screens, a longer link and two hash paths that must agree. EVAL 5: a 92 MB model, about 160 MB of memory and a 444 KB grammar module. STEER 1.

### What the evidence does and does not cover

| Number in the brief | What it really measured |
|---|---|
| 13,502-step determinism | Two small models: native, SIMD and no-SIMD builds. The browser run was separate: 1,132 steps in each of four browsers |
| 100 of 100 lies caught | 15M model, lowest bit of one 4-bit weight, flipped **before** the answer. Text unchanged in 99. Flipped mid-answer: 97 of 100 |
| 66-character link | 15M story. It can say *differs*, not *where*. The chat model needs 151 characters |
| 78.96% BLiMP | 2,010 pairs, 135M Q4_0. fp32 scored 79.85% |
| 27 → 46 of 100 | Function arguments, own scorer. A no-model rule scores 24; 54 are still wrong |
| 60 tok/s | 135M Q4_0 in Node, one thread, receipts off |

## 2. Sensitivity: who wins if you care about something else?

Weights are in axis order 1 to 7, in percent.

| Priority | Weights | HYBRID | WITNESS | FORK | EVAL | STEER | Winner |
|---|---|---|---|---|---|---|---|
| Balanced Rishi criteria | 20/20/15/15/10/10/10 | **7.95** | 7.50 | 6.95 | 6.55 | 2.65 | HYBRID |
| Pure Twitter virality | 10/35/5/0/45/0/5 | **8.40** | 7.55 | 7.65 | 4.95 | 3.35 | HYBRID |
| Real-world product | 10/5/5/45/0/20/15 | **7.55** | 7.30 | 6.00 | 7.35 | 1.85 | HYBRID, narrowly over EVAL |
| HN technical depth | 20/0/40/10/5/25/0 | **8.20** | 8.10 | 6.75 | 7.40 | 3.05 | HYBRID, near tie with WITNESS |
| "Nobody has done it" | 60/10/10/5/5/5/5 | **8.00** | 7.30 | 6.55 | 7.25 | 2.40 | HYBRID |
| Equal weights | 1 each | **7.86** | 7.57 | 7.00 | 6.43 | 2.57 | HYBRID |
| **Ship-safe** | 0/20/0/0/0/40/40 | 6.80 | 7.40 | **8.20** | 6.20 | 1.40 | **FORK** |

**How fragile is the win?** 100,000 random draws each:

| Test | HYBRID wins | WITNESS | FORK | EVAL |
|---|---|---|---|---|
| Balanced weights, every score moved by −1, 0 or +1 | **81.9%** | 17.3% | 0.7% | 0% |
| Random weights, my scores | **76.5%** | 14.0% | 9.3% | 0.2% |
| Random weights, scores moved too | **59.7%** | 26.7% | 11.3% | 2.2% |

The real contest is HYBRID against WITNESS. HYBRID wins whenever axes 1, 2, 4 and 5 together outweigh axes 6 and 7. WITNESS sits inside HYBRID, so a wrong call costs one PR, not the project.

## 3. Critique of each contender

### 1. HYBRID: build it
- **Strength:** each half fixes the other. Forking gives people something worth sending; checking gives the link a reason to exist.
- **The idea that joins them:** *a fork you declare is a story. A fork you hide is a lie.* One rule explains both buttons.
- **Fatal flaw if done badly:** it becomes two apps on one page. Section 4.2 shows one verb at a time to prevent that.
- **Correction to v2's kill rule:** v2 says to ship the surviving half if one fails. That works for a *taste* failure. It does not work for a *hash* failure: if ARM64 or Safari gives different bits, both halves break, because both rely on exact replay.

### 2. WITNESS: the fallback, and PR 2
- **Strength:** "same words, still a lie" is the best single moment in the project.
- **Fatal flaw alone:** the page nearly always wins, so you play once. The trick is also closest to BitExact LLM.
- **Borrow:** everything. **Do not oversell the search.** The tab has already re-run the whole story before it compares anything. Binary search saves comparisons, not computing. Say "found in 10 comparisons", never "10 checks instead of a full run".

### 3. FORK: the fun
- **Strength:** the most tactile idea, and the safest to ship.
- **Fatal flaw alone:** the exact replay, its only new part, is invisible. A sceptic says "just send the text".
- **Borrow:** click-a-word, the top-8 choices, the short link.

### 4. EVAL: the serious use, kept in a drawer
- **Strength:** nearly wins the product weighting, and has the clearest gap.
- **Fatal flaw alone:** nobody plays with a table for 60 seconds, and the first row needs a 92 MB download.
- **Borrow two things only:** *guess before the machine does*, which gives WITNESS its missing suspense for almost no code; and one re-runnable BLiMP drawer in PR 4.

### 5. STEER: dead
- **Strength:** a slider is a lovely control, had it worked.
- **Fatal flaw:** 0 of 5 topics passed a rule set in advance.
- **Borrow:** nothing. Delete its code in PR 1.

## 4. Locked winner

### 4.1 Name and hook

# ONE BIT LIAR

> **Flip one bit in an AI and its story can read the same, but your browser tab re-runs it and catches the lie.**

107 characters, and true of what v2 measured. The repo folder stays `blood-llm`.

- **Why this name:** it says what happens, and it reads as a character you want to catch. I found no product with it in one web search, on GitHub or on npm **[N]**. That is not a trademark check.
- **Rejected:** *Forked Tongue*, a better pun covering both verbs, but an AI language tutor already uses it.
- **One risk:** "one bit" may suggest 1-bit models such as BitNet. The hook clears that up.

### 4.2 The core loop: one question, then one tap, then one link

v2 opens with a toolbar of two buttons. I would open with a question, because a question needs no instructions. **This is a design change, untested.** PR 2's five-person test decides it, with v2's layout as the fallback.

1. **Guess (0–2 s).** Two identical stories, side by side. *"One of these AIs was tampered with. Tap the liar."* This round is recorded, says so, and needs no network.
2. **Catch (2–10 s).** You guess. A beam halves its way to one word and one layer. *"Same words. Different AI. First word affected: 'park', layer 4."*
3. **Fork (10–40 s).** The honest story stays. Tap any word, pick another, and a second timeline grows. This is live.
4. **Dare (40–60 s).** Copy a link, either honest or with one hidden lie. Your friend lands on step 1 with your story: *"Is this one honest?"* Their tab finds out.

```
┌───────────────────────────────────────────────────────────┐
│   One of these AIs was tampered with. Tap the liar.       │
│  ┌──────────────────────────┐ ┌──────────────────────────┐│
│  │ Once upon a time, a      │ │ Once upon a time, a      ││
│  │ little boy named Tim…    │ │ little boy named Tim…    ││
│  └──────────────────────────┘ └──────────────────────────┘│
│  recorded round · live engine loading                     │
└───────────────────────────────────────────────────────────┘
```

- **The 10-second muted video:** identical stories → a tap on the wrong one → the beam lands on one word → "Same words. Different AI." → link copied.
- **Flip the bit mid-story, not before it.** A flip made before the run usually shows up at the very first token, so the beam would keep naming the same word (the layer still varies). Mid-answer flips move it around. On the 15M model v2 caught 97 of 100, 94 with unchanged text, and named the right layer in all 97. The named word was the exact moment of sabotage in only 63, so the page must say "first word affected" **[M]**. Those runs were in Node; the in-browser 40-of-40 test used flips made before the answer, so PR 2 must confirm this in a tab.
- **If a flip changes nothing:** say *"Your change never touched this answer"*. Both lights stay green, and that is correct: the file was hashed when it loaded, the flip happened later in memory, and no number in the answer moved. This is a real outcome (3 of 100 mid-answer flips on the 15M model), not a bug to hide. The model-file light catches a doctored *file*, not a flip in memory.

### 4.3 New blocker: honest links can look like lies

I rebuilt the engine from v2's Appendix B. The `.wasm` came out byte-identical to v2's (`56ddd7116c66b48d`), which confirms that claim independently. Then I ran honest 40-token stories on the 260K model in Node. **[N]**

| Two honest runs | Same words | Same final hash |
|---|---|---|
| Same build, run twice (control) | yes | yes |
| Two builds, engine hash set to zero, as in v2's tests (control) | yes | yes |
| Same build; prompt scores for the last token only, or for every token | yes | **no** |
| Two builds, with the real engine hash included as v2 section 5.1 specifies | yes | **no** |

The arithmetic is fine. The *receipt format* is missing two decisions:

- **Scoring mode is not recorded.** v2's fork link uses one mode and its lie trace uses the other. HYBRID joins them, so it hits this directly.
- **Any new engine build breaks every old link**, and so does falling back to the no-SIMD build on an older browser.

**Rule for `PLAN.md`: a different engine must never be shown as a lie.**
**Suggested fix, to be tested in PR 1:** use one fixed scoring mode for all receipts; check a link against the engine hash it *claims*; show engine identity as a separate notice ("made with an older engine"); keep golden links as regression tests.

### 4.4 Top 3 real uses

1. **"Did this build change the model?" for people who ship inference engines.** Compare a new compiler, kernel or platform against golden hashes, and get the first step and layer that moved instead of "the output looks odd". *Today:* works on x86-64. *Needs:* real ARM64 in CI.
2. **Eval scores a reader can re-run.** A paper or model card links to a row; the reader's tab recomputes it. WASM and native gave identical scores on 202 of 202 sentences **[M]**. *Needs:* the PR 4 drawer. If PR 4 is cut, launch with the other two uses.
3. **Bug reports that replay exactly.** A link holds the prompt, seed, temperature and every forced choice, so a colleague sees the same failure and can fork just before it. Useful for debugging small on-device models and agent steps. *Today:* the link replays across four browsers and native x86-64 **[M]**. *Needs:* tool calls and outside data are not captured.

**Not on the list: air-gapped extraction.** The page can run offline, but 54 of 100 answers were valid and wrong. Do not market it.

**The limit on all three:** the checker must re-run the whole model, so this fits small, local models. It cannot audit GPT or Claude, proves nothing about *truth*, and without signatures cannot say *who* ran it.

## 5. Scope: what we cut

| Cut | Why |
|---|---|
| Steering and logit lens | Failed its rule; LensLapse was first |
| "Swap in a cheaper model" trick | Needs the 92 MB and 145 MB files. Launch with three lies: flip a bit, force a word, edit the prompt |
| Any claim of "first", "fastest", "smallest" or "beats bigger models" | v2 disproves or cannot support each one |
| Ternary (TL1) kernel, BitNet, threads, WebGPU | Not needed for the story |
| Signatures, two-party disputes, accounts, leaderboards, streaks, a server | A static page is enough |
| Chat on the first screen | The 135M model loads only on request, in PR 4 |
| Function-calling demo | First thing to drop from PR 4. BLiMP stays |

### The 5 reviewer guardrails, all adopted

| # | Guardrail | PR | Done when |
|---|---|---|---|
| G1 | `sample()` must not divide by zero: return the top token if the total is 0, and make `bl_choose` return `E_ARG` for a node with no scores | 1 | Choosing on an unscored node returns `E_ARG`, not a trap |
| G2 | `open()` checks that every layer's `attn_norm` and `ffn_norm` tensor is F32 | 1 | A file with a quantized norm returns `E_TENSOR` |
| G3 | Fix `bl_poke`: rebuild the scale, or allow only weight bytes and correct the comment. Delete `bl_steer` and its buffers now, not in PR 4 | 1 | Poking a scale byte changes the run or is refused; no `bl_steer` export |
| G4 | `script/gate` covers Mach-O, ELF and COFF. Safari and ARM64 WebKit setup problems must never hide a real hash failure | 1 | "Could not run" and "hash differs" are separate, and both block launch |
| G5 | Tokenizer in Blood (PR 2). Test the ~3,900-character link in Chrome, Firefox and real Safari (PR 3). Grammar and schema hashes in the receipt before any grammar row ships (PR 4) | 2–4 | Each lands with its PR |

### 3 more from this ranking

| # | Guardrail | PR | Done when |
|---|---|---|---|
| R1 | No false accusations: the fix in 4.3 | 1 | Honest links pass across SIMD, no-SIMD and size builds, and across an engine upgrade |
| R2 | A *word* is not a *token*. My 40-token run on the 260K model was 15 words **[N]**. Group tokens into words and fork at the first one | 3 | No click lands mid-word |
| R3 | Check the licence before hosting the 260K file ourselves. `karpathy/tinyllamas` is marked MIT; I could not confirm the `ggml-org/models` copy v2 downloads | 2 | Licence noted in the repo |

### Build order and stop rules

| PR | Ships | Stop if |
|---|---|---|
| **1** | Engine, gate, CI, golden hashes, G1–G4, R1 | Any hash differs on real ARM64 or Safari and is not fixed in two days. Then label it x86-64 only or do not launch |
| **2** | **Guess and Catch**, recorded round, 260K then 15M, Blood tokenizer | Fewer than 4 of 5 testers can say what happened after one round |
| **3** | **Fork and Dare**, short link, long link | A link fails in any CI browser, or testers do not fork twice unprompted. Then launch PR 2 alone |
| **4** | BLiMP drawer, 135M on request | Time runs short. Cut this first |

**If the long link fails:** send one hash per step instead of one per layer. That is about 480 characters and names the word but not the layer **[E]**.

**Before any launch post:** one real iPhone and one real Android phone must match the golden hashes, and the page must credit BitExact LLM and `elberacasa/llama.blood` by name.

## 6. What would change my mind

- **Real ARM64 or Safari differs and cannot be fixed:** the "send it to a friend" promise is gone. Rethink the launch, not just the label.
- **Testers love forking and shrug at catching:** make Fork the opening screen and keep the lie as a surprise.
- **Someone ships in-tab re-running first:** axis 1 falls for HYBRID and WITNESS, and EVAL becomes the better lead.
