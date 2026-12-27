# Launch post drafts

## Recommended: 2-tweet post (Free X account, simple & non-technical, tags Blood / `@anomalyco`)

**Tweet 1 (274 / 280)**

> built one bit liar in Blood (@anomalyco) + WASM (built on BitExact LLM & Verde)
>
> flip a single bit inside a small LLM and the story still comes out word-for-word identical—yet your browser tab catches the exact word & layer that changed
>
> try it live: https://blood.rishi.boo

**Tweet 2 (272 / 280)**

> why Blood? zero unsafe in the engine, built-in gguf + grammar packages, and one ~63 KB WASM build with 0 imports that gets the exact same hashes across Linux, ARM64, Mac, Chrome, Firefox & Safari
>
> small models only, runs side-by-side in your tab :)
> https://github.com/Shanmuud/blood-llm

---

Long-form `percylater`-style builder post first (Draft 0 — recommended), followed by three short <280-char thread options. Pick one; don't post all of them.

**Before posting:**
- The note link (`…/blob/main/paper/TECHNICAL-NOTE.md`) returns 404 until `paper/` is committed and pushed to `main`.
- Every hardware and browser claim is from CI run `52072741360` on `b27ec66` (all 13 jobs passed; see `TECHNICAL-NOTE.md` §9). If you push new engine code first, check CI again before posting.
- Phones are not tested yet. Don't say "works on your phone"; say "try it on your phone and tell me".

---

## Draft 0: `percylater`-style 5-tweet thread (Free X account, every tweet ≤ 262 chars, highlights what Blood brought in + tags `@anomalyco`)

**Tweet 1 (231 / 280)**

> built one bit liar — a deterministic LLM engine & 1-bit tamper detector in Blood (@anomalyco) + WASM (built on BitExact LLM & Verde)
>
> why? two machines running the same LLM almost never get the same numbers
>
> https://blood.rishi.boo

**Tweet 2 (257 / 280)**

> why Blood? zero `unsafe` in the engine core, built-in `gguf` + `grammar` packages, and one codebase compiling to native + ~63 KB gz WASM with 0 imports, 0 FMAs, 0 libm & 0 heap allocs/tok — and byte-identical .wasm rebuilds on x86-64, ARM64 Linux & Apple M1

**Tweet 3 (220 / 280)**

> • cross-device parity: runs unmodified GGUFs (260K, 15M, SmolLM2-135M) with identical SHA-256 hashes across Linux x86-64, ARM64 (Neoverse-V3), Apple M1, Chromium, Firefox, WebKit & real Safari 27.2 (28/28 browser hashes)

**Tweet 4 (262 / 280)**

> • stealth 1-bit flips: flipping 1 weight bit often leaves the story identical (after fixing a `rand % tot` bug: 6/100 → 100/100 unchanged on 260K)
>
> per-layer SHA-256 + binary search catches the word & layer in 10 comparisons (100/100 caught, 0 false accusations)

**Tweet 5 (247 / 280)**

> • Blood's own `grammar` pkg (0-import WASM, zero grammar code written) lifts SmolLM2-135M BFCL args 27 → 41/100 (97 valid, 56 wrong); BLiMP hits 78.96% (1,587/2,010)
>
> small models only, runs live side-by-side in your tab :)
> https://github.com/Shanmuud/blood-llm/blob/main/paper/TECHNICAL-NOTE.md

*(Note: verify Anomaly's exact X handle before posting — replace `@anomalyco` if their X handle differs from their GitHub org `anomalyco`.)*

---

## Draft 0b: Long-form single post (if ever using X Premium)

> built one bit liar, a deterministic LLM engine and 1-bit tamper detector from scratch in blood + wasm (built on BitExact LLM & Verde)
>
> why? because two computers running the exact same language model almost never get the exact same numbers. fused multiply-add instructions, OS math libraries, and sum order drift by a bit or two—so you normally can't tell whether an output really came from the claimed weights or if someone quietly altered them.
>
> obviously, that makes client-side verification impossible unless every single float operation is locked down bit for bit. hence this
>
> also the first time i worked with Blood (0.0.23) and deterministic WASM inference from scratch. compiled a ~63 KB gzipped freestanding engine: zero WASM imports, zero FMAs, zero libm, fixed reduction order, and zero heap allocations per decoded token (plus a disassembly gate that must catch planted FMA + expf controls on every build)
>
> on top of that, every token chains a SHA-256 hash after each transformer layer into a single receipt—so your browser tab can replay the model and verify every layer locally
>
> • cross-device bit identity: runs unmodified GGUFs (260K, 15M, SmolLM2-135M) with the exact same SHA-256 hashes across Linux x86-64, Linux ARM64 (Neoverse-V3), Apple M1, Chromium, Firefox, WebKit, and real Safari 27.2 (28/28 browser hashes, byte-identical WASM rebuilds)
>
> • stealth 1-bit flips & catching them: flipping 1 bit of 1 weight in memory often leaves the story word-for-word identical—after fixing a wild `rand % tot` sampler bug where a 1-unit shift rerolled every later word (6/100 → 100/100 unchanged on 260K with fixed-point scaling). a binary search over the layer hashes still pinpoints the exact first affected word & layer in 10 comparisons (100/100 effective flips caught on 260K and 15M, right layer every time, 0 false accusations in 104 honest checks)
>
> • verifiable evals & numbers: includes clickable in-tab re-runs on SmolLM2-135M—BLiMP hits 1,587/2,010 (78.96% vs 54.98% word-freq baseline) and Blood's grammar WASM module lifts 100 BFCL function-arg prompts from 27 → 41/100 right (97/100 valid JSON, though 56 of those 97 valid answers are still wrong)
>
> it only re-runs small models (not ChatGPT, doesn't prove truth or authorship), and everything runs live side-by-side right in your tab
>
> check it out :) https://blood.rishi.boo
> technical note: https://github.com/Shanmuud/blood-llm/blob/main/paper/TECHNICAL-NOTE.md

---

## Draft 1: direct post + short thread

**Post**

> I flipped one bit in a small language model's weights. The story it wrote came out word for word the same.
>
> Your browser tab re-runs the model, compares a SHA-256 per layer, and finds where the numbers split.
>
> Try to fool it: https://shanmuud.github.io/blood-llm/

**Reply 1**

> How: the engine is written in Blood and compiled to WASM with 0 imports, no FMA, no libm, and one fixed order for every float sum. Same hashes on Linux x86-64, Linux ARM64, macOS ARM64, and in Chromium, Firefox, WebKit and real Safari.

**Reply 2**

> Each layer's output is hashed into a chain, so after the first difference every later link differs. A binary search finds the split. In the demo: 462 links, found in 10 comparisons, first word affected "park", layer 4 of 5.

**Reply 3**

> What it doesn't do: it doesn't check whether a story is true, or who sent it. It re-runs small models (260K to 135M). Built on BitExact LLM and Verde. Full note with every number:
> https://github.com/Shanmuud/blood-llm/blob/main/paper/TECHNICAL-NOTE.md

---

## Draft 2: technical, "I built a thing"

**Post**

> Built a page where one flipped weight bit in an LLM leaves the text the same, and your tab still finds it.
>
> Bug on the way: my sampler used `rand % tot`. One bit moves tot by 1, the remainder jumps, every later word rerolls.
>
> https://shanmuud.github.io/blood-llm/

**Reply 1**

> Before the fix, text stayed the same in 6/100 sampled runs (260K model) and 2/100 (15M). Scaling instead of taking a remainder:
>
> r = ((rand >> 35) * tot) >> 29
>
> Now tot ± 1 moves r by at most 1. After: 100/100 on 260K, 80/100 on 15M.

**Reply 2**

> Then the hard part: the same bits everywhere. No FMA, no libm, 0 WASM imports, one sum order. A gate disassembles every build and must catch planted FMA and expf first.
>
> 0 fused ops in native builds on ARM64 Linux and Apple Silicon. 28/28 hashes in real Safari.

**Reply 3**

> Results: 100/100 effective flips caught on two models, right layer every time. 0 false accusations in 104 honest checks. 7,130 damaged links, 0 accepted.
>
> Not yet tested on real phones. Built on BitExact LLM and Verde. Write-up:
> https://github.com/Shanmuud/blood-llm/blob/main/paper/TECHNICAL-NOTE.md

---

## Draft 3: curiosity first

**Post**

> Two AI stories, word for word identical. One model has a single flipped bit.
>
> Tap the one you think was tampered with, then watch your own browser check: https://shanmuud.github.io/blood-llm/
>
> Then hide a lie in a story and send it to a friend. Their tab finds it. No server involved.

**Reply 1**

> It re-runs small models (260K to 135M parameters) bit for bit and compares a SHA-256 per layer. It doesn't check whether a story is true. Built on BitExact LLM and Verde. How it works:
> https://github.com/Shanmuud/blood-llm/blob/main/paper/TECHNICAL-NOTE.md
