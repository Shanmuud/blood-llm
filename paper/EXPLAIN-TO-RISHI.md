# One Bit Liar, explained from scratch

Rishi, this is for you. It explains how every part works, in order, with no jargon left unexplained, so you can answer any reply on X without looking anything up. Every number in here is one you can point to: a file in the repo, a test you can run, or a CI job. Where a number is only written in `PLAN.md` and was not re-run, I say so.

If you remember one sentence, make it this one: **a fork you declare is a story; a fork you hide is a lie.**

---

## 1. What happens when someone opens the page

1. Your browser downloads a 164 KB program (`onebitliar_simd.wasm`) and a 1.2 MB model (stories260K).
2. The program runs the model inside the tab. No server does any work.
3. The page shows two identical stories. One came from a model with **one flipped bit** in its weights.
4. The visitor taps the one they think is the liar. The tab re-runs both, compares fingerprints, and says where they part: *"First word affected: 'park', layer 4 of 5."*
5. They can fork the story (swap any word), then send a link to a friend, honest or with one hidden flipped bit. The friend's tab works out which.

---

## 2. How a quantized model runs inside Blood WASM

**What a GGUF file is.** A model is mostly big tables of numbers (weights). A GGUF file packs those tables with a header that says their names and shapes. "Q4_0" means each weight is stored in 4 bits: blocks of 32 weights share one scale number, and each weight is a small integer from −8 to 7. That is why the 135M model is a 92 MB file rather than about 540 MB of 32-bit floats.

**What Blood is.** A programming language that compiles to fast machine code and to WebAssembly (WASM). We wrote the engine in Blood 0.0.23: the model maths, the tokenizer, the hashing and the sampler.

**Freestanding, no libc.** Normal programs lean on the operating system's C library for memory, files and maths functions like `exp()`. Ours is built for `wasm32-unknown-unknown`: it imports **nothing**. You can check: `WebAssembly.Module.imports(module).length` is 0. Everything it needs, including `exp`, `ln` and `sqrt`, is compiled in from Blood's own standard library. That matters because a maths function borrowed from the browser or the OS might give a different last bit on a different machine.

**Which models are quantized.** Not all of them. The 260K model's weights are plain 32-bit floats (it's tiny, so there's no need to squeeze it). The 15M and 135M models are Q4_0, with 8-bit (Q8_0) tables for the word embeddings and the output layer. I checked this by reading every tensor's type back from the engine.

**Fixed-order maths, quantized models (15M, 135M).** For each weight matrix the engine:
- turns the incoming numbers into 8-bit integers in blocks of 32 (one scale per block);
- multiplies those by the 4-bit weights **as integers**. Integer multiply-and-add is exact, so every computer gets the same answer;
- turns each block's integer sum back into a float with one multiply by the two scales, and adds the blocks up in one fixed order.

**Fixed-order maths, float model (260K).** Plain float multiply-adds, but always the same way: four running sums side by side (one per SIMD lane), walked through the row in order, then those four added together in a fixed pattern. The scalar build does exactly the same arithmetic in the same order, so it gets the same bits.

Either way, every float addition happens in an order written into the code, the same on every machine and for every batch size. The test suite checks that feeding 1 token at a time and 8 at a time give identical hashes.

**Zero heap allocations per token.** All the memory a run needs is set up when the model opens. The engine counts its own allocations (`bl_allocs`), and the test asserts that the count does not move while it reads the prompt and writes 12 tokens. It also checks that opening a model *does* move the count, so we know the counter works. This matters for speed and because nothing outside the engine's control happens mid-run.

---

## 3. Why floating point normally drifts, and what we did about it

Computers store decimals as floats, and float maths rounds after every step. Usually the drift is invisible. For a hash it is fatal: a hash changes completely if one bit changes. Four things cause drift between machines:

1. **FMA (fused multiply-add).** Newer chips can do `a × b + c` in one instruction that rounds once. Doing it in two steps rounds twice. Different last bit. Compilers use FMA when the target chip has it, so an ARM phone and an x86 laptop can disagree. **Our rule: no FMA, ever.** A machine-code gate disassembles every build and counts fused instructions. It must find 0.
2. **libm.** The system maths library (`expf`, `logf`) is different code on Linux, macOS, Windows and inside each browser. **Our rule: no libm.** The gate checks for 0 libm symbols.
3. **Reduction order.** `(a + b) + c` is not always equal to `a + (b + c)` in floats. Threads or wider SIMD reorder sums. **Our rule: one fixed order**, single-threaded, no WebGPU.
4. **NaN bits.** "Not a number" values can carry junk bits that differ by chip. **Our rule:** check raw bits at five points per layer; if a NaN or infinity appears, stop with an error and hash nothing.

**The gate can't lie to us either.** A checker that always says "0 found" is useless. So the gate first compiles tiny test files that *do* contain FMA and *do* call `expf`, for Windows, Linux x86, Linux ARM, macOS and WASM. If it fails to spot any of those five, the whole gate fails. In the research version the WASM check could never fire: the disassembler printed relaxed-SIMD instructions as `<unknown>`, which the pattern never matched. Now `<unknown>` counts as a failure.

### The `% tot` bug (decision D1), and why it mattered so much

At temperature 0.8 the model doesn't always pick the top word; it rolls weighted dice among its top 8 choices. Our dice are integers: each choice gets an integer weight, `tot` is the sum, and a seeded random number picks a point inside `[0, tot)`.

The old code picked the point with a **remainder**: `random % tot`. The trouble: flip one bit in the model and some probability shifts a tiny amount, so `tot` might move from, say, 1,000,000 to 1,000,001. A remainder by a different number is a completely different number. So **every later word got re-rolled**, and the "stealth" lie changed the whole story. Before the fix, text stayed the same in only **6 of 100** sampled runs on 260K and **2 of 100** on 15M (`PLAN.md`, measured before the fix).

The fix **scales** instead: take the top 29 bits of the random number as a fraction between 0 and 1, and multiply by `tot`.

```
r = ((mix(seed ^ mix(depth)) >> 35) * tot) >> 29
```

If `tot` moves by 1, `r` moves by at most 1. The same seed lands on the same word unless it was sitting exactly on a boundary. After the fix, the full protocol test on `b27ec66` gives text unchanged in **100 of 100** effective flips on 260K and **80 of 100** on 15M (`PLAN.md` recorded 78 with a different set of flips). It's all integers: no float touches the dice roll after the weights are made. A comment in the code and a test both guard it, so nobody "simplifies" it back.

---

## 4. How the tab catches one flipped bit in 10 comparisons

### The fingerprint chain

SHA-256 turns any data into a 32-byte fingerprint. Change one bit of input and the fingerprint is unrecognisable.

The engine makes a **chain** of fingerprints as it writes:

- A **root** fingerprint of the recipe: model file hash, tokenizer hash, config hash, seed, temperature, prompt.
- For each token: start from the previous step's fingerprint plus this token and its position.
- After each layer: fingerprint (the previous link + a fingerprint of that layer's numbers).
- At the end of the step: fingerprint (last link + a fingerprint of the output scores). That's the **step hash**.

Each link contains the one before it, like a chain of padlocks. So once two runs differ at some link, **every link after it differs too**. Before the split: all equal. After: all different.

### The search

That "equal, then different forever" shape is what makes binary search work (Verde's idea). For the demo story there are 77 steps × 6 links = 462 links.

1. Check the very last link. Different? Then something changed somewhere.
2. Check the middle (230). Different: the split is in the first half.
3. Check 115. Equal: the split is between 116 and 230.
4. …keep halving…
10. Land on link 153 = step 25, layer index 3.

One check of the end plus 9 halvings = **10 comparisons**. The page shows the beam doing exactly those probes; they're stored in `recorded-demo.json`.

**Say it right:** "found in 10 comparisons". The tab has already re-run the whole story to get its own fingerprints. The search tells it *where* to look; it doesn't save the re-run.

### Why "first word affected" isn't always "the word they flipped"

The search finds the first step where the *hashed numbers* changed. The flip is always in one of a layer's seven weight matrices: a low bit of a float for 260K, a 4-bit weight for 15M. That's a very small change, and it doesn't have to move any hashed number on the step it's made. It can be lost to rounding, or it can meet an input that happens to be zero. Then it shows up on a later step, when the inputs are different.

(The test doesn't record which of those happened each time. It records how often the reported step is the exact flip step.) In the full test on `b27ec66`, the reported step was the exact flip step in **86 of 100** flips on 260K and **70 of 100** on 15M. The **layer** was right **100 of 100** times on both. That's why the page says "first word affected" and never "the word they attacked".

### The link

The friend doesn't get the whole chain; that would be over 17 KB for the demo story (77 steps × 7 hashes × 32 bytes). They get the **first 4 bytes** of each link, plus the first 16 bytes of the final hash, all packed into the URL fragment (after `#`, so it never reaches a server).

- The 4-byte pieces say **where** things split.
- The 16-byte final hash decides **whether** they split.

A forger could tamper with the 4-byte pieces to point at the wrong place, but can't turn a mismatch into a pass. Measured link sizes: about 1,891 characters for a 260K story, 1,863 for 15M, under 2,000 (Discord's message limit). The short fork link (`#f=`) is about 65–74 characters; it can say "honest or not" but not where.

---

## 5. KV-cache forking

When a model writes word 20, it reuses saved working data (keys and values, the "KV cache") from words 1 to 19 instead of recomputing them.

Our engine keeps that cache as a **tree**, not a line. Each token lives in a slot that remembers its parent, so the engine can grow several branches off one point.

The page uses that for the **word picker**. When you tap word 12, the engine runs the story up to word 11 once, looks at the model's top 8 candidates for the next word, and tries each one as a short branch off word 11 (up to 6 tokens, until the word ends), rewinding to the branch point between tries. Words 1 to 11 are computed once, not 8 times.

Once you pick a word, the forked story is **re-run from the start** with your declared swap. That's on purpose: it's exactly what your friend's tab will do to check it, so the fingerprints are made the same way on both ends.

A fork is written down as a pair: `[position, token]`. The link carries the list of forks. When the friend's tab replays it:
- at a declared position it uses the declared word;
- everywhere else it uses whatever the model would have chosen.

If the claimed story has a word the model didn't choose **and** the link didn't declare, that's a hidden forced word: `tamper_detected`, reason `forced_word`, at the exact step.

**That's the rule:** a fork you declare is a story; a fork you hide is a lie.

---

## 6. The eval receipts

These use the 135M chat model. They're in a drawer and load only when opened.

### BLiMP (grammar knowledge)

BLiMP is pairs of sentences that differ in one place, one grammatical and one not ("The cats *are* …" vs "The cats *is* …"). The model scores each sentence by adding up the log-probability of each token. If it scores the grammatical one higher, that pair counts as right.

- SmolLM2-135M: **1,587 of 2,010 (78.96%)**.
- A simple word-frequency baseline: **1,105 of 2,010 (54.98%)**.

The page ships 201 rows (3 per category, 67 categories) that anyone can re-run in their tab. The scores are stored as the exact 64-bit pattern of the float, written in hex, so "same result" means bit for bit, not "close enough". Each row has a fingerprint of everything that fed it.

### Function arguments (BFCL)

The model is given a request and a JSON schema, and must fill in the arguments. 100 items, drawn with a fixed seed from BFCL v3.

- **Model alone:** 27 of 100 right.
- **Model + grammar:** 41 right, 97 valid JSON. Blood's own grammar package, compiled to WASM, tells the engine which tokens are allowed next, so the model can't write broken JSON. (3 answers hit the 220-token cap before closing, so they're invalid.)
- **A dumb copy rule with no model at all:** 24 right.

**Why 46 became 41.** In the research, the grammar version scored 46 right and 100 valid. When we made the receipts, every schema is stored in canonical form: keys sorted alphabetically, then hashed, so anyone can check it. The grammar writes arguments in schema order, so now the model writes them alphabetically. Same engine, same module: BFCL's original key order gives 46/100; the sorted, hashed schema gives 41/97. We publish 41/97 because that's what the stored, checkable schema produces. My guess, not tested: the original order puts arguments in a natural order, and alphabetical order sometimes asks the model for a value before the thing that decides it.

**The caveats shown in the drawer, on purpose:**
- **56 of the 97 valid answers are wrong.** Valid JSON is guaranteed by construction; it is not the result.
- This is not an official BFCL score: a seeded sample, our own scorer.
- At picking a tool name, this small model loses to a bag-of-words rule: 75.0% vs 90.5% (from the research, as quoted in `PLAN.md`).

---

## 7. What's verified, where (so you never overclaim)

| Claim | Evidence |
|---|---|
| 0 false accusations, 104 honest checks | `tests/verify_protocol.mjs`, full run on `b27ec66` (Windows x86-64, where the counts come from); the same suite passed in CI on Linux x86-64, Linux ARM64 and macOS-15 |
| 100/100 effective flips caught, 260K and 15M; right layer 100/100 | same |
| 3,130 truncated + 4,000 mutated links, 0 accepted | same |
| All 15 verdict rows behave; only `tamper_detected` accuses | same |
| WASM files byte-identical when rebuilt | CI on Linux x86-64 (AMD EPYC 7763), Linux ARM64 (Neoverse-V3; Neoverse-N2 in an earlier run) and macOS-15 arm64 (Apple M1, virtual) |
| 0 fused ops, 0 libm, native ELF and Mach-O | gate output in those same CI jobs; Windows PE from the local build (`PLAN.md` §3.6) |
| 28/28 hashes in browsers | Chromium, Firefox and WebKit on Linux x86-64, Linux ARM64 and macOS-15; **real Safari 27.2** on macOS-15 |

"CI" means GitHub Actions run `52072741360` on `b27ec66`: **all 13 jobs passed** (3 engine jobs running the whole `script/test`, 10 browser jobs). Earlier runs on `main` had cancelled macOS jobs and a UI timing test that failed on macOS Chromium and Firefox, so if someone digs through the history, that's what they'll find. The safe sentence is: *"Same hashes on Linux x86-64, Linux ARM64, macOS ARM64, and in Chromium, Firefox, WebKit and real Safari, in CI."*

**Not tested yet, say so:** a real iPhone, a real Android phone, and a full link sent through a chat app. Those are launch-gate items.

---

## 8. Eight hard questions, with honest answers

**1. "Isn't this just running a toy 260K model?"**
The 260K model is the instant default because it's 1.2 MB and ships with the page. The same engine runs the 15M story model and SmolLM2-135M, a real chat model, and all three give identical golden hashes native vs WASM in CI. Be precise about coverage, though: the 100-flip test runs on 260K and 15M; 135M is in the honest-link and golden-hash checks (SIMD build only) but not in the 100-flip test or the 28 browser hashes. The point isn't the model's quality; it's that the replay is bit-exact, so one flipped bit shows. Bigger models need the same discipline, just more compute.

**2. "Why not WebGPU?"**
GPUs make no promise about the order of float additions, often use FMA, and differ between vendors and drivers. Getting the same bits on an iPhone GPU and an NVIDIA card isn't something we could promise. CPU WASM with no FMA, no libm and a fixed sum order is something we can check, with a gate that fails if it's wrong. The 135M model does run on the CPU in a tab (the browser test loads it, writes a story and verifies it); the strip on the page shows how fast on your machine.

**3. "Can't a liar just forge an unknown engine_id?"**
Yes, and it gets them nothing. The engine id isn't in the hash. If the numbers match, the link is `verified` whatever id it claims. If they don't match and the id is one we never released, the verdict is *"made with an engine we don't know, we can't judge it"*. That isn't green. A liar can trade "caught" for "can't judge"; they can never get "honest". We chose that on purpose: it's better than ever accusing someone who used an engine we don't know.

**4. "Doesn't WASM already guarantee determinism?"**
Mostly, not fully. Core WASM float ops are well defined, but: relaxed-SIMD instructions are allowed to differ by machine (that's what "relaxed" means); NaN bit patterns can vary; and anything imported from JavaScript or the OS, like `Math.exp`, is outside the spec. So we use no relaxed SIMD, no imports, our own `exp` and `ln`, and a NaN check, and we test with real browsers on real chips rather than trusting the spec.

**5. "Why Blood instead of Rust or C?"**
Rust or C could do this too. Blood let us write one source, with explicit SIMD types, that builds both the browser module and a native program we compare it against. Its standard library also has its own `exp`, `ln` and SHA-256, so nothing comes from libm or the browser. The gate doesn't trust the language either way: it reads the machine code and counts. Credit where due: `elberacasa/llama.blood` is another Blood engine that was also bit-identical in our x86 test.

**6. "Does this prove the model isn't lying factually?"**
No, and the page says so. A match means *this exact text came from this exact model, prompt and seed*. The model can still say something false. The "liar" in the name is about tampering with the model or hiding an edit, not about facts. It also doesn't say who sent the link; there are no signatures.

**7. "What about 15M and 135M speed and link length?"**
Speed: I don't have a measured tokens-per-second figure to quote. The page's telemetry strip measures it live in your own tab, so point people there. Size: 15M is 19 MB, 135M is 92 MB, each downloaded only after a click that shows the size, then cached. Links: about 1,891 characters for a 260K story with per-layer detail, 1,863 for 15M. For 135M (30 layers) the per-layer link would be over the 4,000-character limit, so it falls back to per-step detail: 674 characters in our test with a chat prompt. Then the verdict names the word but not the layer. The short `#f=` link is about 151 characters for a 135M chat prompt.

**8. "Didn't BitExact LLM and Verde already do this?"**
Yes, the ideas came first there, and the page credits both. BitExact LLM (arXiv 2612.14014) did receipts and layer search first. Verde (arXiv 2502.19405) is where the binary-search idea comes from. What this project adds is packaging: a page where a stranger flips one bit, sees the story stay the same, sends a link, and a friend's browser tab finds the flip, with the anti-false-accusation table and cross-browser checks behind it. Say "built on", never "first".

---

## Words to use and avoid

| Say | Don't say |
|---|---|
| "First word affected" | "the word they attacked" |
| "Found in 10 comparisons" | "10 checks instead of a full run" |
| "Re-runs small models in your tab" | "audits ChatGPT", "proves the answer is true", "proves who wrote it" |
| "Built on BitExact LLM and Verde" | "first", "fastest", "smallest" |
| "Numbers don't match the model this link names" | "your friend is lying", unless the verdict is exactly `tamper_detected` |
