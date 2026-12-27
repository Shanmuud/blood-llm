# One Bit Liar: bit-exact replay of small language models in a browser tab

*Engineering note for `Shanmuud/blood-llm` at commit `b27ec66`. Live page: <https://shanmuud.github.io/blood-llm/> · device check: <https://shanmuud.github.io/blood-llm/parity.html>*

Every number below comes from a file in the repository, from a test run on `b27ec66`, or from a named GitHub Actions job. Where a figure is quoted from `PLAN.md` rather than re-run, the note says so.

---

## 1. The claim, and what it is not

A small language model runs in your browser tab. Flip **one bit** in its weights and the story it writes can read word for word the same. Your tab re-runs the model, compares a SHA-256 chain hash by hash, and finds the first word affected and the layer, in about ten comparisons.

The rule behind every screen: **a fork you declare is a story; a fork you hide is a lie.**

What a matching result means, and what it does not:

| It shows | It does not show |
|---|---|
| This exact token sequence came from this exact model file, prompt, seed and temperature, under this engine | That the story is true |
| Every declared fork (a word swapped by hand) is accounted for | Who ran the model or sent the link. There are no signatures |
| A hidden forced word or a changed weight leaves numbers your tab can see | Anything about hosted models. It re-runs **small** models only (260K, 15M, 135M parameters) |

---

## 2. Architecture

```
                    ┌──────────────── one browser tab ─────────────────┐
 recipe (link) ───▶ │ app.js ──▶ worker-engine.js ──▶ onebitliar_*.wasm │
 #f= / #r=          │   ▲            (generators,      Blood 0.0.23,    │
                    │   │             cancel, IDB)     0 imports        │
                    │   └── bisector.js / receipt.js (pure JS, no maths │
                    │        on model values: compare bytes, decode)   │
                    └───────────────────────────────────────────────────┘
 model.gguf (pinned by SHA-256) ──▶ bl_append (hashes while copying) ──▶ bl_open
```

- **Engine.** Written in Blood 0.0.23 (`eng/src/core.blood`, 824 lines; tokenizer 342; ABI wrappers 238). Freestanding `wasm32-unknown-unknown` with **0 imports**: no WASI, no libc, no JavaScript maths. JavaScript never does arithmetic on model values; it moves bytes and compares hashes.
- **Two builds**, so any browser can check:

| File | Raw | gzip (PLAN §3.1) | SHA-256 | Engine id |
|---|---|---|---|---|
| `onebitliar_simd.wasm` | 164,139 B | 63,258 B | `aedfe73dc226…d515` | `aedfe73d` |
| `onebitliar_scalar.wasm` | 169,426 B | 62,997 B | `025d550b3baf…fb96` | `025d550b` |

  The gzip figures depend on compressor and level: `gzip -9` here gives 63,269 B and 63,008 B. The page picks a build with `WebAssembly.validate` on a tiny SIMD module, not by user-agent.

- **Models** (all pinned by commit and SHA-256 in `web/wasm/manifest.json`):

| id | Model | File | Layers | Vocab | Ctx | Default answer |
|---|---|---|---|---|---|---|
| 1 | stories260K (`karpathy/tinyllamas`) | 1,185,376 B, self-hosted | 5 | 512 | 2048 | 48 tokens |
| 2 | stories15M q4_0 | 19,077,344 B | 6 | 32,000 | 128 | 40 tokens |
| 3 | SmolLM2-135M-Instruct Q4_0 | 91,893,088 B | 30 | 49,152 | 8192 | 40 tokens |

  The 15M and 135M files download only after a press on a button that states the size, and are kept in IndexedDB keyed by their SHA-256.

---

## 3. Making floating point repeatable

Bit-exact replay across CPUs and browsers fails for four ordinary reasons. Each has one rule in the engine (`PLAN.md` §3.3):

| Source of drift | What goes wrong | Rule in the engine |
|---|---|---|
| **Fused multiply-add** | `a*b+c` rounded once (FMA) or twice (mul then add) gives different bits. Compilers fuse when the target allows it | No FMA, no relaxed SIMD. A machine-code gate (§8) rejects any fused opcode |
| **System maths library** | `expf`, `logf`, `sinf` differ between glibc, macOS libm, MSVC and browser engines | No `libm`. `exp`, `ln`, `sqrt` come from Blood's own `std`, compiled into the module. The gate checks for 0 libm symbols |
| **Reduction order** | Float addition is not associative. Threads, batch size or SIMD width change the order | Every float sum has one fixed order. One token and eight tokens run the same code: batches of 1 and 8 give identical hashes (tested on SIMD and scalar for 260K and 15M, SIMD for 135M) |
| **NaN payloads** | NaN bit patterns are not portable | `nonfinite()` checks raw bits at five points per layer and at the output. A NaN or infinity returns `E_NAN` (−5) and nothing is hashed |

The weight formats differ by model, and so do the kernels (types read back with `bl_tensor`):

| Model | Layer matrices | Embedding / output | Kernel |
|---|---|---|---|
| 260K | F32 | F32 | `gemv_f32`: float dot products, four SIMD lanes, then one fixed reduction |
| 15M | Q4_0 | Q4_0 / Q8_0 | integer block dot products (below) |
| 135M | Q4_0 (some `ffn_down` Q4_1) | Q8_0 / Q8_0 | integer block dot products |

For the quantized models the matrix products avoid float accumulation inside a block. Activations are quantized to int8 in blocks of 32 (`quant()`, clamped to [−127, 127], a block with scale below `1.17549435e-38` becomes zero). Q4_0 weights are unpacked to `i16` and multiplied with `i16x16.madd`, which is exact integer arithmetic. Only the per-block float `scale_w × scale_x × int_sum` is accumulated, in fixed order:

```rust
// eng/src/core.blood, gemv_q4_0 (inner loop, abridged)
let p = i16x16.madd(widen_u8(raw & 15) - 8, widen_i8(x[0..16]))    // exact
let q = i16x16.madd(widen_u8(raw >> 4) - 8, widen_i8(x[16..32]))   // exact
acc = acc + i32x4.to_f32(fold(p, q)) * f32x4.splat(sw[b] * sx[b]) // fixed order
...
y[r] = f32x4.reduce_add(acc)
```

**Allocation.** `bl_allocs` counts heap allocations. `tests/verify_engine.mjs` asserts the count does not move while scoring the prompt and decoding 12 tokens, for each model and build it tests (SIMD and scalar for 260K and 15M, SIMD for 135M), and asserts, as a control, that opening a model *is* counted.

Ties go to the lowest token id, so no choice depends on scan order.

---

## 4. The receipt: a SHA-256 chain per token, per layer

All integers are little-endian `u32`. The engine builds the root itself; the page never assembles commitment bytes.

```
root      = SHA256("OBL/R/1\0" ‖ receipt_version=1 ‖ wasm_abi=1 ‖ scoring_mode=2
                   ‖ gguf_sha256 ‖ tokenizer_sha256 ‖ config_sha256
                   ‖ seed ‖ temp_centi ‖ prompt_len ‖ prompt_ids)

per token t at position p:
  link[0]   = SHA256(prev_step_hash or root ‖ t ‖ p)
  link[l+1] = SHA256(link[l] ‖ SHA256(hidden state after layer l))      l = 0 … L−1
  step_hash = SHA256(link[L] ‖ SHA256(output logits))
```

Each step therefore stores `L + 2` hashes of 32 bytes. Because every link includes the one before it, **once two traces differ they differ at every later link**. That monotone property is what makes binary search valid.

Deliberately **not** in the root: the WASM file hash (so SIMD, scalar and native builds give the same receipt), the forks (checked by replay), and the tamper description (if it were hashed in, the search would always point at step 0).

### 4.1 On the wire

A link is `#f=` (fork: says *whether*) or `#r=` (trace: says *where*), then base64url without padding:

```
 0      1     2   3    4     5..8        varints                  trace only                          16 B          4 B
┌────┬──────┬───┬────┬─────┬─────────┬──────────────────────┬────┬───┬──────────┬────────────────┬──────────────┬────────┐
│ver │ kind │abi│mode│model│engine id│seed temp nP ids… nG  │det │ L │ gen ids… │ 4 B per link   │ final[0..16] │ CRC-32 │
│ =1 │ 1/2  │   │ =2 │  id │ 4 bytes │nForks (pos,tok)…     │0/1 │   │          │                │              │        │
└────┴──────┴───┴────┴─────┴─────────┴──────────────────────┴────┴───┴──────────┴────────────────┴──────────────┴────────┘
```

At detail 1 the trace keeps `L + 1` links per step (`link[1..L]` and the step hash; `link[0]` is dropped because it adds no layer information). At detail 0 it keeps only the step hash. Byte 0 is always the version and the last four bytes are always the CRC, so a cut link reads as *damaged* and a newer link reads as *newer*; neither can read as a lie.

Four-byte link prefixes only say **where**. The 16-byte final hash decides **whether**. A forged trace can point at the wrong place; it cannot turn a lie into a pass.

Measured link lengths (`tests/verify_protocol.mjs`, full run, `b27ec66`, Windows x86-64):

| Model | `#r=` | `#f=` (longest seed) |
|---|---|---|
| 260K | 1,891 chars (per layer) | 66 |
| 15M | 1,863 chars (per layer) | 66 |
| 135M, chat-wrapped prompt | 674 chars (per step; per layer would exceed the 4,000 limit) | 151 |

`PLAN.md` §4.4 lists `#f=` at 65–74 characters for 260K and 15M with zero to two forks, and 397 for the 135M per-step trace with a plain prompt. Default lengths keep a full trace link under 2,000 characters.

---

## 5. Finding one bit in ten comparisons

The tab replays the recipe, forced along the claimed tokens, and gets its own trace. `bisector.js` then compares four-byte prefixes:

```js
// web/js/bisector.js
let lo = 0, hi = n - 1                         // n = steps × (L + 1) at detail 1
if (same4(claimed, honest, hi)) return null    // last link agrees: nothing to find
while (lo < hi) {
  const mid = (lo + hi) >> 1
  if (same4(claimed, honest, mid)) lo = mid + 1; else hi = mid
}
// first bad link = lo;  step = ⌊lo / (L+1)⌋;  layer = lo mod (L+1)
```

**The recorded round** (`web/data/recorded-demo.json`, checked by the test suite): 260K model, prompt *"Once upon a time"* (5 prompt tokens), 72 generated tokens, seed 20261226, temperature 0.80. The lie is drawn with `makeLie(…, { rngSeed: 11 })`: `tensor 38, byte 937961, XOR 0x40` at step 25. Both runs produce identical token ids; the final hashes differ (`e34adfe7…` honest, `4a398c06…` liar).

77 steps × 6 links = 462 entries, indices 0–461:

```
probe  lo   hi   mid  equal
  1     0  461  461   no     ← last link differs: something changed
  2     0  461  230   no
  3     0  230  115   yes
  4   116  230  173   no
  5   116  173  144   yes
  6   145  173  159   no
  7   145  159  152   yes
  8   153  159  156   no
  9   153  156  154   no
 10   153  154  153   no     → index 153 = step 25 (153 div 6), layer index 3 (153 mod 6)
```

One check of the end, then ⌈log₂ 462⌉ = 9 halvings: **found in 10 comparisons**. The page reads it as *"First word affected: ' park', layer 4 of 5."* The tab has already re-run every step; the search tells it where to look, it does not replace the run.

### 5.1 Why "first word affected", not the flipped word

The search reports the first step whose hashed values changed. Flips are drawn only from the seven matrices of one layer (q, k, v, o, gate, up, down): a low mantissa byte for F32, a payload byte for Q4/Q8 (`web/js/tamper.js`). Such a change can be too small to alter any hashed value on the step it is applied, for example when it is lost to rounding or meets a zero activation, and then show up on a later step with different inputs. The test does not record which case applied; it records how often the step matches. In the full protocol test on `b27ec66` the reported step equals the flip step in **86 of 100** effective flips on 260K and **70 of 100** on 15M. The reported **layer** was right in **100 of 100** on both.

### 5.2 Undeclared forks

A fork is a declared `[position, token]` pair. On replay, any claimed token that is neither the engine's own choice nor a declared fork is a forced word. `judge()` takes whichever comes first, the forced word or the first bad hash, and reports it as `tamper_detected / forced_word` at the exact step.

---

## 6. The D1 bug: `% tot` rerolled every later word

The research engine sampled with a remainder:

```
r = mix(seed ^ mix(depth)) % tot          // tot = sum of 8 integer weights
```

Flip one bit and some probability moves by one unit in the last place; `tot` moves by 1; **every** remainder after that point jumps to an unrelated value. The flip barely changed the distribution but rerolled every later sample. A "stealth" lie was almost never stealthy. Measured before the fix, at temperature 0.8 (`PLAN.md` D1): text unchanged in **6 of 100** sampled runs (260K) and **2 of 100** (15M).

The fix scales instead of taking a remainder:

```rust
// eng/src/core.blood, sample()
// tot < 2^35 and the draw is 29 bits, so the product fits in 64 bits.
let r = ((mix(seed ^ mix(depth)) >> 35) * tot) >> 29
for k in 0..8 { if r < w[k] { return tid[k] }  r = r - w[k] }
```

Now `r / tot` is a fixed fraction of the interval set by the seed alone. A change of 1 in `tot` moves `r` by at most one unit, and the token changes only if `r` was sitting on a boundary. The weights are `exp((ln p_k − ln p_0) / T) × (2³² − 1)` truncated to `u64`; the draw is pure integer arithmetic. Temperature crosses the ABI as hundredths (`80` = 0.80) and is divided once, inside Blood. No export takes a float.

| Text unchanged after an effective flip | 260K | 15M |
|---|---|---|
| `% tot` (`PLAN.md` D1, measured before the fix) | 6 / 100 | 2 / 100 |
| scaled, `PLAN.md` D1 | 100 / 100 | 78 / 100 |
| scaled, `verify_protocol.mjs` full run on `b27ec66` | 100 / 100 | 80 / 100 |

The two 15M figures come from different seeded draws of flips. `verify_engine.mjs` also requires at least 90 of 100 on 260K, so reverting to `% tot` fails the suite.

---

## 7. The anti-false-accusation table

Only one verdict may be shown as a lie. Checks run in order and stop at the first hit:

| # | Check | Verdict |
|---|---|---|
| 1 | Link does not decode | `malformed_receipt` |
| 2 | Newer receipt version | `incompatible_engine_version` |
| 3–4 | Other ABI or scoring mode | `incompatible_engine_version` |
| 5–6 | Unknown model id, or model file has the wrong SHA-256 | `unsupported_model` |
| 7 | Layers, tokens or length don't fit the model | `malformed_receipt` |
| 8 | **This tab's engine failed its self-test** | `incompatible_engine_version` |
| 9–10 | Engine still holds a flip of ours, or the replay errored | `inconclusive` |
| 11 | Trace contradicts itself or its own final hash | `malformed_receipt` |
| 12 | Everything matches | `verified` |
| 13 | Mismatch, and `engine_id` is not a released build | `incompatible_engine_version` |
| 14 | Mismatch, an undeclared word comes first | **`tamper_detected`** (`forced_word`) |
| 15 | Mismatch in the numbers | **`tamper_detected`** (`numbers`) |

A liar can write a made-up `engine_id` and get row 13 instead of 15. That is accepted on purpose: they get *"we can't judge it"*, never a pass. A match beats an unknown engine id (row 12 before 13).

Results, `tests/verify_protocol.mjs` full run on `b27ec66` (Windows x86-64, Node; the counts below are from this local log). The same suite also passed in CI run `52072741360` on Linux x86-64, Linux ARM64 and macOS-15 arm64:

| Property | Result |
|---|---|
| Honest links (SIMD/scalar made × SIMD/scalar checked; plain, 1 fork, 3 forks, greedy; fork and trace links; 260K, 15M, 135M) | **0 false accusations in 104 checks** |
| Effective one-bit flips, through real encoded `#r=` links | **100 / 100 caught** on 260K and on 15M |
| Layer named correctly | 100 / 100 on both |
| Inert flips (final hash unchanged) | 6 of 106 draws (260K), 3 of 103 (15M): all verified honest |
| All 15 verdict rows reached, and no row other than 12, 14, 15 returns `verified` or `tamper_detected` | ok |
| Damaged links: every truncation of four valid links, plus random one-character edits | **3,130 cuts + 4,000 edits, 0 accepted** |
| `tamper_spec` present or absent | identical link bytes |

---

## 8. The machine-code gate

`script/gate` compiles control files that **do** fuse and **do** call `expf`, for five formats. If a control stays silent, the gate fails: a scan that cannot fire proves nothing. (The research version could not fire on WASM: `llvm-objdump` prints relaxed SIMD as `<unknown>`. `<unknown>` now counts as fused.)

| Target | Fused ops | libm | Where |
|---|---|---|---|
| controls: COFF x64, ELF x64, ELF arm64, Mach-O arm64 | 1 each (must fire) | `expf` / `_expf` (must fire) | every run |
| control: WASM | 1 (must fire) | – (WASM libm is checked through imports) | every run |
| `onebitliar_simd.wasm` | 0 of 71,545 | none, 0 imports | every runner |
| `onebitliar_scalar.wasm` | 0 of 75,265 | none, 0 imports | every runner |
| Linux x86-64 `bl` / `native.so` (ELF), AMD EPYC 7763 | 0 of 64,220 / 0 of 68,954 | none | CI |
| Linux ARM64 `bl` / `native.so` (ELF), Neoverse-V3 (Neoverse-N2 in run `51989238676`, same counts) | 0 of 50,161 / 0 of 56,230 | none | CI |
| macOS-15 arm64 `bl` / `native.dylib` (Mach-O), Apple M1 (virtual) | 0 of 52,576 / 0 of 58,193 | none | CI |
| Windows x86-64 `bl.exe` / `native.dll` (PE) | 0 | none | local, `PLAN.md` §3.6 |

"CI" here is run `52072741360` on `b27ec66` unless stated.

---

## 9. Hardware and browser matrix

All results in this section are from GitHub Actions run `52072741360` on `b27ec66`, in which **all 13 jobs passed**.

**WASM bytes.** On Linux x86-64 (AMD EPYC 7763), Linux ARM64 (Neoverse-V3) and macOS-15 arm64 (Apple M1, virtual), the rebuilt `onebitliar_simd.wasm` and `onebitliar_scalar.wasm` were byte-identical to the files committed from Windows x86-64. The earlier run `51989238676` saw the same on a Neoverse-N2 runner.

**Native = WASM = golden.** `verify_engine.mjs` checks greedy and sampled golden hashes (`golden/engine.json`) for the native program and for the WASM builds: SIMD and scalar for 260K and 15M, SIMD only for 135M. `script/test` (Blood tests, both builds, native builds, the gate, then `verify_engine`, `verify_evals`, `verify_protocol`, `verify_seed`, `verify_ui` in full) printed `ALL PASSED` on all three runners.

**Browsers.** `tests/browser_parity.mjs` loads `web/parity.html` and checks **28 hashes**: 260K and 15M × SIMD and scalar × (self-test + 3 greedy + 3 sampled cases). It also round-trips a 3,900-character `location.hash`.

| Runner | Chromium | Firefox | WebKit | Safari |
|---|---|---|---|---|
| Linux x86-64 | 28/28 | 28/28 | 28/28 | – |
| Linux ARM64 | 28/28 | 28/28 | 28/28 | – |
| macOS-15 arm64 | 28/28 | 28/28 | 28/28 | **28/28, real Safari 27.2** |

Browser versions in that run: HeadlessChrome 161, Firefox 162, Playwright WebKit, and Safari 27.2 driven through `safaridriver` (Playwright's WebKit is not Safari, so the Safari job is separate). The Chromium, Firefox and WebKit jobs also run the full UI suite.

Earlier runs on `main` were not all green (macOS jobs cancelled, and a UI focus-timing test failing on macOS Chromium and Firefox). At `b27ec66` every job passes.

**Not yet tested:** a real iPhone and a real Android phone on `/parity.html`, and a full `#r=` link sent through a chat app. These are launch-gate items in `PLAN.md` §9.2, not claims.

---

## 10. KV-cache forking

The engine keeps a tree of nodes, not a flat sequence. Each node is a slot holding one token's keys and values plus `parent` and `depth`. `bl_eval(parent, tokens)` walks parent pointers to build the attention path, then computes only the new tokens. Slots are reused, so `eval()` clears the top-8 choices of every node it writes (decision D5 in `PLAN.md`): a reused, unscored node can never be chosen from (`bl_choose` returns `E_ARG`).

The page uses the tree where it pays: **the word picker**. Tapping a word runs the story up to that position once, takes the top 8 candidates there, and grows each candidate as a branch off the same node (`bl_trim` back to the branch point between tries, up to 6 tokens until the word ends). The shared prefix is not recomputed per candidate.

The forked story itself is then a **full replay** from `bl_begin` of the recipe plus the declared pair, the same path a checker will take, so the sender's hash chain is made exactly the way the friend's tab will remake it. A forked recipe is the original recipe plus a rising list of `[position, token]` pairs. Replay is deterministic, so the fork list needs no hash: either the replay reproduces the claimed tokens, or it doesn't.

---

## 11. Verifiable evals

The evals use the 135M model and live in `web/data/eval-receipts.json`: 294,342 B raw, 67,206 B with `gzip -6`. They are separate from links. Every row carries `receipt_sha256` = SHA-256 of the canonical JSON (keys sorted, no spaces, **no floats**: a 64-bit score is stored as 16 hex digits of its bits) of `{set, abi, gguf_sha256, tokenizer_sha256, grammar_wasm_sha256, row}`. Any row can be re-run in the tab, bit for bit.

**BLiMP** (commit `3e56b06f`, CC-BY-4.0). For each minimal pair, the sentence log-probability is the sum of `bl_logprob` over its tokens after a BOS token. The pair counts as right if the grammatical sentence scores higher (ties are wrong).

| | Right |
|---|---|
| SmolLM2-135M Q4_0 | **1,587 / 2,010 (78.96%)** |
| Word-frequency baseline | 1,105 / 2,010 (54.98%) |

The file ships 201 re-runnable rows (3 per paradigm, 67 paradigms), compared as exact float64 bit patterns.

**Function arguments** (BFCL v3 "simple", revision `61fc0608…`, 100 items drawn with seed 20261226). The grammar module is Blood's own `grammar` package compiled to WASM: `blood_grammar.wasm`, 1,368,393 B (444,156 B gzipped per `PLAN.md` §7.4), 0 imports, SHA-256 `3a5e4165…`. Each step it supplies a mask of allowed tokens and `bl_masked_argmax` picks the best allowed one, up to 220 tokens.

| Method | Right | Valid JSON |
|---|---|---|
| Model alone | 27 / 100 | – |
| **Model + grammar (canonical sorted schema, as published)** | **41 / 100** | **97 / 100** |
| Model + grammar, BFCL's original key order (`grammar/README.md`) | 46 / 100 | 100 / 100 |
| Copy rule, no model | 24 / 100 | – |

**The key-order finding.** The receipt stores each schema as canonical JSON, keys sorted, and hashes it (`schema_sha256`). The module compiles exactly that string, and the grammar emits arguments in schema order, so they come out alphabetically. With BFCL's original key order the same engine and module give 46 right and 100 valid, the research's numbers. With sorted keys: 41 right and 97 valid; the 3 invalid answers are the ones cut at the 220-token limit. The published numbers are the ones the stored, hashed schema produces. Our reading, not tested: argument order acts as part of the prompt, and alphabetical order sometimes asks the model for a value before the context that would let it choose that value.

**Caveats shown in the drawer:**
- **56 of the 97 valid answers are wrong.** The grammar guarantees valid JSON by construction; validity is not the result.
- This is not an official BFCL score. The items are a seeded sample and the argument scorer is our own (`grammar/score.mjs`).
- At choosing a tool name, this model loses to a bag-of-words rule: 75.0% against 90.5% (from the research, quoted in `PLAN.md` §7.4).

---

## 12. Non-claims and prior art

- Not *first*. **BitExact LLM** ([arXiv 2612.14014](https://arxiv.org/abs/2612.14014)): receipts and layer search came first. **Verde** ([arXiv 2502.19405](https://arxiv.org/abs/2502.19405)): the search idea. This project packages those ideas as a page a stranger can use: one flipped bit, one link, verified in a browser tab.
- [`elberacasa/llama.blood`](https://github.com/elberacasa/llama.blood) is another Blood engine that is also bit-identical in our x86 test.
- Weights: [`karpathy/tinyllamas`](https://huggingface.co/karpathy/tinyllamas) (MIT) and [SmolLM2](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) (Apache-2.0). Language: [Blood](https://github.com/anomalyco/blood).
- No claim about speed or size rankings. The page's telemetry strip measures tokens per second in your own tab; this note quotes none.
- The tokenizer for SmolLM2 accepts ASCII only (`E_ARG` otherwise): Blood's `is_alphabetic` is not the `\p{L}` class the model was trained with, and guessing would drift silently.

**Reproduce:**

```bash
git clone https://github.com/Shanmuud/blood-llm && cd blood-llm
npm ci && npx playwright install chromium
node script/fetch_models.mjs           # pinned 15M and 135M files
node tests/verify_protocol.mjs         # the numbers in sections 4, 5, 6, 7
node tests/browser_parity.mjs chromium # 28 hashes in a real browser
```
