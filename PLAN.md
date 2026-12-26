# ONE BIT LIAR: implementation plan

> **Flip one bit in an AI and its story can read the same, but your browser tab re-runs it and catches the lie.**

Written by Claude Opus 5.6, 2026-12-26, for `Shanmuud/blood-llm`. This file is the contract. If code and this file disagree, stop and ask the lead; do not pick one.

Tags: **[M]** measured while writing this plan (Windows x86-64, Node 24.14, Blood 0.0.23) · **[C]** carried from `research/` · **[X]** not done yet.

**What to read**

| You are | Read |
|---|---|
| Lead | All of sections 0 to 9, then run Wave 0 (section 6) |
| Ticket 1 | 0, 2, 3, 4, 7.0, 7.1, 8, Appendix A |
| Ticket 2 | 0, 3.4, 4, 5, 7.0, 7.2, 8 |
| Ticket 3 | 0, 1, 5, 7.0, 7.3, 8 |
| Ticket 4 | 0, 3.4, 5.3, 7.0, 7.4, 8 |
| Reviewer | 0, 7.0, the ticket's own section, 8 |

---

## 0. Decisions that change the earlier research

I rebuilt the engine from the research source (byte-identical, `56ddd711…`), applied every guardrail, and tested the result before freezing anything. Six things in `research/` must **not** be copied forward.

| # | Problem found | Evidence | Frozen fix |
|---|---|---|---|
| **D1** | **The old sampler breaks the hook.** It picked with `random % total`. A remainder jumps when `total` moves by 1, so one flipped bit rerolled every later word. "99 of 100 texts unchanged" was true for greedy runs only | Sampled runs at temperature 0.8: text unchanged in **6 of 100** (260K) and **2 of 100** (15M) **[M]** | Scale, never take a remainder (section 3.3). Now unchanged in **100 of 100** (260K) and **78 of 100** (15M) **[M]** |
| **D2** | **Honest runs could hash differently**: scoring mode and engine build leaked into the hash | `blood-llm-receipt-gap.md` | The engine builds the root itself, refuses any other scoring mode while hashing, and the WASM hash is not in the root. Same receipt from SIMD, scalar, size and native builds, and from batch sizes 1 and 8 **[M]** |
| **D3** | **The old WASM fused-op check could not fail.** `llvm-objdump` prints relaxed SIMD as `<unknown>`, so the pattern never matched | A control file with a relaxed multiply-add scored 0 **[M]** | `<unknown>` counts as a failure, and a WASM control must fire on every run |
| **D4** | **The old JavaScript tokenizer is wrong** for two or more spaces before a digit | 5 of 613 random ASCII texts differ from Hugging Face; the Blood port with the same rule failed the same 5 **[M]** | Tokenizer in Blood with the rule fixed: 613 of 613 match **[M]** |
| **D5** | **Reviewer guardrail 1 is not enough alone.** Slots are reused, so an unscored node could still hold an old run's choices | Code reading; covered by a test in 7.1 | `eval()` clears the top-8 slots of every node it writes |
| **D6** | `ggml-org/models` was renamed to `ggml-org/models-moved`. Its card says "Do not use it in production" and it has no licence tag | Hugging Face API **[M]** | Pin by commit and SHA-256 (`script/models.mjs`). Self-host the 260K file. Credit `karpathy/tinyllamas` (MIT), the source of the weights |

**Old hashes.** The research's `all-logits` hashes still hold and are kept as an outside check. Its **step hashes, sampled stories and `#w1.` links are void**, because the root and the sampler changed. Use `golden/`.

**Still not done [X]:** a real ARM64 chip, real Safari, any phone, any UI, the worker, IndexedDB. Section 9 blocks launch on the first three.

---

## 1. Product spec

### 1.1 The idea in one rule

**A fork you declare is a story. A fork you hide is a lie.** Every screen follows from that.

### 1.2 The loop

| Step | Time | What the visitor sees | What really happens |
|---|---|---|---|
| **1. Guess** | 0–2 s | Two identical stories. *"One of these AIs was tampered with. Tap the liar."* | A recorded round from `web/data/recorded-demo.json`. It needs no model and no network beyond the page's own files. It is labelled *recorded* |
| **2. Catch** | 2–10 s | The visitor taps a card. A beam halves its way down the story to one word, then one layer. *"Same words. Different AI. First word affected: 'park', layer 4 of 5."* | The real binary search over the two real traces. The beam plays its real probes; nothing is faked |
| **3. Fork** | 10–40 s | The honest story stays. Tap any word, pick another, and a second timeline grows beside the first | Live. A fork is the same recipe plus one declared `[position, token]` pair, replayed in the worker |
| **4. Dare** | 40–60 s | *"Send this to a friend. Can they tell?"* Two choices: **Send it honest** or **Hide one lie** | A link holding the recipe and the trace. A friend lands on *"Is this one honest?"*, guesses, and their tab finds out |

- **Which card is the liar** is chosen fresh on each visit with `crypto.getRandomValues`.
- **Takeover.** While the visitor plays round 1, the worker loads the 260K model from our own site, runs its self-test, and replays the recorded round. When the hashes match, the label changes from *"Recorded round"* to *"Re-run live in your tab ✓"*. Nothing moves and nothing reloads. The recorded round uses the 260K model for this reason.
- **Bigger models are one click each**: 15M (19 MB) and SmolLM2-135M (92 MB). The button states the size before the click. Both are cached in IndexedDB.
- **After round 1** the honest story on screen becomes the story to fork.

### 1.3 Words we use, and words we never use

| Say | Never say |
|---|---|
| "First word affected" | "The word they attacked". The flip can come up to several words earlier: the exact step matched in 82 of 100 (260K) and 68 of 100 (15M) **[M]** |
| "Found in 9 comparisons" | "9 checks instead of a full run". The tab has already re-run everything |
| "Numbers don't match the model this link names" | "Your friend is lying", unless the verdict is exactly `tamper_detected` |
| "It re-runs small models" | "Audits ChatGPT", "proves the answer is true", "proves who ran it" |

### 1.4 What is cut

No steering. No logit lens. No model-swap trick. No prompt-edit trick. No ternary TL1 kernel. No threads or WebGPU. No server, accounts, signatures, leaderboard or streaks. No analytics. No chat on the first screen. No claim of *first*, *fastest*, *smallest* or *beats bigger models*.

The page **authors** one kind of lie: one flipped weight bit. The checker also catches a hidden forced word, because an undeclared fork must never pass.

### 1.5 Credits that must be on the page

BitExact LLM (arXiv 2612.14014, receipts and layer search came first) · Verde (arXiv 2502.19405, the search idea) · `elberacasa/llama.blood` (a Blood engine that is also bit-identical in our x86 test) · `karpathy/tinyllamas` · SmolLM2 · Blood.

---

## 2. Repository map and owners

Each path has **one** owner. Nobody else edits it. *Seed* means the lead creates it in Wave 0 from Appendix A, and the owner takes over from there.

```
PLAN.md, AGENTS.md, CLAUDE.md, research/, .claude/      lead only
package.json, package-lock.json, .gitattributes, .gitignore   seed → lead only (ask before adding a dependency)

eng/package.blood, eng/package.lock                     seed → T1
eng/src/core.blood          model, kernels, hashing, sampler      seed → T1
eng/src/tokenizer.blood     SPM and BPE, encode and decode        seed → T1
eng/src/exports.blood       the C ABI, nothing else               seed → T1
eng/src/main.blood          native replayer for parity tests      seed → T1
eng/src/tests.blood         pure-function tests                   seed → T1
script/{env.sh,build_wasm.sh,build_wasm.ps1,gate,gate.mjs}        seed → T1
script/{models.mjs,fetch_models.mjs,make_manifest.mjs}            seed → T1
script/{test_fast,test}                                           seed → T1
web/wasm/{onebitliar_simd.wasm,onebitliar_scalar.wasm,manifest.json}   seed → T1
web/models/stories260K.gguf                                       seed → T1
golden/{engine.json,links.json,make_tokenizer_fixture.py}         seed → T1
golden/tokenizer.json                                            T1
tests/verify_seed.mjs                                             seed → T1
tests/verify_engine.mjs, tests/browser_parity.mjs, web/parity.html      T1
tests/serve.mjs             shared static server for browser tests      seed → lead only
.github/workflows/ci.yml                                          T1

web/js/receipt.js, web/js/bisector.js, web/js/tamper.js            seed → T2
web/js/worker-engine.js                                           T2
web/data/recorded-demo.json, script/record_demo.mjs               T2
tests/verify_protocol.mjs                                         T2

web/index.html, web/styles.css, web/js/app.js                     T3
tests/verify_ui.mjs, tests/ui-fakes/**                            T3
.github/workflows/pages.yml, LICENSE, README.md                   T3
.claude/rules/ui-design.md                                        T3 (the one lead path T3 may edit)

grammar/**, web/wasm/blood_grammar.wasm, web/wasm/grammar.json    T4
web/js/evals.js, web/js/eval-worker.js                            T4
web/data/eval-receipts.json, tests/verify_evals.mjs               T4
```

**Needs a change in a file you do not own?** Comment on your Linear ticket, tag it `contract`, and stop. The lead decides. Do not patch it "just for now".

---

## 3. Engine contract (frozen)

### 3.1 Package and build

`eng/package.blood`, exactly:

```rust
Package {
    name: "bl"
    entry: "bl.main"
    caps: [.Env, .Fs, .Stdio]
    deps: [ Dep { name: "gguf", source: .Blood } ]
    ffi: Ffi { symbols: ["bl_*"] }
}
```

- `imports: []` is a property of the built module, not a manifest key. The gate checks it with `WebAssembly.Module.imports(m).length === 0`.
- **Never add `--export-memory`** to `common.ld_flags`. Those flags also reach the native `blood test` link and break it. `wasm-ld` exports memory anyway.
- Modules, all `namespace bl`: `core` (model, kernels, hashing, sampler, `payload`), `tokenizer`, `exports` (thin wrappers), `main` (native replayer), `tests`. No other files.
- Two shipped builds, built one after the other. Parallel builds of one package fail with *"source was superseded"*.

| File | Flags | Raw | gzip | First 8 hex of SHA-256 |
|---|---|---|---|---|
| `onebitliar_simd.wasm` | `--target wasm32-unknown-unknown --emit cdylib --release --lto thin --opt 3` | 164,139 B | 63,258 B | `aedfe73d` **[M]** |
| `onebitliar_scalar.wasm` | same, with `BLOOD_CPU=-mno-simd128` | 169,426 B | 62,997 B | `025d550b` **[M]** |

Those 8 hex digits are the **engine id**.

### 3.2 Error codes

| Name | Value | Meaning |
|---|---|---|
| `E_HANDLE` | −1 | Unknown or freed handle |
| `E_GGUF` | −2 | Not a usable GGUF, or a shape limit was broken |
| `E_TENSOR` | −3 | A tensor is missing, has the wrong shape or type, or **a norm tensor is not F32** |
| `E_FULL` | −4 | Out of slots or context; or the output buffer is too small (`bl_encode`, `bl_decode`) |
| `E_NAN` | −5 | A NaN or infinity reached a checked point. Nothing was hashed. (`E_NONFINITE` in the research) |
| `E_ARG` | −6 | Bad argument, including choosing on an unscored node |

A code never changes meaning. New codes go below −6.

### 3.3 Determinism rules

1. Every float sum has one fixed order. One token and eight tokens run the same code.
2. No fused multiply-add, no system maths library, no relaxed SIMD, no NaN bits in a hash.
3. `nonfinite()` checks raw bits at five points per layer and at the output.
4. `quant()` clamps to [−127, 127]. A block whose scale is below `1.17549435e-38` becomes zero.
5. A tie goes to the lowest token id.
6. **The sampler scales.** With `tot` the sum of eight integer weights (below 2^35):
   `r = ((mix(seed ^ mix(depth)) >> 35) * tot) >> 29`. **Do not "simplify" this to `% tot`** (D1). If `tot == 0`, return the top token.
7. No export takes a float. Temperature crosses as hundredths (`80` = 0.8, limit 1000) and is divided once, in Blood.

### 3.4 The ABI, version 1

Rules for callers:
- A slice is passed as `(pointer, length)`. The length counts **elements**, not bytes.
- `u64` handles are `BigInt` in JavaScript. Every other integer is a `Number`; use `>>> 0` on pointers.
- Call `__wasm_call_ctors()` once if it is exported. Get scratch memory from `blood_alloc(bytes, 16) >>> 0`; 0 means out of memory.
- Memory can grow inside `bl_append` and `bl_open`. Rebuild typed-array views after each.
- A WASM trap leaves the instance unusable. Drop it and make a new one.

| Export | Signature | Returns |
|---|---|---|
| `bl_abi` | `() → u32` | `1` |
| `bl_new` | `(bytes: u32) → u64` | staging handle, 0 on failure |
| `bl_append` | `(h, chunk: [u8]) → i32` | 0. Hashes as it copies |
| `bl_open` | `(h, slots: u32, out: mut [u64]) → i32` | 0 and the engine handle in `out[0]`. Uses up the staging handle even on error. `slots ≤ 4096` |
| `bl_free` | `(h)` | – |
| `bl_info` | `(h, cfg: mut [u32; 8], sha: mut [u8; 96]) → i32` | `d, h, layers, heads, kv_heads, head_dim, vocab, ctx`; then GGUF, tokenizer and config SHA-256 |
| `bl_begin` | `(h, flags: u32, seed: u32, temp_centi: u32, ids: [u32]) → i32` | 0. Flags: 1 = make a receipt, 2 = also hash all logits (tests). Clears the tree |
| `bl_eval` | `(h, parent: u32, toks: [u32], want: u32) → i32` | last node. 1 to 8 tokens; parent `0xffffffff` = start; want 0 none, 1 last, 2 all |
| `bl_trim` | `(h, keep: u32) → i32` | 0. Forgets nodes from `keep` on |
| `bl_choose` | `(h, node: u32) → i32` | next token, from the seed and temperature given to `bl_begin` |
| `bl_top8` | `(h, node, ids: mut [u32; 8], p: mut [f32; 8]) → i32` | 0 |
| `bl_chain` | `(h, node, out: mut [u8]) → i32` | 0 and `(layers + 2) × 32` bytes. The last 32 are the step hash |
| `bl_root` | `(h, out: mut [u8; 32]) → i32` | 0 |
| `bl_logprob` | `(h, tok: u32) → f64` | ln p under the last scored step; `1.0` means bad handle or token |
| `bl_masked_argmax` | `(h, mask: [u32]) → i32` | best allowed token, or `E_ARG` |
| `bl_tensor` | `(h, idx: u32, out: mut [u32; 4]) → i32` | type, rows, cols, byte offset. Index: 0 emb, 1 out, 2 out_norm, then `3 + layer × 9 +` (attn_norm, ffn_norm, q, k, v, o, gate, up, down) |
| `bl_poke` | `(h, at: u32, flip: u32) → i32` | 0. XORs one **weight payload** byte. The same call again undoes it |
| `bl_encode` | `(h, text: [u8], flags: u32, out: mut [u32]) → i32` | count. Flags: 1 = BOS first, 2 = read control tokens. Text ≤ 4096 bytes |
| `bl_decode` | `(h, ids: [u32], out: mut [u8]) → i32` | byte count |
| `bl_all`, `bl_allocs`, `bl_math` | test hooks | used by `tests/verify_engine.mjs` only |

**Removed from the research engine:** `bl_steer`, `bl_tap`, `bl_lens`, `bl_poke_scale`, `bl_logits`, `bl_sha256`, `bl_config`, `bl_tok_sha`, and the `steer`, `steer_layer`, `tap` and `last` fields.

**With flag 1 set, `bl_eval` returns `E_ARG`** if `want != 2`, or if a token at a prompt position is not the committed prompt token. A receipt that depends on the caller's scoring mode cannot be made.

**When to raise `ABI` to 2:** a change can alter any hashed value or any chosen token **on any input**, even if every golden hash still passes; or an existing export changes meaning. Adding an export does not raise it. When it is raised, the old WASM pair stays in `web/wasm/` and in the manifest, so old links still check.

### 3.5 The five reviewer guardrails

| # | Guardrail | Done in the seed | Test that must exist (T1) |
|---|---|---|---|
| G1 | No divide by zero in `sample()`; `bl_choose` returns `E_ARG` on an unscored node | yes, plus D5 | Score a node, call `bl_begin`, reuse its slot with `want = 0`, choose → −6 |
| G2 | Every `blk.*.attn_norm.weight` and `blk.*.ffn_norm.weight` is F32, checked in `open()` | yes | Edit the type id in the header to Q8_0 for layer 1 `attn_norm`, layer 4 `ffn_norm` and `output_norm` → −3 each |
| G3 | `bl_poke` takes payload bytes only; steering code deleted | yes. Scales are decoded once at open, so a flip there would do nothing: it returns `E_ARG` | In one Q4_0 block, 2 bytes refused and 16 accepted; an offset outside any tensor refused; export list equals section 3.4 |
| G4 | The gate covers COFF, ELF, Mach-O and WASM, with controls that must fire | script done. PE and WASM engine files pass here **[M]**. ELF and Mach-O **engine** files **[X]**: CI proves them | Section 3.6 |
| G5 | Tokenizer in Blood; grammar and schema hashes in eval receipts | tokenizer yes. Hashes: section 5.3 | 613-text fixture (7.1); T4's receipt test |

### 3.6 The gate: `script/gate`

- **Exit 0** clean · **1** a check failed · **2** the gate could not run. CI fails on both 1 and 2 and prints which.
- **Controls first, every time.** It compiles a tiny C file that does fuse and does call `expf`, for COFF x64, ELF x64, ELF arm64, Mach-O arm64 and WASM. If any control stays silent, the gate fails.
- **Then each engine file:** more than 1,000 instructions, 0 fused or undecodable opcodes, 0 libm symbols. WASM also needs 0 imports. A native file with an empty symbol list fails, because an empty scan proves nothing.

| Format | Fused ops | libm |
|---|---|---|
| Windows PE | `llvm-objdump -d` | `llvm-readobj --coff-imports` |
| Linux ELF | `llvm-objdump -d` | `llvm-nm -D --undefined-only` |
| macOS Mach-O | `llvm-objdump -d` | `llvm-nm -u` |
| WASM | `llvm-objdump -d`, and `<unknown>` counts as fused | `WebAssembly.Module.imports` |

Result here: 5 of 5 controls fire; both WASM files, `bl.exe` and `native.dll` show 0 fused ops and 0 libm symbols **[M]**.

### 3.7 Tokenizer limits, stated on purpose

- **260K and 15M (SentencePiece):** any UTF-8 text up to 4,096 bytes.
- **SmolLM2 (byte-level BPE): ASCII only.** Any other character returns `E_ARG`. Blood's `is_alphabetic` is not the `\p{L}` class the model was trained with, so guessing would drift silently. The page says: *"This model only takes plain English letters, numbers and punctuation."*
- Decoding has no such limit. One token can end inside a UTF-8 character, so always join bytes per word before making text.

---

## 4. Receipt format, version 1 (frozen)

### 4.1 The chain

All integers are little-endian `u32`.

```
root = SHA256( "OBL/R/1\0"
             ‖ receipt_version = 1 ‖ wasm_abi_version = 1 ‖ scoring_mode = 2
             ‖ gguf_sha256 ‖ tokenizer_sha256 ‖ config_sha256
             ‖ seed ‖ temp_centi ‖ prompt_length ‖ prompt ids )

per token:   link 0     = SHA256( previous step hash, or root  ‖ token id ‖ position )
per layer:   link l+1   = SHA256( link l ‖ SHA256( values after layer l ) )
at the end:  step hash  = SHA256( last link ‖ SHA256( output scores ) )
```

Blood builds the root. **The page never assembles commitment bytes.**

### 4.2 The canonical receipt

| Field | In the root? | In `#f=`? | In `#r=`? | Note |
|---|---|---|---|---|
| `receipt_version` | yes | yes | yes | `1` |
| `wasm_abi_version` | yes | yes | yes | `1` |
| `scoring_mode` | yes | yes | yes | always `2`: every token is scored, prompt included |
| `model_id` | no | yes | yes | a number from `script/models.mjs`. Never reused |
| `gguf_sha256`, `tokenizer_sha256` | yes | through `model_id` | through `model_id` | pinned in the manifest |
| `engine_id` | **no** | yes | yes | which build made it. Advice only |
| `prompt_token_ids`, `seed`, `temp_centi` | yes | yes | yes | |
| `forks` | no | yes | yes | `[[position in the answer, token], …]`, rising positions. Checked by replay, so it needs no hash |
| `gen_ids` | through the chain | no | yes | the claimed words |
| `links` | – | no | first 4 bytes of each | says *where* |
| `final` | – | first 16 bytes | first 16 bytes | says *whether* |
| `tamper_spec` | **no** | **never** | **never** | optional; see below |

- **`tamper_spec`** is `null` or `{ tensor, layer, at, flip, step }`. It exists only in memory and in `recorded-demo.json`. It is not in the root: if it were, the search would always point at step 0. It is not in a link: the claim is that your tab *finds* the lie, so the link must not carry the answer. The encoders ignore it, and a test proves the link is identical with and without it.
- **4-byte links are safe** because they only say *where*. The 16-byte final hash decides *whether*. A forged trace can point at the wrong place; it cannot turn a lie green.

### 4.3 Bytes on the wire

`#f=` or `#r=`, then base64url with no padding. A varint is 7 bits per byte, low bits first, shortest form only.

| Order | Field | Size |
|---|---|---|
| 1 | receipt version = 1 | 1 byte |
| 2 | kind: 1 fork, 2 trace | 1 byte |
| 3 | ABI version, scoring mode, model id | 1 byte each |
| 4 | engine id | 4 bytes |
| 5 | seed, temp_centi | varint each |
| 6 | prompt length, prompt ids | varints |
| 7 | number of generated tokens | varint |
| 8 | number of forks, then position and token for each | varints |
| 9 | **trace only:** detail (1 per layer, 0 per step), layers | 1 byte each |
| 10 | **trace only:** generated ids | varints |
| 11 | **trace only:** 4 bytes per link: `layers + 1` per step at detail 1, one per step at detail 0 | fixed |
| 12 | first 16 bytes of the final step hash | 16 bytes |
| 13 | CRC-32 of everything before it | 4 bytes |

**In every future version, byte 0 stays the version and the last 4 bytes stay the CRC.** So a cut link always reads as *damaged*, and a newer link always reads as *newer*. Neither can read as a lie.

Limits: fragment 4,000 characters · prompt 128 tokens · answer 256 · forks 16 · token id 262,143 · layers 64. Prompt plus answer must also fit the model's context (**128 for the 15M model**).

### 4.4 Sizes, measured **[M]**

| Model | Default answer | `#f=` no fork | `#f=` two forks | `#r=` per layer | `#r=` per step |
|---|---|---|---|---|---|
| 260K | 48 tokens | 65 | 73 | **1,891** | 478 |
| 15M | 40 tokens | 65 | 74 | **1,863** | 423 |
| 135M | 40 tokens | 63 (151 with a chat prompt) | – | 7,437, over the limit | **397** |

- **Fallback rule:** `encodeTrace` tries per-layer detail. If the fragment is over 4,000 characters it uses per-step detail. The verdict then names the word, and the layer is `null`.
- Default lengths keep a full link under 2,000 characters, which is also the length limit of a Discord message.

### 4.5 Frozen vectors

`golden/links.json` holds one fork link and one trace link: 260K, *"Once upon a time"*, seed 1, temperature 0.8, two generated tokens `432, 383`, final hash `78161ef8db3ad48d6fd7dbac7ef04eb6bc81b1cb5a0ac25c06fe4600c8697b0b`. They must decode and replay forever.

---

## 5. JavaScript contracts (frozen)

No build step. Plain ES modules. Only the browser's own APIs in `web/js/`. **JavaScript never does arithmetic on model values**; it may round a probability for display.

### 5.1 `receipt.js`, `bisector.js` and `tamper.js` (seeded, owned by T2)

```js
// receipt.js: pure, no DOM, works in Node
LIMITS, RECEIPT_VERSION, SCORE_ALL
class ReceiptError extends Error { code }          // 'malformed_receipt' | 'unsupported_version' | 'too_long'
hex(bytes) → string        unhex(string) → Uint8Array        crc32(bytes) → number
compactLinks(links, layers, detail) → Uint8Array
encodeFork(receipt)  → '#f=…'
encodeTrace(receipt, maxChars = 4000) → { fragment: '#r=…', detail: 0 | 1 }
decodeFragment(hash) → Link | null                 // null: not one of our links. Throws ReceiptError

// tamper.js: pure
mulberry32(seed) → () => u32
drawTamper(rand, { layers, promptLen, nGen, tensor }) → tamper_spec      // tensor(index) → { type, rows, cols, offset }

// bisector.js: pure, synchronous
bisect(claimed, honest) → null | { index, comparisons, probes: [{ lo, hi, mid, equal }] }
preflight(link, env)    → Verdict | null           // reasons not to judge, before any replay
judge(link, env, run)   → Verdict
groupWords(pieces: Uint8Array[]) → [{ start, end, text }]
```

```ts
type Receipt = {
  receipt_version: 1, wasm_abi_version: 1, scoring_mode: 2, model_id: number, engine_id: string /* 8 hex */,
  gguf_sha256: string, tokenizer_sha256: string,
  prompt_ids: number[], seed: number, temp_centi: number, forks: [number, number][],
  gen_ids: number[], layers: number, links: Uint8Array /* steps × (layers + 2) × 32 */, final: string /* 64 hex */,
  tamper_spec: null | { tensor: number, layer: number, at: number, flip: number, step: number },
}
type Link = { kind: 'fork' | 'trace', receipt_version, wasm_abi_version, scoring_mode, model_id, engine_id, seed, temp_centi,
              prompt_ids, n_gen, forks, detail, layers, gen_ids, links, final16 }   // last five trace fields are null for 'fork'
type Verdict = { code, reason, step: number | null, layer: number | null /* from 0 */, cause: null | 'numbers' | 'forced_word',
                 comparisons: number, probes: Probe[] }
```

### 5.2 Verdicts: the anti-false-accusation table

**Only `tamper_detected` may be shown as a lie.** The checks run in this order and stop at the first hit. `EngineClient.check` does rows 1 and 2 itself, by turning a `ReceiptError` into a verdict; `preflight` does rows 3 to 9; `judge` does the rest.

| # | Check | `code` | `reason` | Headline on the page |
|---|---|---|---|---|
| 1 | Link does not decode | `malformed_receipt` | from `ReceiptError` | This link is damaged. Ask for it again. |
| 2 | Newer receipt version | `incompatible_engine_version` | `receipt_version` | This link needs a newer page. Reload and try again. |
| 3 | Other ABI version, and no matching build in the manifest | `incompatible_engine_version` | `abi` | Made with a different engine version. We can't judge it. |
| 4 | Other scoring mode | `incompatible_engine_version` | `scoring_mode` | same as 3 |
| 5 | Model id unknown | `unsupported_model` | `unknown_id` | This link uses a model this page doesn't have. |
| 6 | Our model file has the wrong SHA-256 | `unsupported_model` | `file_hash` | The model didn't download correctly. Try again. |
| 7 | Layers, tokens or length don't fit the model | `malformed_receipt` | `does_not_fit_model` | same as 1 |
| 8 | **Our own engine failed its self-test** | `incompatible_engine_version` | `selftest` | This browser does the maths differently, so it can't judge. |
| 9 | Our engine still holds a lie of ours | `inconclusive` | `poked` | Something went wrong here. Try again. |
| 10 | The replay returned an error | `inconclusive` | `engine_error` | same as 9 |
| 11 | Trace links only: the trace contradicts itself or its own final hash | `malformed_receipt` | `trace_contradiction` | This link contradicts itself. We can't judge it. |
| 12 | Everything matches | `verified` | `final_hash` or `every_step` | Honest. Your tab got the same numbers at every step. |
| 13 | Mismatch, and `engine_id` is not in `known_engines` | `incompatible_engine_version` | `unknown_engine` | Made with an engine we don't know. We can't judge it. |
| 14 | Mismatch, and an undeclared word comes first | **`tamper_detected`** | `forced_word` | Caught. The AI didn't choose this word: "…". |
| 15 | Mismatch in the numbers | **`tamper_detected`** | `numbers` | Same words. Different AI. *(or "Caught. The numbers don't match." if the text differs)* |

- **A match beats an unknown engine.** If `engine_id` is unknown but everything matches, the verdict is `verified`.
- **Both ends run the self-test** (row 8). The page also refuses to make a link if its own self-test fails.
- **A liar can fake an unknown engine id** and get row 13 instead of 15. That is accepted: they never get green.
- **Position in the text:** `step` counts from the first prompt token. The word is the one with `start ≤ step < end`. The page shows `layer + 1` "of" the layer count.

Checked with the seeded code **[M]**: 171 honest links (SIMD, scalar, size builds × fork, no fork, greedy × `#f=`, `#r=` at both details × three models) gave **0** false accusations. 7 non-judging conditions on a real lie gave 0 accusations and 0 greens. 15,100 damaged links gave 0 accepted.

### 5.3 Eval receipts are separate

Grammar and schema hashes do **not** go into the root or into links. A link can only describe a plain run. Eval rows live in `web/data/eval-receipts.json` with their own fields, including `grammar_wasm_sha256` and `schema_sha256` (section 7.4). The engine ABI already has what Ticket 4 needs, so Ticket 4 does not touch `eng/`.

### 5.4 `worker-engine.js` (T2)

One file with three uses: a synchronous core for Node and workers, a client for the page, and a message handler that switches itself on inside a worker.

```js
class EngineError extends Error { code }
// 'wasm_failed' | 'model_fetch' | 'model_hash' | 'open_failed' | 'bad_text' | 'too_long' | 'engine_error' | 'not_loaded' | 'busy' | 'cancelled' | 'no_effect'

// ---- core: synchronous, no DOM, no fetch. Used by Node tests, by the worker and by T4 ----
createEngine({ wasm: Uint8Array, gguf: Uint8Array, slots = 256 }) → Engine
Engine.info    → { abi, engine_id, gguf_sha256, tokenizer_sha256, config_sha256, layers, vocab, ctx }
Engine.poked   → boolean
Engine.encode(text, { bos = true, control = false }) → number[]
Engine.pieces(ids) → Uint8Array[]                      // for groupWords
Engine.steps(recipe, { force = null, tamper = null } = {}) → Generator    // yields { index, token } after each token; its return value is the Run
Engine.lieSteps(recipe, { rngSeed, maxDraws = 40 }) → Generator           // yields after each token of each draw; returns { honest: Run, lie: Run, tamper_spec, draws, inert }
Engine.run(recipe, options) → Run                      // drains steps()
Engine.makeLie(recipe, options) → same as lieSteps     // drains lieSteps()
Engine.forkChoices(recipe, position) → [{ token, word, p }]
Engine.selftest(model) → boolean                       // the manifest entry's selftest block
Engine.raw     → { exports, handle, scratch, scratchBytes }   // T4 only
Engine.dispose()

recipe = { prompt_ids, n_gen, seed, temp_centi, forks }
Run    = { picks: number[], gen_ids: number[], links: Uint8Array, final: string }

// ---- client: for app.js. Every method returns a promise and rejects with EngineError ----
class EngineClient {
  constructor({ manifestUrl = 'wasm/manifest.json' } = {})
  on(type, fn) → off()          // 'progress' { key, loaded, total, from: 'site' | 'cache' | 'network' } · 'token' { job, index, text }
  manifest() → Manifest
  isCached(key) → boolean
  load(key) → ModelInfo         // fetch or cache → open → check SHA-256 → self-test. Replaces the model in use
  story({ text, seed, temp_centi, n_gen, forks }) → Story
  forkChoices(story, position) → [{ token, word, p }]
  lie(story) → { story: Story, tamper_spec, draws }
  link(story, { short = false }) → { fragment, detail }
  check(fragment) → { verdict: Verdict, claimed: Story | null, honest: Story | null, link: Link | null }
  cancel()                      // rejects running jobs with 'cancelled'
  dispose()
}
ModelInfo = { key, model_id, label, layers, ctx, engine_id, simd, selftest_ok }
Story     = { receipt: Receipt, words: Word[], prompt_words: number }
Word      = { start, end, text }  // token positions from the first prompt token; text may be '' for BOS
```

Behaviour that is part of the contract:

- **Cancel works through the generators.** The worker calls `next()` in a loop and gives the event loop a turn at least every 50 ms, so a `cancel` message gets in. Cancelling calls the generator's `return()`; its `finally` block undoes any flip. The plain `run` and `makeLie` are for tests.
- **URLs.** The page turns the manifest address and every model `url` into an absolute address with `new URL(x, document.baseURI)` **before** sending it to the worker. A relative address inside a worker would resolve against `/js/`, and Pages serves the site under `/blood-llm/`. The worker starts with `new Worker(new URL('./worker-engine.js', import.meta.url), { type: 'module' })`.
- **`run` with `force`** feeds those tokens and records what the engine *would* have picked in `picks`. Without it, `gen_ids[i]` is the fork token if position `i` is declared, else `picks[i]`.
- **`run` with `tamper`** flips the byte just before `tamper.step` and flips it back in a `finally` block. If the undo fails, `poked` stays true. Then the checker must not accuse (row 9), **and the sender must not send**: `story`, `lie`, `forkChoices` and `link` reject with `engine_error`, and the worker drops the instance. Otherwise an honest friend would send a story made by a damaged model.
- **`makeLie`** draws flips until one is *effective* (the trace differs from the honest trace) **and** the words are unchanged. If 40 draws give none, it throws `no_effect`; the page then says *"This story is hard to fake. Try another one."* Every draw is `drawTamper(rand, …)` from the seeded `tamper.js`, with one `rand = mulberry32(rngSeed)` for the whole call. **The order of its `rand()` calls is frozen**: a different order gives a different lie for the same seed. In tests this needed 104 draws for 100 lies on 260K, and 105 draws for 100 effective flips on 15M, 78 with unchanged words **[M]**.
- **`forkChoices(recipe, position)`** takes the top 8 at that position, keeps tokens that start with whitespace and are not control tokens, runs each one up to 6 tokens until its word ends, and returns distinct words other than the current one. `position` must be the first token of a word. This is what stops a click landing mid-word.
- **Forking at `position`** drops declared forks at or after it, then adds the new one.
- **SIMD choice:** `WebAssembly.validate` on a tiny SIMD module picks the build. There is no user-agent sniffing.
- **IndexedDB:** database `onebitliar`, version 1, store `models`, key = SHA-256 of the file, value = `{ bytes: ArrayBuffer, saved: number }`. If it is blocked (private windows) the page still works without a cache. After opening, `info.gguf_sha256` must equal the manifest. If a cached copy fails, delete it and fetch once more; if that fails, `model_hash`.
- **After a trap**, the worker drops the instance and rejects with `engine_error`. The next `load` starts clean.
- **`check` never loads a model.** The app loads the right one first, so a 92 MB download always needs a click. If the wrong model is loaded, it rejects with `not_loaded`.

### 5.5 `app.js` (T3)

```js
export function mount(root: Document, deps = { EngineClient, demoUrl: 'data/recorded-demo.json', rng: crypto }) → App
App.state   // 'guess' | 'reveal' | 'play' | 'dare' | 'landing' | 'checking' | 'verdict'
App.ready   // promise: the first screen can be tapped
```

`index.html` calls `mount(document)` from a module script. Tests pass a fake `EngineClient`.

**Hook for Ticket 4:** the page has `<details id="receipts-drawer" hidden>`. On idle, `app.js` tries `import('./evals.js')`. If it loads, un-hide the drawer; on first open call `mountEvals(container)`. If it fails, the drawer stays hidden. Ticket 4 never edits `app.js` or `index.html`.

### 5.6 `web/data/recorded-demo.json` (T2)

```json
{
  "v": 1,
  "model_id": 1,
  "recipe": { "text": "Once upon a time", "prompt_ids": [1, 403, 407, 261, 378], "n_gen": 72, "seed": 20261226, "temp_centi": 80, "forks": [] },
  "words": [{ "start": 0, "end": 1, "text": "" }],
  "prompt_words": 5,
  "layers": 5,
  "honest": { "engine_id": "aedfe73d", "gen_ids": [], "final": "e34adfe761d807a869f5a07501215d32aa18db092fdff5015acf41187f7fc31d", "links": "base64url of compactLinks(detail 1)" },
  "liar":   { "engine_id": "aedfe73d", "gen_ids": [], "final": "…", "links": "…" },
  "tamper_spec": { "tensor": 0, "layer": 0, "at": 0, "flip": 0, "step": 0 },
  "verdict": {}
}
```

The recipe is fixed. It gives a complete little story that ends on a full stop **[M]**: *"Once upon a time, there was a little girl named Lily. One day, she went to the park to play with her friends. While she was playing, she saw a big teacher. She wanted to play with her toys and see what was inside."*

`gen_ids` must be equal in both runs. `script/record_demo.mjs` writes the file with `makeLie` and **`rngSeed` 11, pinned**. The lie then starts at the word " park", layer index 3 of 5, on the exact step of the flip. Seeds 7 and 13 also work but break at " she" and " a", which make a weaker first impression. The numbers above that are `0` or `…` are placeholders; the script fills them from a real run.

### 5.7 `web/wasm/manifest.json` (T1, written only by `script/make_manifest.mjs`)

```ts
{ receipt_version: 1, abi: 1, scoring_mode: 2,
  builds: [{ file, simd: boolean, abi, bytes, sha256, engine_id }],
  known_engines: { "1": string[] },     // only ever grows
  models: [{ model_id, key, label, url, bytes, sha256, tokenizer_sha256, layers, vocab, ctx, bos, story_tokens,
             selftest: { prompt_ids, n_gen, seed, temp_centi, final } }] }
```

`url` is relative to the page, or absolute.

---

## 6. Waves

```
Wave 0  lead, alone      repo + seed files on main, all green
Wave 1  in parallel      T1 engine/CI     T2 protocol/worker     T3 UI/Pages
        merged in order  T1  →  T2  →  T3
Wave 2  after T3         T4 evals  +  integration polish  +  launch gate
```

The seed is what makes Wave 1 truly parallel: the ABI, the receipt codec, the judge, the manifest and working WASM files are on `main` **before** anyone starts. T2 does not wait for T1. T3 does not wait for T2: it builds against section 5.4 and a fake client.

### 6.1 Wave 0 checklist (lead)

`Shanmuud/blood-llm` does not exist on GitHub yet, and the local repo has no commits **[M]**. Builders' worktrees contain only committed files, so all of this must be committed first.

1. In `blood-llm/`, extract Appendix A. It reads the base engine from `research/blood-llm-consolidated-v2.md` and refuses to overwrite files:
   ```bash
   sed -n '/^\/\/ extract-seed$/,/^\/\/ end$/p' PLAN.md > /tmp/x.mjs && node /tmp/x.mjs PLAN.md research/blood-llm-consolidated-v2.md . && rm /tmp/x.mjs
   git apply core.patch && rm core.patch
   node script/fetch_models.mjs                       # 112 MB, checked by SHA-256
   bash script/build_wasm.sh                          # must print aedfe73d and 025d550b
   npm install && npx playwright install chromium
   bash script/test                                   # must end in ALL PASSED
   ```
   If the two engine ids differ, stop. Something was copied wrongly.
2. Run `prove_it init --git-hooks --default-checks`. It keeps the seeded `script/test` and `script/test_fast` **[M]**. Then copy `testing.md` and `done.md` from `blood-wasm-bench/.claude/rules/` over its stubs. Keep `.claude/skills/blood/`.
3. Commit the config exactly as generated. Its `sources` list starts with `**/*.*`, so it already covers every file with an extension; the placeholder line below it does nothing. Nobody edits this file. **Do not copy `blood-wasm-bench/.claude/prove_it/config.json`**: its keys `configEnv`, `formatVersion` and `tasks` are invalid, and an invalid file switches every hook off without failing anything **[M]**. Start a new session and check that no *"prove_it config is invalid"* warning appears.
4. `git add -A && git update-index --chmod=+x script/gate script/test script/test_fast script/build_wasm.sh`. Commit everything, including `research/`, `web/wasm/`, `web/models/stories260K.gguf` and `package-lock.json`.
5. Create the GitHub repo, push `main`, set Pages to *GitHub Actions*, bind the Linear team to the T3 project.
6. File tickets 1 to 4 with the text of section 7. Launch 1, 2 and 3 together. Ticket 4 stays in Backlog until T3 merges.

---

## 7. Tickets

### 7.0 Rules for every ticket

- **Model:** `claude-sonnet-5-6`, effort `high`, `isolation: "worktree"`.
- **Escalate to `claude-opus-5-5`, effort `medium`**, only when: Sonnet fails the same acceptance item twice; or a hash differs on real ARM64 or Safari (escalate **at once**, no second try); or three merged branches disagree. Use `low` for a single known bug.
- **Review:** Gemini Neon reads every diff against section 7.5.
- **First command in a new worktree:** `npm ci && npx playwright install chromium && bash script/test_fast`.
- **Inner loop:** `./script/test_fast` (needs no Blood and no download). **Before finishing:** `./script/test` (14 seconds on the seed), then `prove_it signal done`. Never edit `.claude/prove_it/config.json`, skip a hook, or use `--no-verify`.
- **Browser tests use `tests/serve.mjs`.** Any other helper stays inside your own test files. Do not share helpers between tickets.
- **Add tests by adding a file** named `tests/verify_<name>.mjs`. It takes an optional `--fast`, exits non-zero on failure and prints what differed. `--fast` finishes in 20 seconds and uses only files in the repo. Do not edit the test scripts.
- **A golden hash is never updated to make a test pass.** A changed hash is a stop-and-ask event.
- Before writing `.blood` code, read `.claude/skills/blood/SKILL.md` and `references/traps.md`.
- Never run two `blood build`s of one package at the same time **in one checkout**. Separate worktrees are safe: three building at once gave the right hash 9 times out of 9 **[M]**.
- No new dependency. No `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` or `eval`. No secrets.

---

### 7.1 Ticket 1: Engine, determinism core, cross-OS gate and CI

**Owner files:** see section 2 (T1). **Depends on:** Wave 0. **Model:** Sonnet 5.6 `high`.

**Why.** Every later claim rests on the same bits coming out everywhere. x86 is proven. ARM64 and Safari are not.

**Do this first:** push `ci.yml` (7.1.1) on a draft PR as your very first commit. The real ARM64 result decides whether the project launches as planned, so get it before polishing anything.

**Acceptance**

- [ ] `tests/verify_engine.mjs` (full) proves, against `golden/engine.json`:
  - [ ] all three models, greedy and sampled, WASM SIMD and native give the golden final hash; scalar as well for 260K and 15M
  - [ ] greedy `bl_all` starts with `greedy_all_logits_prefix`. These came from the *research* engine, so they are an outside check
  - [ ] batches of 1 and 8 give the same hash; all three self-tests pass
  - [ ] G1, G2, G3 as in section 3.5
  - [ ] with flag 1: `want = 1` → −6, a wrong prompt token → −6
  - [ ] every error code in 3.2 is produced at least once; after `E_NAN` the bit is undone and the engine gives the golden hash again
  - [ ] **D1 regression:** 100 mid-story flips on 260K with fixed seeds leave the text unchanged in at least 90. (With `% tot` this gives about 6.)
  - [ ] the WASM export list is exactly section 3.4; 0 imports; 0 heap allocations while decoding
  - [ ] the tokenizer matches `golden/tokenizer.json` on all texts (make it once with `golden/make_tokenizer_fixture.py`; use flag 2); SPM round-trips on both story models with `café 日本語 😀`; BPE returns −6 for `café`
- [ ] `--fast` runs the 260K part of the above
- [ ] `script/gate` passes on every engine file **on all three CI systems**. A test runs it on a fused object and expects exit 1, and on a missing file and expects exit 2
- [ ] `tests/browser_parity.mjs <chromium|firefox|webkit|safari>` opens `web/parity.html`, runs both WASM builds on 260K and 15M, compares golden hashes, prints the user agent and CPU, and **round-trips a 3,900-character `location.hash`**. The page lives in `web/` so that a phone can open it on the deployed site; it shows a large PASS or FAIL and the first 8 digits of each hash
- [ ] `ci.yml` is green in all 13 jobs, or the PR names the red one and what differs
- [ ] The Linux and macOS builds print whether their WASM bytes equal the committed file. A difference in bytes is a note; a difference in hashes is a failure

**Not in scope:** new exports, speed work, threads, any file in `web/js/`.

**Known risks**
- `llvm-objdump` on a real `.so`, `.dylib` and Mach-O program is untested **[X]**. If the language runtime itself holds a fused op or calls libm on ARM64, **do not loosen the pattern**. List the exact symbol names in the PR and ask.
- `safaridriver` on GitHub's `macos-15` is untested **[X]**. If it cannot start, that is exit 2: a red job, not a skipped one.

#### 7.1.1 `.github/workflows/ci.yml`

Syntax checked; **never run on GitHub [X]**.

```yaml
name: ci
on:
  push: { branches: [main] }
  pull_request:
permissions: { contents: read }
concurrency: { group: "ci-${{ github.ref }}", cancel-in-progress: true }
env: { BLOOD_VERSION: 0.0.23, LLVM_VERSION: "23" }
jobs:
  engine:                       # real x86-64 and real ARM64: build, gate, native = WASM = golden, all tests
    strategy:
      fail-fast: false
      matrix:
        include:
          - { os: ubuntu-latest, asset: linux-x86_64 }
          - { os: ubuntu-24.04-arm, asset: linux-arm64 }
          - { os: macos-15, asset: macos-arm64 }
    runs-on: ${{ matrix.os }}
    timeout-minutes: 40
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: 24, cache: npm }
      - name: Show the real CPU
        run: uname -m; (lscpu || sysctl -n machdep.cpu.brand_string) | head -20
      - name: LLVM tools
        run: |
          if [ "$RUNNER_OS" = macOS ]; then
            brew install llvm lld
            echo "$(brew --prefix llvm)/bin" >> "$GITHUB_PATH"; echo "$(brew --prefix lld)/bin" >> "$GITHUB_PATH"
          else
            curl -fsSL https://apt.llvm.org/llvm.sh -o llvm.sh && sudo bash llvm.sh "$LLVM_VERSION"
            sudo apt-get install -y "llvm-$LLVM_VERSION" "lld-$LLVM_VERSION"
            echo "/usr/lib/llvm-$LLVM_VERSION/bin" >> "$GITHUB_PATH"
          fi
      - name: Blood toolchain, checked against the release checksums
        env: { GH_TOKEN: "${{ github.token }}" }
        run: |
          gh release download "v$BLOOD_VERSION" -R anomalyco/blood -p "blood-$BLOOD_VERSION-${{ matrix.asset }}.tar.gz" -p SHA256SUMS.txt
          grep "${{ matrix.asset }}" SHA256SUMS.txt > sum.txt
          sha256sum -c sum.txt || shasum -a 256 -c sum.txt
          mkdir -p "$HOME/.blood" && tar xzf blood-*.tar.gz -C "$HOME/.blood" --strip-components=1
          echo "$HOME/.blood/bin" >> "$GITHUB_PATH"
      - run: npm ci && npx playwright install --with-deps chromium
      - run: node script/fetch_models.mjs
      - run: bash script/test
  browsers:                     # the committed .wasm files in every browser
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, ubuntu-24.04-arm, macos-15]
        browser: [chromium, firefox, webkit]
        include:
          - { os: macos-15, browser: safari }
    runs-on: ${{ matrix.os }}
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: node script/fetch_models.mjs stories260K stories15M-q4_0
      - if: matrix.browser != 'safari'
        run: npx playwright install --with-deps ${{ matrix.browser }}
      - name: Real Safari (Playwright's WebKit is not Safari)
        if: matrix.browser == 'safari'
        run: sudo safaridriver --enable
      - run: node tests/browser_parity.mjs ${{ matrix.browser }}
      - name: The page itself, once Ticket 3 has added its test
        if: matrix.browser != 'safari' && hashFiles('tests/verify_ui.mjs') != ''
        run: node tests/verify_ui.mjs --browser=${{ matrix.browser }}
```

No step may use `continue-on-error`.

---

### 7.2 Ticket 2: Receipt codec, bisector and worker runtime

**Owner files:** section 2 (T2). **Depends on:** Wave 0. **Model:** Sonnet 5.6 `high`.

**Why.** This layer decides whether we call a person's friend a liar. The seeded `receipt.js` and `bisector.js` already pass the matrix below. Keep that behaviour; add the worker around it.

**Acceptance**

- [ ] `worker-engine.js` implements section 5.4 exactly, including error codes
- [ ] When an undo is made to fail on purpose, `story`, `lie`, `forkChoices` and `link` all reject, and the next `load` works
- [ ] `script/record_demo.mjs` writes `web/data/recorded-demo.json`. It must produce **`rngSeed` 11: the word " park", step 25, layer 3 (shown as "layer 4 of 5"), 10 comparisons**, `tamper_spec { tensor: 38, layer: 3, at: 937961, flip: 64, step: 25 }` **[M]**. `tests/verify_seed.mjs` already checks that seed 11 draws this flip
- [ ] `tests/verify_protocol.mjs` (full) proves:
  - [ ] **0 false accusations** over every honest combination: SIMD and scalar × made/checked by either × no fork, one fork, three forks, greedy × `#f=`, `#r=` per layer, `#r=` per step × 260K and 15M; plus 135M on SIMD
  - [ ] **100 of 100 effective flips caught** on 260K and on 15M, mid-story, with fixed seeds, through a real encoded link. Layer named correctly 100 of 100. The exact-step and unchanged-text counts are printed, not asserted
  - [ ] an *inert* flip (honest trace) verifies as honest. Inert flips are counted and printed
  - [ ] an undeclared fork gives `forced_word` at the exact step; the same fork declared gives `verified`
  - [ ] every row of table 5.2, one test each, with a **real lie** as input for rows 2 to 11 and 13: none gives `tamper_detected`, none gives `verified`
  - [ ] every cut of a link, and 4,000 random one-character edits, give `ReceiptError`. None is accepted
  - [ ] `encodeFork` and `encodeTrace` give identical output with and without `tamper_spec`
  - [ ] `golden/links.json` decodes, replays and re-encodes to the same characters
  - [ ] link lengths: default story ≤ 2,000 for all three models; `#f=` ≤ 151 for the shared 135M chat prompt
  - [ ] an honest link checked right after a lie in the same worker is `verified`
- [ ] The worker is tested in real Chromium with Playwright, on `tests/serve.mjs`, which serves the site under `/blood-llm/` like Pages does: `load` from the site, second `load` from IndexedDB with the network blocked, corrupted cache entry recovered, IndexedDB blocked still works, wrong file → `model_hash`, `cancel` during `story` and during `lie` answered within 200 ms, a trap → `engine_error` then a clean `load`
- [ ] `--fast` runs the 260K part without a browser

**Not in scope:** DOM, copy, styles. `worker-engine.js` returns data, never sentences.

**Known risks**
- 135M traces are large in memory (32 links × 32 bytes × steps). Keep only the last honest and claimed run.

---

### 7.3 Ticket 3: Playground UI and Pages

**Owner files:** section 2 (T3). **Depends on:** Wave 0 (contract only). **Model:** Sonnet 5.6 `high`. **Merge gate:** passes against T2's real modules, not only the fake.

**Why.** The brief for the page is one sentence: a stranger understands it in 2 seconds and shares it in 60.

**Layout**
- One column up to 720 px. Two story cards side by side above that, stacked below.
- First screen at 375 × 667 px shows: the question, both cards, nothing else to press.
- Stories in the system serif stack (`ui-serif, Georgia, serif`), 18 px or more. Interface text in the system sans stack. Hashes in the system mono stack. **No web fonts, no images needed for understanding.**
- One accent colour per meaning: lie, honest, fork. Never colour alone: add a word or an icon with a label.

**Tokens** (contrast measured; all text pairs ≥ 4.5 : 1 **[M]**)

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#FBF8F1` | `#15130F` |
| `--card` | `#FFFFFF` | `#201D17` |
| `--ink` | `#1C1A16` | `#F4EFE4` |
| `--muted` | `#5E584C` | `#B9B1A0` |
| `--lie` | `#A62114` | `#FF9A8B` |
| `--ok` | `#1E6B3C` | `#7FD6A0` |
| `--fork` | `#1F4FA3` | `#9DBDFF` |
| `--line` (borders only, never text) | `#8A8373` | `#857D6C` |

**Screens**

| State | Must show |
|---|---|
| `guess` | *"One of these AIs was tampered with. Tap the liar."* Two cards with identical text. Label *"Recorded round"* |
| `reveal` | The beam plays `verdict.probes` over the liar's words, 250 ms per probe, then marks the word. *"Same words. Different AI."* · *"First word affected: 'park', layer 4 of 5."* · *"Found in 10 comparisons."* Then whether the guess was right. Button: *"Now make your own"* |
| `play` | The honest story, words tappable. Tapping opens up to 7 choices with percentages, plus *"Close"*. A choice grows a second timeline: shared words dim, new words in the fork colour. Text box: *"Start your own story"*. Model switch with sizes |
| `dare` | *"Send this to a friend. Can they tell?"* Two equal buttons: *"Send it honest"* · *"Hide one lie"*. After a choice: a readable preview, *"Copy link"*, and `navigator.share` if present. The link text never says which one it is |
| `landing` | Opened from a link. Trace link: the claimed story and *"Is this AI honest?"* with *"Honest"* and *"Liar"*. Short link: *"A friend shared this story"* and *"Check it"* |
| `checking` | Real progress: *"Re-running 48 words in your tab…"* with *Cancel* |
| `verdict` | The headline from table 5.2, then one line of detail, then *"What this proves"* (closed by default) and *"Dare someone back"* |

**"What this proves" text:** *"Your tab ran the same model with the same words and compared every number. A match means this exact story came from this exact model. It does not mean the story is true, and it does not say who sent it."*

**Acceptance**

- [ ] All seven states work with mouse, touch and keyboard only. Focus moves to each new headline. Results are announced through one `aria-live="polite"` region
- [ ] **Accusation guard:** a test feeds every verdict of table 5.2 to the page. On the `verdict` screen the words *liar, lie, caught, tampered, cheated* and the lie colour appear **only** for `tamper_detected`. Match whole words, or *earlier* and *believe* will trip it. (The `landing` buttons and *"Hide one lie"* come before any verdict, so they are exempt.)
- [ ] Trace links get the location line. When `layer` is `null` the page names the word only. When `step` is `null` it says *"The numbers don't match"* and names nothing
- [ ] `guess` can be tapped within 1 s on a throttled profile (4× CPU, Fast 4G), with no engine loaded. The first screen needs less than 100 KB gzipped, WASM and model not counted
- [ ] The live takeover changes only the label. The round finishes if the engine never loads. If the live hash differs from the recording, the label stays *"Recorded round"*, no accusation is shown, and the live features say this browser can't run them
- [ ] The 15M and 135M models never download without a click that shows their size. A shared link for a model not cached shows *"This story needs a 19 MB model"* and a button first
- [ ] A fork changes one word and keeps every earlier word. Prompt words cannot be forked
- [ ] `prefers-reduced-motion`: no beam and no movement; the result appears at once. Dark mode follows the system
- [ ] Touch targets ≥ 48 × 48 px for buttons. Words in the running text have ≥ 32 px line boxes and never overlap. Text can be zoomed to 200% without loss
- [ ] Contrast is computed from real styles in the test, both themes, all states: ≥ 4.5 : 1
- [ ] **All text goes through `textContent`.** A test puts `<img src=x onerror=…>` in the text box and in a link's prompt and finds no new element. A source check finds none of the banned calls of 7.0
- [ ] The CSP meta tag is present and no violation is logged:
  `default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://huggingface.co https://*.hf.co; worker-src 'self'; base-uri 'none'; form-action 'none'`
- [ ] `tests/verify_ui.mjs` takes `--browser=chromium|firefox|webkit` (default `chromium`). `ci.yml` already runs it on all three. Zero console errors in each
- [ ] Once T2 is merged, the test also plays the whole loop against the real worker and the 260K model
- [ ] The fake client in `tests/ui-fakes/` has exactly the methods of the real `EngineClient`. A test compares them once `web/js/worker-engine.js` exists
- [ ] README: what it is, how to run it (`npx http-server web` or any static server), what it does not prove, credits (1.5), model licences. LICENSE: MIT for our code
- [ ] Screenshots of all states, both themes, at 375 px and 1280 px, are in the PR

**Not in scope:** engine code, verdict logic, evals.

#### 7.3.1 `.github/workflows/pages.yml`

Deploys only what CI passed. Syntax checked; never run **[X]**.

```yaml
name: pages
on:
  workflow_run: { workflows: [ci], types: [completed], branches: [main] }
  workflow_dispatch:
permissions: { contents: read, pages: write, id-token: write }
concurrency: { group: pages, cancel-in-progress: false }
jobs:
  deploy:
    if: github.event_name == 'workflow_dispatch' || (github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push')
    runs-on: ubuntu-latest
    environment: { name: github-pages, url: "${{ steps.d.outputs.page_url }}" }
    steps:
      - uses: actions/checkout@v7
        with: { ref: "${{ github.event.workflow_run.head_sha || github.sha }}" }
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with: { path: web }
      - id: d
        uses: actions/deploy-pages@v5
```

---

### 7.4 Ticket 4: Verifiable BLiMP and grammar drawer (Wave 2)

**Owner files:** section 2 (T4). **Depends on:** T1, T2, T3 merged. **Model:** Sonnet 5.6 `high`.

**Why.** It answers *"what is a 135M model good for?"* with rows anyone can recompute, including the rows it gets wrong.

**Cut order if time runs short:** the grammar half goes first. BLiMP stays.

**The grammar module** is Blood's own `grammar` package, compiled; we write no grammar code. `grammar/package.blood` has one dependency, `Dep { name: "grammar", source: .Blood, allow_ffi: true, allow_callbacks: [ … ] }`. Run `blood pkg lock` once: it prints that exact line, with all 40 `bg_*` names. Paste it. Then:

```bash
cd grammar && blood pkg lock && blood pkg fetch
blood build grammar --target wasm32-unknown-unknown --emit cdylib --release --lto thin --opt 3 -o ../web/wasm/blood_grammar.wasm
```

Result here: 1,368,393 B, 444,156 B gzipped, 0 imports, SHA-256 `3a5e41652ef9004256a4ceaef835d8c6ce2606c696ad95c1060b09bc41d104f8` **[M]**. How to drive it: `gram2.mjs` in the research, Appendix B. Get token bytes from `Engine.pieces`.

**`web/data/eval-receipts.json`** (canonical JSON: keys sorted, no spaces, **no floating-point numbers**; a 64-bit score is stored as 16 hex digits of its bits, big-endian)

```ts
{ v: 1, abi: 1, engine_id, model_id: 3, gguf_sha256, tokenizer_sha256,
  sets: [
    { id: 'blimp', source, commit, licence: 'CC-BY-4.0', pairs: 2010, right: number, baseline_right: number, by_paradigm: [{ name, right, of }],
      rows: [{ id, good, bad, good_ids, bad_ids, good_lp, bad_lp, right: boolean, receipt_sha256 }] },
    { id: 'args', source, revision, licence: 'Apache-2.0', grammar_wasm_sha256, items: 100, free_right, grammar_right, grammar_valid, copy_rule_right,
      rows: [{ id, question, schema: string, schema_sha256, prompt_ids, free_ids, grammar_ids, valid, right, receipt_sha256 }] } ] }
```

- `schema` is a string holding the canonical JSON text of the schema. `schema_sha256` is the SHA-256 of that string in UTF-8.
- `receipt_sha256` is the SHA-256 of the canonical JSON of `{ set, abi, gguf_sha256, tokenizer_sha256, grammar_wasm_sha256, row }`. `set` is the set's id, `row` is the row without `receipt_sha256`, and `grammar_wasm_sha256` is `null` for BLiMP. `engine_id` is left out on purpose, so an engine rebuild does not break it.
- All hashing uses WebCrypto. The engine does not change.

**Acceptance**

- [ ] `grammar/make_receipts.mjs` recomputes everything from pinned data: BLiMP commit `3e56b06f`, BFCL dataset revision `61fc0608cfd831fcfbbaa676ebdfef0ed963eeda`, seed 20261226. The data files are not committed
- [ ] BLiMP: **1,587 of 2,010 (78.96%)**; word-frequency baseline 54.98%. Scoring: `bl_begin` with flags 0 and no prompt, then token 0 as BOS, `want = 1`, sum of `bl_logprob`, ties count as wrong
- [ ] Function arguments: 27 → 46 of 100 right, 100 valid, copy rule 24. **If a number comes out different, publish the new number and say so in the PR**
- [ ] The JSON holds 3 rows per BLiMP paradigm (201) and all 100 argument rows, and is under 400 KB gzipped
- [ ] `web/js/evals.js` exports `mountEvals(container)`. Each row has *"Re-run"*. It uses its own worker, `eval-worker.js`, built on `createEngine`, and the same IndexedDB cache. The model and the grammar module load only after a click that shows the size
- [ ] A re-run compares scores bit for bit (BLiMP) or tokens (arguments). A mismatch says *"Different result here"*, never *lie*
- [ ] The drawer states in plain sight: **54 of the 100 valid answers are wrong**; valid JSON is guaranteed by construction and is not the result; this is not an official score; the small model loses to a bag-of-words rule at choosing a tool name (75.0% against 90.5%)
- [ ] `tests/verify_evals.mjs`: full re-runs 20 fixed rows of each set; `--fast` checks hashes, schema and totals of the JSON and that the grammar module has 0 imports
- [ ] The page still works, and downloads nothing extra, while the drawer is closed

**Integration polish (lead, same wave):** play the whole loop on the deployed page; send one link between two devices; run section 9.

---

### 7.5 Review checklist (Gemini Neon)

1. Does the diff touch only its owner's files?
2. Did a golden value, a verdict code, an export or a limit change? Then reject, unless this file changed first.
3. Is there any path from a non-judging condition to an accusation? Try: old engine id, failed self-test, cut link, engine error, inert flip.
4. Does each new test fail when the code is reverted? Pick one and check.
5. Is there a skipped, softened or `continue-on-error` check?
6. Does text from a link or a user reach the page by anything but `textContent`?
7. Does the copy claim more than section 1.3 allows?

---

## 8. Commands

| Command | What it does | When |
|---|---|---|
| `./script/test_fast` | every `tests/verify_*.mjs --fast`, at the same time. No Blood, no network | inner loop |
| `./script/test` | Blood tests, check, lint; both WASM builds; native builds; the gate; every `verify_*.mjs` in full | before finishing |
| `./script/build_wasm.sh` | both WASM files and the manifest | after changing `eng/` |
| `./script/gate [files]` | section 3.6 | inside `script/test` |
| `node script/fetch_models.mjs [key…]` | pinned models into `models/` | once per worktree |
| `prove_it signal done` | the project's verification hooks | last step |

---

## 9. Stop rules and launch gate

### 9.1 Stop rules

| If this happens | Then |
|---|---|
| **A hash differs on real ARM64 or real Safari** | Stop feature work. Opus 5.5 `medium` gets 2 days. Not fixed: the page checks only on x86-64 and says so, or we do not launch. The self-test already stops wrong verdicts |
| **One false accusation, anywhere** | Launch is off until the cause is found and has a regression test |
| Fewer than 100 of 100 effective flips caught | Launch is off |
| Fewer than 4 of 5 testers can say what happened after one round | Replace the opening with one story and two buttons: *Ask the honest AI* / *Ask the AI with one flipped bit*. Test again with 5 new people |
| Testers do not fork a second time unasked | Move *Dare* directly after *Catch*, and make *Fork* secondary |
| The 15M download from Hugging Face fails or is blocked | Stay on 260K and say so. Do not add another host in a hurry |
| Ticket 4 is late | Launch without it. The drawer hides itself |

### 9.2 Launch gate: every line must be true

- [ ] CI green on `main`: `ubuntu-latest`, `ubuntu-24.04-arm`, `macos-15`; Chromium, Firefox, WebKit on all three; **real Safari**
- [ ] Native ARM64 = WASM = golden for all three models
- [ ] 100 of 100 effective one-bit lies caught on 260K and on 15M, right layer 100 of 100
- [ ] 0 false accusations across builds, link kinds, forks, forced engine mismatch, scoring mode and damaged links
- [ ] The gate's controls fire on every run; 0 fused ops, 0 libm symbols, 0 imports
- [ ] **One real iPhone and one real Android phone** pass `/parity.html` on the deployed site and open a full `#r=` link sent through a chat app
- [ ] Five first-time testers play the *Guess* opening without help. At least 4 can say what happened
- [ ] WCAG AA contrast in both themes; whole loop by keyboard; zero `innerHTML`; zero console errors
- [ ] The deployed page, not only localhost, passes the loop: guess → catch → fork → dare → open the link in another browser → right verdict
- [ ] Credits, limits and model licences are on the page

### 9.3 Decisions for Rishi

1. **The 260K model file.** The weights come from `karpathy/tinyllamas` (MIT). The GGUF copy we use comes from a repo with **no licence tag** and a note against production use. The plan is to self-host it with credit to the source. If you are not comfortable with that, convert the MIT original ourselves; that changes every 260K hash and belongs **before Wave 1**.
2. **The repo will be public** (Pages needs it on a free plan), and `research/` goes with it. Say so if any of it should stay private.

### 9.4 What nobody has tested yet

Real ARM64 · Safari · phones · the gate on a real `.so`, `.dylib` or Mach-O program · Blood builds on Linux and macOS · both workflows on GitHub · the worker, IndexedDB and every screen · the grammar module on ABI 1 · what chat apps do to a 1,900-character link.

---

## Appendix A. Seed files

These are the exact files that produced the **[M]** results. `core.patch` turns the research engine into the frozen one; `eng/src/core.blood` itself is taken from `research/blood-llm-consolidated-v2.md`, so it is not repeated here. The script below writes everything (section 6.1, step 1).

```js
// extract-seed
// Usage: node x.mjs PLAN.md RESEARCH.md OUTDIR    Writes the seed files. Never overwrites a file.
import fs from 'node:fs'
import path from 'node:path'
const [plan, research, out] = process.argv.slice(2)
const blocks = f => [...fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n').matchAll(/^<details><summary><code>(.+?)<\/code>, \d+ lines<\/summary>\n\n`{4}\w*\n([\s\S]*?)\n`{4}$/gm)].map(m => [m[1], m[2] + '\n'])
const core = blocks(research).filter(([p]) => p === 'eng/src/core.blood')
const all = [...core, ...blocks(plan)]
if (core.length !== 1 || all.length < 20) throw new Error('wrong input files')
const clash = all.map(([p]) => path.join(out, p)).filter(p => fs.existsSync(p))
if (clash.length) throw new Error('already there: ' + clash.join(', '))
for (const [p, text] of all) { const f = path.join(out, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, p.endsWith('.ps1') ? text.replaceAll('\n', '\r\n') : text) }
console.log(all.length, 'files written to', out)
// end
```

<details><summary><code>core.patch</code>, 311 lines</summary>

````diff
--- a/eng/src/core.blood
+++ b/eng/src/core.blood
@@ -1,4 +1,4 @@
-/// BLOOD-LLM verified core: GGUF in, logits + hash chain out. No unsafe, no imports, no host maths.
+/// ONE BIT LIAR verified core: GGUF in, logits + hash chain out. No unsafe, no imports, no host maths.
 namespace bl
 
 pub const E_HANDLE: i32 = -1
@@ -6,7 +6,7 @@
 pub const E_TENSOR: i32 = -3
 pub const E_FULL: i32 = -4
 /// A NaN or infinity reached a checked point. Same code on every target; nothing is hashed.
-pub const E_NONFINITE: i32 = -5
+pub const E_NAN: i32 = -5
 pub const E_ARG: i32 = -6
 
 priv const F32: u32 = 0
@@ -16,8 +16,13 @@
 priv const BMAX: u64 = 8
 priv const NONE: u32 = 0xffff_ffff
 priv const TOPK: u64 = 8
-/// "BLLM/W/1": separates these hashes from any other use of SHA-256.
-priv const DOMAIN: [u8; 8] = [66u8, 76u8, 76u8, 77u8, 47u8, 87u8, 47u8, 49u8]
+/// Bump when any golden hash changes, or when an existing export changes meaning. Adding an export does not bump it.
+pub const ABI: u32 = 1
+pub const RECEIPT_VERSION: u32 = 1
+/// The only scoring mode a receipt may use: every token, prompt included, is scored.
+pub const SCORE_ALL: u32 = 2
+/// "OBL/R/1" and a zero byte: separates these hashes from any other use of SHA-256.
+priv const DOMAIN: [u8; 8] = [79u8, 66u8, 76u8, 47u8, 82u8, 47u8, 49u8, 0u8]
 
 /// Every shape the forward pass needs, read from GGUF metadata. Nothing about a model is hard-coded.
 @derive(Copy)
@@ -52,7 +57,6 @@
     pub so: Vec<f32>
     pub cap: u64
     pub used: u64
-    pub last: u64
     pub cs: Vec<f32>
     pub kk: Vec<f32>
     pub vv: Vec<f32>
@@ -75,9 +79,11 @@
     pub hashing: bool
     pub sum_all: bool
     pub all: std.crypto.Sha256 // hash of every logit vector, for the cross-engine test
-    pub tap: Vec<f32> // residual stream after each layer, last token
-    pub steer: Vec<f32>
-    pub steer_layer: u64
+    pub tok: Tok
+    pub sha: [u8; 96] // gguf, tokenizer, config
+    pub prompt: Vec<u32>
+    pub seed: u64
+    pub temp: f32
     pub tid: Vec<u32> // top-8 per node
     pub tp: Vec<f32>
 }
@@ -358,7 +364,7 @@
     true
 }
 
-pub fn open(move g: Vec<u8>, slots: u64) -> Result<Engine, i32> {
+pub fn open(move g: Vec<u8>, gguf_sha: [u8], slots: u64) -> Result<Engine, i32> {
     let info = gguf.inspect(g, g.len())
     if !info.is_ok() { return .Err(E_GGUF) }
     let d = meta_u(g, "llama.embedding_length", 0u64)
@@ -366,9 +372,9 @@
     let kvh = meta_u(g, "llama.attention.head_count_kv", heads)
     let layers = meta_u(g, "llama.block_count", 0u64)
     let h = meta_u(g, "llama.feed_forward_length", 0u64)
-    if d == 0u64 || heads == 0u64 || kvh == 0u64 || layers == 0u64 || h == 0u64 || layers > 512u64 || d > 65536u64 || h > 262144u64 { return .Err(E_GGUF) }
-    if d % heads != 0u64 || heads % kvh != 0u64 || d / heads % 4u64 != 0u64 { return .Err(E_GGUF) }
     let .Some(te) = gguf.find_tensor(g, info, "token_embd.weight") else { return .Err(E_TENSOR) }
+    if d == 0u64 || heads == 0u64 || kvh == 0u64 || layers == 0u64 || h == 0u64 || layers > 512u64 || d > 65536u64 || h > 262144u64 || te.n_dims != 2u32 || te.dims[1] == 0u64 || te.dims[1] > 262144u64 { return .Err(E_GGUF) }
+    if d % heads != 0u64 || heads % kvh != 0u64 || d / heads % 4u64 != 0u64 { return .Err(E_GGUF) }
     let c = Config {
         d, h, layers, heads, kv_heads: kvh, hd: d / heads, vocab: te.dims[1],
         ctx: meta_u(g, "llama.context_length", 2048u64),
@@ -378,9 +384,18 @@
     let cap = std.num.max(slots, BMAX)
     let kvd = kvh * c.hd
     let w = std.num.max(d, h)
+    let sha: [u8; 96] = [0u8; 96]
+    let ts = tokenizer_hash(g)
+    let ch = config_hash(c)
+    for i in 0u64..32u64 {
+        sha[i] = gguf_sha[i]
+        sha[32u64 + i] = ts[i]
+        sha[64u64 + i] = ch[i]
+    }
+    let tok = tok_open(g)
     let e = Engine {
         c, g, t: Vec.with_capacity<Tensor>(3u64 + layers * 9u64), sw: Vec.new<f32>(), so: Vec.new<f32>(),
-        cap, used: 0u64, last: 0u64,
+        cap, used: 0u64,
         cs: Vec.filled<f32>(cap * c.hd, 0.0),
         kk: Vec.filled<f32>(cap * layers * kvd, 0.0), vv: Vec.filled<f32>(cap * layers * kvd, 0.0),
         parent: Vec.filled<u32>(cap, NONE), depth: Vec.filled<u32>(cap, 0u32), token: Vec.filled<u32>(cap, 0u32), path: Vec.filled<u32>(cap, 0u32),
@@ -390,7 +405,7 @@
         logits: Vec.filled<f32>(c.vocab, 0.0),
         leaf: Vec.filled<u8>(BMAX * (layers + 1u64) * 32u64, 0u8), chain: Vec.filled<u8>(cap * (layers + 2u64) * 32u64, 0u8),
         root: [0u8; 32], hashing: true, sum_all: false, all: std.crypto.Sha256.new(),
-        tap: Vec.filled<f32>(layers * d, 0.0), steer: Vec.filled<f32>(d, 0.0), steer_layer: layers,
+        tok: move tok, sha, prompt: Vec.new<u32>(), seed: 0u64, temp: 0.0,
         tid: Vec.filled<u32>(cap * TOPK, NONE), tp: Vec.filled<f32>(cap * TOPK, 0.0),
     }
     if !add_tensor(mut e, info, "token_embd.weight", c.vocab, d) { return .Err(E_TENSOR) }
@@ -412,7 +427,11 @@
         if !add_tensor(mut e, info, "blk.${l}.ffn_up.weight", h, d) { return .Err(E_TENSOR) }
         if !add_tensor(mut e, info, "blk.${l}.ffn_down.weight", d, h) { return .Err(E_TENSOR) }
     }
+    // rmsnorm reads raw f32 bytes, so every norm tensor must be F32: the final one and two per layer.
     if e.t[2].ty != F32 { return .Err(E_TENSOR) }
+    for l in 0u64..layers {
+        if e.t[3u64 + l * 9u64].ty != F32 || e.t[4u64 + l * 9u64].ty != F32 { return .Err(E_TENSOR) }
+    }
     let ln = std.f64.ln(c.theta.to_f64())
     for p in 0u64..cap {
         for i in 0u64..c.hd / 2u64 {
@@ -453,12 +472,40 @@
     for i in 0u64..32u64 { out[at + i] = d[i] }
 }
 
-/// Binds everything the run depends on into the first link of the chain.
-pub fn set_root(mut e: Engine, commitment: [u8]) {
+/// Starts a run. The canonical commitment is built here, never by the page:
+/// DOMAIN, version, abi, scoring mode, gguf / tokenizer / config hashes, seed, temperature in hundredths, prompt length, prompt ids.
+@overflow(wrap)
+pub fn begin(mut e: Engine, flags: u32, seed: u32, temp_centi: u32, ids: [u32]) -> i32 {
+    if temp_centi > 1000u32 || ids.len() > e.cap || (flags & 1u32 != 0u32 && ids.len() == 0u64) { return E_ARG }
+    for i in 0u64..ids.len() { if ids[i].to_u64() >= e.c.vocab { return E_ARG } }
+    e.used = 0u64
+    e.hashing = flags & 1u32 != 0u32
+    e.sum_all = flags & 2u32 != 0u32
+    e.all = std.crypto.Sha256.new()
+    e.seed = seed.to_u64()
+    e.temp = temp_centi.to_f32() / 100.0
+    e.prompt.clear()
     let h = std.crypto.Sha256.new()
+    let w: [u8; 4] = [0u8; 4]
     h.update(DOMAIN)
-    h.update(commitment)
+    let head = [RECEIPT_VERSION, ABI, SCORE_ALL]
+    for i in 0u64..3u64 {
+        put32(mut w, 0u64, head[i])
+        h.update(w)
+    }
+    h.update(e.sha)
+    let run = [seed, temp_centi, ids.len().to_u32()]
+    for i in 0u64..3u64 {
+        put32(mut w, 0u64, run[i])
+        h.update(w)
+    }
+    for i in 0u64..ids.len() {
+        e.prompt.push(ids[i])
+        put32(mut w, 0u64, ids[i])
+        h.update(w)
+    }
     e.root = h.finish()
+    0i32
 }
 
 /// SHA-256 over the canonical config words.
@@ -483,26 +530,6 @@
     h.finish()
 }
 
-/// Canonical commitment bytes: 4 hashes, seed, temperature bits, prompt length, prompt ids. All little-endian.
-pub fn commitment(wasm: [u8], gguf_sha: [u8], tok: [u8], cfg: [u8], seed: u64, temp: f32, ids: [u32]) -> Vec<u8> {
-    let b = Vec.with_capacity<u8>(144u64 + ids.len() * 4u64)
-    b.push_bytes(wasm)
-    b.push_bytes(gguf_sha)
-    b.push_bytes(tok)
-    b.push_bytes(cfg)
-    let w: [u8; 4] = [0u8; 4]
-    let head = [(seed & 0xffff_ffffu64).to_u32(), (seed >> 32u64).to_u32(), std.f32.to_bits(temp), ids.len().to_u32()]
-    for i in 0u64..4u64 {
-        put32(mut w, 0u64, head[i])
-        b.push_bytes(w)
-    }
-    for i in 0u64..ids.len() {
-        put32(mut w, 0u64, ids[i])
-        b.push_bytes(w)
-    }
-    b
-}
-
 // ---------- forward ----------
 
 @inline(never)
@@ -589,22 +616,15 @@
     quant(e.a, mut e.xq, mut e.xs, mut e.xt, n * c.h / 32u64 * 32u64)
     mat(e.g, e.sw, e.so, e.t[o + 8u64], e.a, e.xq, e.xs, e.xt, mut e.b, 0u64, d, n)
     for i in 0u64..n * d { e.f[i] = e.f[i] + e.b[i] }
-    if e.steer_layer == l {
-        for j in 0u64..n { for i in 0u64..d { e.f[j * d + i] = e.f[j * d + i] + e.steer[i] } }
-    }
     !nonfinite(e.f, 0u64, n * d)
 }
 
-/// Turns the residual at `x` (row `j`) into logits.
+/// Turns the residual at `off` into logits.
 @overflow(wrap)
-priv fn head(mut e: Engine, tapped: bool, off: u64) -> bool {
+priv fn head(mut e: Engine, off: u64) -> bool {
     let c = e.c
     let nm = e.t[2]
-    if tapped {
-        rmsnorm(e.tap, off, e.g[nm.at..nm.at + c.d * 4u64], mut e.nx, 0u64, c.d, c.eps)
-    } else {
-        rmsnorm(e.f, off, e.g[nm.at..nm.at + c.d * 4u64], mut e.nx, 0u64, c.d, c.eps)
-    }
+    rmsnorm(e.f, off, e.g[nm.at..nm.at + c.d * 4u64], mut e.nx, 0u64, c.d, c.eps)
     if nonfinite(e.nx, 0u64, c.d) { return false }
     quant(e.nx, mut e.xq, mut e.xs, mut e.xt, c.d / 32u64 * 32u64)
     mat(e.g, e.sw, e.so, e.t[1], e.nx, e.xq, e.xs, e.xt, mut e.logits, 0u64, c.vocab, 1u64)
@@ -613,6 +633,8 @@
 
 /// Evaluates up to 8 tokens after `parent` (NONE = start). One token and eight tokens run the same code.
 /// want: 0 = no logits, 1 = logits for the last token, 2 = logits for every token. Returns the last node.
+/// With hashing on, want must be SCORE_ALL and the first tokens must be the committed prompt, so a
+/// receipt that depends on the caller's scoring mode cannot be made.
 @overflow(wrap)
 pub fn eval(mut e: Engine, parent: u32, toks: [u32], want: u32) -> i32 {
     let c = e.c
@@ -622,7 +644,11 @@
     let first = e.used
     let np0 = if parent == NONE { 0u64 } else { e.depth[parent.to_u64()].to_u64() + 1u64 }
     if first + n > e.cap || np0 + n > c.ctx { return E_FULL }
-    for j in 0u64..n { if toks[j].to_u64() >= c.vocab { return E_ARG } }
+    if want > 2u32 || (e.hashing && want != SCORE_ALL) { return E_ARG }
+    for j in 0u64..n {
+        if toks[j].to_u64() >= c.vocab { return E_ARG }
+        if e.hashing && np0 + j < e.prompt.len() && toks[j] != e.prompt[np0 + j] { return E_ARG }
+    }
     let k = np0
     let at = parent
     while k > 0u64 {
@@ -636,7 +662,7 @@
     }
     let lv = c.layers + 1u64
     for l in 0u64..c.layers {
-        if !layer(mut e, l, first, n, np0) { return E_NONFINITE }
+        if !layer(mut e, l, first, n, np0) { return E_NAN }
         if e.hashing {
             for j in 0u64..n {
                 let h = std.crypto.Sha256.new()
@@ -644,16 +670,20 @@
                 put_digest(mut h, mut e.leaf, (j * lv + l) * 32u64)
             }
         }
-        for i in 0u64..c.d { e.tap[l * c.d + i] = e.f[(n - 1u64) * c.d + i] }
     }
     for j in 0u64..n {
         let nd = first + j
         e.parent[nd] = if j == 0u64 { parent } else { (nd - 1u64).to_u32() }
         e.depth[nd] = (np0 + j).to_u32()
         e.token[nd] = toks[j]
+        // Slots are reused, so an old run's choices must not survive in an unscored node.
+        for k in 0u64..TOPK {
+            e.tid[nd * TOPK + k] = NONE
+            e.tp[nd * TOPK + k] = 0.0
+        }
         let on = want == 2u32 || (want == 1u32 && j + 1u64 == n)
         if on {
-            if !head(mut e, false, j * c.d) { return E_NONFINITE }
+            if !head(mut e, j * c.d) { return E_NAN }
             top8(mut e, nd)
         }
         if e.hashing {
@@ -665,8 +695,7 @@
         if on && e.sum_all { feed(mut e.all, e.logits, 0u64, c.vocab) }
     }
     e.used = first + n
-    e.last = e.used - 1u64
-    e.last.to_i32()
+    (e.used - 1u64).to_i32()
 }
 
 /// chain[0] = H(previous step, token, position); chain[l+1] = H(chain[l], leaf[l]); the last one is the step hash.
@@ -766,10 +795,30 @@
         w[k] = (std.f32.exp((std.f32.ln(e.tp[o + k]) - l0) / temp) * 4294967295.0).to_u64()
         tot += w[k]
     }
-    let r = mix(seed ^ mix(e.depth[nd].to_u64())) % tot
+    // Every weight can round to 0 or the node can be unscored; never divide by zero.
+    if tot == 0u64 { return e.tid[o] }
+    // Scale, never "% tot": a remainder jumps when tot moves by 1, so one flipped bit would reroll every word.
+    // tot < 2^35 and the draw is 29 bits, so the product fits in 64 bits.
+    let r = ((mix(seed ^ mix(e.depth[nd].to_u64())) >> 35u64) * tot) >> 29u64
     for k in 0u64..TOPK {
         if r < w[k] { return e.tid[o + k] }
         r = r - w[k]
     }
     e.tid[o]
 }
+
+// ---------- tampering ----------
+
+/// True if byte `at` of the GGUF is a weight the forward pass reads in place (not a block scale or offset).
+@overflow(wrap)
+pub fn payload(e: Engine, at: u64) -> bool {
+    for i in 0u64..e.t.len() {
+        let t = e.t[i]
+        let rb = row_bytes(t.ty, t.cols)
+        if at < t.at || at >= t.at + rb * t.rows { continue }
+        if t.ty == F32 { return true }
+        let bb = row_bytes(t.ty, 32u64)
+        return (at - t.at) % bb >= (if t.ty == Q4_1 { 4u64 } else { 2u64 })
+    }
+    false
+}
````

</details>

<details><summary><code>eng/package.blood</code>, 7 lines</summary>

````rust
Package {
    name: "bl"
    entry: "bl.main"
    caps: [.Env, .Fs, .Stdio]
    deps: [ Dep { name: "gguf", source: .Blood } ]
    ffi: Ffi { symbols: ["bl_*"] }
}
````

</details>

<details><summary><code>eng/package.lock</code>, 13 lines</summary>

````rust
Lock {
  deps: [
    LockedDep {
      name: "gguf"
      url: "https://github.com/anomalyco/blood.git"
      version: "0.1.0"
      ref: "refs/tags/v0.0.23"
      commit: "f3fc22cb0beab5bef698feaf274a7d472deb61af"
      hash: "blake3:baea905aebcc0260692b7b0fca184ca07e7a09d6f04e16379a5e0fc1b4531727"
      path: "pkg/gguf"
    }
  ]
}
````

</details>

<details><summary><code>eng/src/exports.blood</code>, 238 lines</summary>

````rust
/// Thin C ABI. Every function takes an opaque handle; errors are negative. No export takes a float.
namespace bl

priv struct Staged { bytes: Vec<u8>, sha: std.crypto.Sha256 }

@export("bl_abi")
pub fn bl_abi() -> u32 { ABI }

@export("bl_new")
pub fn bl_new(bytes: u32) -> u64 {
    match std.hot.try_box_new<Staged>(Staged { bytes: Vec.with_capacity<u8>(bytes.to_u64()), sha: std.crypto.Sha256.new() }) { .Ok(h) => h, .Err(_) => 0u64 }
}

/// Copies one chunk of the GGUF in and hashes it on the way.
@export("bl_append")
pub fn bl_append(h: u64, chunk: [u8]) -> i32 {
    let .Some(s) = std.hot.try_box_take<Staged>(h) else { return E_HANDLE }
    s.bytes.push_bytes(chunk)
    s.sha.update(chunk)
    let _ = std.hot.try_box_put<Staged>(h, move s)
    0i32
}

/// Consumes the staged bytes, even on error. The engine handle goes to `out[0]`.
@export("bl_open")
pub fn bl_open(h: u64, slots: u32, mut out: [u64]) -> i32 {
    let .Some(Staged { bytes, sha }) = std.hot.try_box_into_inner<Staged>(h) else { return E_HANDLE }
    if out.len() < 1u64 || slots > 4096u32 { return E_ARG }
    let d = sha.finish()
    match open(move bytes, d, slots.to_u64()) {
        .Ok(e) => match std.hot.try_box_new<Engine>(move e) {
            .Ok(x) => { out[0] = x
                0i32 }
            .Err(_) => E_ARG
        }
        .Err(c) => c
    }
}

@export("bl_free")
pub fn bl_free(h: u64) { let _ = std.hot.try_box_into_inner<Engine>(h) }

/// cfg: d, h, layers, heads, kv_heads, head_dim, vocab, ctx. sha: gguf, tokenizer, config (32 bytes each).
@export("bl_info")
pub fn bl_info(h: u64, mut cfg: [u32], mut sha: [u8]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let ok = cfg.len() >= 8u64 && sha.len() >= 96u64
    if ok {
        let c = e.c
        let v = [c.d, c.h, c.layers, c.heads, c.kv_heads, c.hd, c.vocab, c.ctx]
        for i in 0u64..8u64 { cfg[i] = v[i].to_u32() }
        for i in 0u64..96u64 { sha[i] = e.sha[i] }
    }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    if ok { 0i32 } else { E_ARG }
}

/// Clears the token tree and binds the run. flags: 1 = make a receipt, 2 = also hash every logit vector (tests).
@export("bl_begin")
pub fn bl_begin(h: u64, flags: u32, seed: u32, temp_centi: u32, ids: [u32]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let r = begin(mut e, flags, seed, temp_centi, ids)
    let _ = std.hot.try_box_put<Engine>(h, move e)
    r
}

@export("bl_eval")
pub fn bl_eval(h: u64, parent: u32, toks: [u32], want: u32) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let r = eval(mut e, parent, toks, want)
    let _ = std.hot.try_box_put<Engine>(h, move e)
    r
}

/// Forgets every node from `keep` on. Lets a caller reuse slots after trying a branch.
@export("bl_trim")
pub fn bl_trim(h: u64, keep: u32) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    if keep.to_u64() < e.used { e.used = keep.to_u64() }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    0i32
}

/// The next token after `node`, from the seed and temperature given to bl_begin.
@export("bl_choose")
pub fn bl_choose(h: u64, node: u32) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let n = node.to_u64()
    let r = if n < e.used && e.tid[n * TOPK] != NONE { sample(e, n, e.seed, e.temp).to_i32() } else { E_ARG }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    r
}

@export("bl_top8")
pub fn bl_top8(h: u64, node: u32, mut ids: [u32], mut p: [f32]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let n = node.to_u64()
    let ok = n < e.used && ids.len() >= TOPK && p.len() >= TOPK && e.tid[n * TOPK] != NONE
    if ok {
        for k in 0u64..TOPK {
            ids[k] = e.tid[n * TOPK + k]
            p[k] = e.tp[n * TOPK + k]
        }
    }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    if ok { 0i32 } else { E_ARG }
}

/// The (layers + 2) chain links of one step, 32 bytes each. The last one is the step hash.
@export("bl_chain")
pub fn bl_chain(h: u64, node: u32, mut out: [u8]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let w = (e.c.layers + 2u64) * 32u64
    let ok = e.hashing && node.to_u64() < e.used && out.len() >= w
    if ok { for i in 0u64..w { out[i] = e.chain[node.to_u64() * w + i] } }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    if ok { 0i32 } else { E_ARG }
}

@export("bl_root")
pub fn bl_root(h: u64, mut out: [u8]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let ok = out.len() >= 32u64
    if ok { for i in 0u64..32u64 { out[i] = e.root[i] } }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    if ok { 0i32 } else { E_ARG }
}

/// ln p(tok) under the most recent scored step. A real answer is <= 0, so 1.0 means a bad handle or token.
@export("bl_logprob")
pub fn bl_logprob(h: u64, tok: u32) -> f64 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return 1.0 }
    let r: f64 = if tok.to_u64() < e.c.vocab { logprob(e, tok) } else { 1.0 }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    r
}

/// Best token allowed by a bit mask (one bit per token id); lowest id wins a tie. E_ARG if nothing is allowed.
@export("bl_masked_argmax")
@overflow(wrap)
pub fn bl_masked_argmax(h: u64, mask: [u32]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let r = E_ARG
    let m: f32 = 0.0
    if mask.len() * 32u64 >= e.c.vocab {
        for i in 0u64..e.c.vocab {
            if (mask[i / 32u64] >> (i % 32u64).to_u32()) & 1u32 != 0u32 && (r < 0i32 || e.logits[i] > m) {
                m = e.logits[i]
                r = i.to_i32()
            }
        }
    }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    r
}

/// Tensor idx: 0 emb, 1 out, 2 out_norm, then 3 + layer * 9 + (attn_norm ffn_norm q k v o gate up down).
/// out: type (0 F32, 2 Q4_0, 3 Q4_1, 8 Q8_0), rows, cols, byte offset in the file.
@export("bl_tensor")
pub fn bl_tensor(h: u64, idx: u32, mut out: [u32]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let ok = idx.to_u64() < e.t.len() && out.len() >= 4u64
    if ok {
        let t = e.t[idx.to_u64()]
        let v = [t.ty.to_u64(), t.rows, t.cols, t.at]
        for i in 0u64..4u64 { out[i] = v[i].to_u32() }
    }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    if ok { 0i32 } else { E_ARG }
}

/// The lie: XORs one weight byte in memory. Same call again undoes it. Only weight payload bytes are accepted.
/// Block scales and offsets are decoded once at open, so flipping them here would silently do nothing: E_ARG.
@export("bl_poke")
pub fn bl_poke(h: u64, at: u32, flip: u32) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let ok = flip > 0u32 && flip < 256u32 && payload(e, at.to_u64())
    if ok { e.g[at.to_u64()] = e.g[at.to_u64()] ^ flip.to_u8() }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    if ok { 0i32 } else { E_ARG }
}

/// Text (UTF-8) to ids. Returns the count, E_FULL if `out` is too small, E_ARG for text this model cannot take.
@export("bl_encode")
pub fn bl_encode(h: u64, text: [u8], flags: u32, mut out: [u32]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let r = match encode(e.tok, e.g, text, flags) {
        .Ok(w) => if w.len() > out.len() { E_FULL } else {
            for i in 0u64..w.len() { out[i] = w[i] }
            w.len().to_i32()
        }
        .Err(c) => c
    }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    r
}

/// Ids to raw bytes. Returns the byte count, E_FULL if `out` is too small, E_ARG for an unknown id.
@export("bl_decode")
pub fn bl_decode(h: u64, ids: [u32], mut out: [u8]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let r = match decode(e.tok, e.g, ids) {
        .Ok(w) => if w.len() > out.len() { E_FULL } else {
            for i in 0u64..w.len() { out[i] = w[i] }
            w.len().to_i32()
        }
        .Err(c) => c
    }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    r
}

// ---------- test hooks: verify_engine.mjs only, never called by the page ----------

/// SHA-256 of every logit vector so far (needs bl_begin flag 2). Independent of the receipt format.
@export("bl_all")
pub fn bl_all(h: u64, mut out: [u8]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let ok = out.len() >= 32u64
    if ok {
        let d: [u8; 32] = [0u8; 32]
        e.all.finish_into(mut d)
        for i in 0u64..32u64 { out[i] = d[i] }
    }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    if ok { 0i32 } else { E_ARG }
}

@export("bl_allocs")
pub fn bl_allocs() -> u64 { std.perf.heap_allocs() }

/// Edge-input probe for the maths functions the engine uses.
@export("bl_math")
pub fn bl_math(k: u32, x: [f32], mut out: [f32]) {
    for i in 0u64..std.num.min(x.len(), out.len()) {
        out[i] = if k == 0u32 { std.f32.exp(x[i]) } else if k == 1u32 { std.f32.ln(x[i]) } else if k == 2u32 { std.f64.exp(x[i].to_f64()).to_f32() } else if k == 3u32 { std.f64.sin(x[i].to_f64()).to_f32() } else if k == 4u32 { std.f64.cos(x[i].to_f64()).to_f32() } else if k == 5u32 { x[i].sqrt() } else { half(std.f32.to_bits(x[i]) & 0xffffu32) }
    }
}
````

</details>

<details><summary><code>eng/src/main.blood</code>, 61 lines</summary>

````rust
/// Native replayer: bl MODEL.gguf GEN SEED TEMP_CENTI IDS [IDS...]   (IDS = comma-separated token ids)
/// Prints "<final step hash> <all-logits hash> <generated ids>" per prompt, for native = WASM checks.
namespace bl

priv fn hex(x: [u8]) -> str {
    let s = ""
    for i in 0u64..x.len() {
        let v = x[i].to_u64()
        s.push("0123456789abcdef"[v / 16u64..v / 16u64 + 1u64])
        s.push("0123456789abcdef"[v % 16u64..v % 16u64 + 1u64])
    }
    s
}

pub fn main() -> u8 fails { std.sys.IoError, std.Malformed, std.Overflow } {
    provide { std.sys.Host } {
        let a = std.os.args()
        if a.len() < 5u64 {
            std.sys.Stdio.eprintln("usage: bl MODEL.gguf GEN SEED TEMP_CENTI IDS [IDS...]")
            return 2u8
        }
        let bytes = std.sys.Fs.read(a[0])?
        let gsha = std.crypto.sha256(bytes)
        let gen = std.num.parse_u64(a[1])?
        let seed = std.num.parse_u64(a[2])?.to_u32()
        let temp = std.num.parse_u64(a[3])?.to_u32()
        let .Ok(e) = open(move bytes, gsha, 512u64) else {
            std.sys.Stdio.eprintln("open failed")
            return 3u8
        }
        let w = (e.c.layers + 2u64) * 32u64
        for k in 4u64..a.len() {
            let ids: Vec<u32> = []
            for p in a[k].split(",") { ids.push(std.num.parse_u64(p)?.to_u32()) }
            let r = begin(mut e, 3u32, seed, temp, ids)
            let i: u64 = 0
            while r >= 0i32 && i < ids.len() {
                r = eval(mut e, if i == 0u64 { NONE } else { r.to_u32() }, ids[i..i + 1u64], SCORE_ALL)
                i += 1u64
            }
            let line = ""
            for n in 0u64..gen {
                if r < 0i32 { break }
                let t = sample(e, r.to_u64(), e.seed, e.temp)
                if n > 0u64 { line.push(",") }
                line.push("${t}")
                let one = [t]
                r = eval(mut e, r.to_u32(), one, SCORE_ALL)
            }
            if r < 0i32 {
                std.sys.Stdio.eprintln("error ${r}")
                return 4u8
            }
            let at = (r.to_u64() + 1u64) * w - 32u64
            let d: [u8; 32] = [0u8; 32]
            e.all.finish_into(mut d)
            std.sys.Stdio.write_out("${hex(e.chain[at..at + 32u64])} ${hex(d)} ${line}\n")?
        }
        0u8
    }
}
````

</details>

<details><summary><code>eng/src/tests.blood</code>, 58 lines</summary>

````rust
/// Pure-function tests. Whole-model checks live in tests/verify_engine.mjs.
namespace bl

test "abi and receipt constants are frozen" {
    assert bl_abi() == 1u32
    assert RECEIPT_VERSION == 1u32
    assert SCORE_ALL == 2u32
    assert E_NAN == -5i32
    assert E_ARG == -6i32
}

test "half decodes signed zero, subnormal, one and infinity" {
    assert std.f32.to_bits(half(0x8000u32)) == 0x8000_0000u32
    assert std.f32.to_bits(half(0x0001u32)) == 0x3380_0000u32
    assert half(0x3c00u32) == 1.0
    assert std.f32.to_bits(half(0x7c00u32)) == 0x7f80_0000u32
}

test "argmax gives a tie to the lowest id" {
    let x: [f32; 4] = [1.0, 3.0, 3.0, 2.0]
    assert argmax(x) == 1u32
}

test "nonfinite sees infinity and a NaN payload" {
    let x = [1.0f32, std.f32.from_bits(0xffc1_2345u32)]
    assert nonfinite(x, 0u64, 2u64)
    assert !nonfinite(x, 0u64, 1u64)
    let y = [std.f32.from_bits(0x7f80_0000u32)]
    assert nonfinite(y, 0u64, 1u64)
}

test "a file that is not a GGUF gives E_GGUF" {
    let g: Vec<u8> = Vec.filled<u8>(64u64, 0u8)
    let sha: [u8; 32] = [0u8; 32]
    match open(move g, sha, 8u64) {
        .Ok(_) => { assert false }
        .Err(c) => { assert c == E_GGUF }
    }
}

test "a bad handle gives E_HANDLE" {
    let ids = [1u32]
    assert bl_eval(12345u64, 0u32, ids, 0u32) == E_HANDLE
    assert bl_choose(12345u64, 0u32) == E_HANDLE
}

test "words split the way SmolLM2 splits them" {
    let ends = [3u64, 7u64, 8u64, 9u64, 11u64]
    let x = std.bytes.of_str("I'm sure42 !")
    assert word_end(x, 0u64) == 1u64
    assert word_end(x, 1u64) == ends[0]
    assert word_end(x, 3u64) == 8u64
    assert word_end(x, 8u64) == ends[3]
    assert word_end(x, 10u64) == 12u64
    // Two spaces: before a letter the second one joins the word; before a digit both stay together.
    assert word_end(std.bytes.of_str("  a"), 0u64) == 1u64
    assert word_end(std.bytes.of_str("  7"), 0u64) == 2u64
}
````

</details>

<details><summary><code>eng/src/tokenizer.blood</code>, 342 lines</summary>

````rust
/// SentencePiece and byte-level BPE, read from the GGUF. The page never tokenizes in JavaScript.
namespace bl

priv const SPM: u32 = 1
priv const BPE: u32 = 2
/// Longest text one bl_encode call accepts, in bytes.
pub const TEXT_MAX: u64 = 4096

pub struct Tok {
    pub kind: u32 // 0 = no usable tokenizer in the file
    pub at: Vec<u32> // byte offset and length of every piece inside the GGUF
    pub len: Vec<u32>
    pub ty_at: u64 // i32 token types; 0 = absent
    pub sc_at: u64 // f32 scores (SPM only)
    pub slot: Vec<u32> // piece -> id + 1, open addressing
    pub pair: Vec<u64> // (left << 32 | right) + 1, open addressing (BPE only)
    pub rank: Vec<u32>
    pub into: Vec<u32>
    pub ctl: Vec<u32> // control token ids
    pub byte: Vec<u32> // byte value -> id
    pub bos: u32
}

@overflow(wrap)
priv fn le32(g: [u8], at: u64) -> u32 {
    g[at].to_u32() | (g[at + 1u64].to_u32() << 8u32) | (g[at + 2u64].to_u32() << 16u32) | (g[at + 3u64].to_u32() << 24u32)
}

@overflow(wrap)
priv fn fnv(h: u32, x: [u8]) -> u32 {
    let v = h
    for i in 0u64..x.len() { v = (v ^ x[i].to_u32()) * 16777619u32 }
    v
}

priv fn same(a: [u8], b: [u8]) -> bool {
    if a.len() != b.len() { return false }
    for i in 0u64..a.len() { if a[i] != b[i] { return false } }
    true
}

/// Id of the piece a ++ b, or NONE.
@overflow(wrap)
priv fn lookup(k: Tok, g: [u8], a: [u8], b: [u8]) -> u32 {
    let mask = k.slot.len() - 1u64
    let i = fnv(fnv(2166136261u32, a), b).to_u64() & mask
    let n = a.len() + b.len()
    while k.slot[i] != 0u32 {
        let id = (k.slot[i] - 1u32).to_u64()
        let p = k.at[id].to_u64()
        if k.len[id].to_u64() == n && same(g[p..p + a.len()], a) && same(g[p + a.len()..p + n], b) { return id.to_u32() }
        i = (i + 1u64) & mask
    }
    NONE
}

@overflow(wrap)
priv fn pair_slot(k: Tok, key: u64) -> u64 {
    let mask = k.pair.len() - 1u64
    let i = mix(key) & mask
    while k.pair[i] != 0u64 && k.pair[i] != key { i = (i + 1u64) & mask }
    i
}

priv fn pow2(n: u64) -> u64 {
    let c: u64 = 16
    while c < n * 2u64 { c = c * 2u64 }
    c
}

/// GPT-2's printable stand-in for a byte.
priv fn stand_in(b: u32) -> u32 {
    if b <= 32u32 { return b + 256u32 }
    if b >= 127u32 && b <= 160u32 { return b + 162u32 }
    if b == 173u32 { return 323u32 }
    b
}

pub fn tok_empty() -> Tok {
    Tok { kind: 0u32, at: Vec.new<u32>(), len: Vec.new<u32>(), ty_at: 0u64, sc_at: 0u64, slot: Vec.new<u32>(), pair: Vec.new<u64>(), rank: Vec.new<u32>(), into: Vec.new<u32>(), ctl: Vec.new<u32>(), byte: Vec.new<u32>(), bos: NONE }
}

/// Builds the lookup tables. An unknown or damaged tokenizer gives kind 0; the model still runs on ids.
@overflow(wrap)
pub fn tok_open(g: [u8]) -> Tok {
    let k = tok_empty()
    let .Some(model) = gguf.get_str_span(g, "tokenizer.ggml.model") else { return k }
    let name = g[model.offset..model.offset + model.len]
    let kind = if same(name, std.bytes.of_str("llama")) { SPM } else if same(name, std.bytes.of_str("gpt2")) { BPE } else { 0u32 }
    let .Some(ps) = gguf.get_array_info(g, "tokenizer.ggml.tokens") else { return k }
    if kind == 0u32 || ps.elem_type != .String || ps.count == 0u64 || ps.count > 262144u64 { return k }
    if gguf.get_array_info(g, "tokenizer.ggml.token_type") is .Some(ty) { if ty.count == ps.count { k.ty_at = ty.data_offset } }
    if gguf.get_array_info(g, "tokenizer.ggml.scores") is .Some(sc) { if sc.count == ps.count { k.sc_at = sc.data_offset } }
    if k.ty_at == 0u64 || (kind == SPM && k.sc_at == 0u64) { return k }
    k.slot = Vec.filled<u32>(pow2(ps.count), 0u32)
    let mask = k.slot.len() - 1u64
    let p = ps.data_offset
    for id in 0u64..ps.count {
        let .Some(r) = gguf.read_str_span(g, p, 65535u64) else { return k }
        k.at.push(r.span.offset.to_u32())
        k.len.push(r.span.len.to_u32())
        let i = fnv(2166136261u32, g[r.span.offset..r.span.offset + r.span.len]).to_u64() & mask
        while k.slot[i] != 0u32 { i = (i + 1u64) & mask }
        k.slot[i] = id.to_u32() + 1u32
        if le32(g, k.ty_at + id * 4u64) == 3u32 { k.ctl.push(id.to_u32()) }
        p = r.next
    }
    if gguf.get_u32(g, "tokenizer.ggml.bos_token_id") is .Some(b) { k.bos = b }
    let none: [u8; 0] = []
    for b in 0u32..256u32 {
        let id = NONE
        if kind == SPM {
            let hx = std.bytes.of_str("0123456789ABCDEF")
            let s = [60u8, 48u8, 120u8, hx[(b >> 4u32).to_u64()], hx[(b & 15u32).to_u64()], 62u8]
            id = lookup(k, g, s, none)
        } else {
            let c = stand_in(b)
            if c < 128u32 {
                let s = [c.to_u8()]
                id = lookup(k, g, s, none)
            } else {
                let s = [(0xc0u32 | (c >> 6u32)).to_u8(), (0x80u32 | (c & 63u32)).to_u8()]
                id = lookup(k, g, s, none)
            }
        }
        k.byte.push(id)
    }
    if kind == BPE {
        let .Some(ms) = gguf.get_array_info(g, "tokenizer.ggml.merges") else { return k }
        if ms.elem_type != .String || ms.count > 1048576u64 { return k }
        let n = pow2(ms.count)
        k.pair = Vec.filled<u64>(n, 0u64)
        k.rank = Vec.filled<u32>(n, 0u32)
        k.into = Vec.filled<u32>(n, 0u32)
        let q = ms.data_offset
        for m in 0u64..ms.count {
            let .Some(r) = gguf.read_str_span(g, q, 65535u64) else { return k }
            let s = g[r.span.offset..r.span.offset + r.span.len]
            let c: u64 = 0
            while c < s.len() && s[c] != 32u8 { c += 1u64 }
            if c == 0u64 || c + 1u64 >= s.len() { return k }
            let a = lookup(k, g, s[0u64..c], none)
            let b = lookup(k, g, s[c + 1u64..s.len()], none)
            let t = lookup(k, g, s[0u64..c], s[c + 1u64..s.len()])
            if a == NONE || b == NONE || t == NONE { return k }
            let key = ((a.to_u64() << 32u64) | b.to_u64()) + 1u64
            let i = pair_slot(k, key)
            if k.pair[i] == 0u64 {
                k.pair[i] = key
                k.rank[i] = m.to_u32()
                k.into[i] = t
            }
            q = r.next
        }
    }
    k.kind = kind
    k
}

/// Repeatedly joins the best adjacent pair in w[from..]; the leftmost pair wins a tie.
@overflow(wrap)
priv fn join(k: Tok, g: [u8], mut w: Vec<u32>, from: u64) {
    loop {
        let at = NONE.to_u64()
        let to = NONE
        let best: f32 = 0.0
        let low = NONE
        for i in from..w.len() - 1u64 {
            if k.kind == BPE {
                let s = pair_slot(k, ((w[i].to_u64() << 32u64) | w[i + 1u64].to_u64()) + 1u64)
                if k.pair[s] != 0u64 && k.rank[s] < low {
                    low = k.rank[s]
                    at = i
                    to = k.into[s]
                }
            } else {
                let a = w[i].to_u64()
                let b = w[i + 1u64].to_u64()
                let t = lookup(k, g, g[k.at[a].to_u64()..(k.at[a] + k.len[a]).to_u64()], g[k.at[b].to_u64()..(k.at[b] + k.len[b]).to_u64()])
                if t == NONE { continue }
                let s = std.f32.from_bits(le32(g, k.sc_at + t.to_u64() * 4u64))
                if to == NONE || s > best {
                    best = s
                    at = i
                    to = t
                }
            }
        }
        if to == NONE { return }
        w[at] = to
        for i in at + 1u64..w.len() - 1u64 { w[i] = w[i + 1u64] }
        let _ = w.pop() catch { NotFound { .. } => 0u32 }
    }
}

priv fn letter(b: u8) -> bool { (b >= 65u8 && b <= 90u8) || (b >= 97u8 && b <= 122u8) }
priv fn digit(b: u8) -> bool { b >= 48u8 && b <= 57u8 }
priv fn space(b: u8) -> bool { b == 32u8 || (b >= 9u8 && b <= 13u8) }

/// End of the next GPT-2 style word starting at i. ASCII only; the caller checks.
@overflow(wrap)
priv fn word_end(x: [u8], i: u64) -> u64 {
    let n = x.len()
    if x[i] == 39u8 && i + 1u64 < n {
        let c = x[i + 1u64]
        if c == 115u8 || c == 116u8 || c == 109u8 || c == 100u8 { return i + 2u64 }
        if i + 2u64 < n {
            let d = x[i + 2u64]
            if (c == 114u8 && d == 101u8) || (c == 118u8 && d == 101u8) || (c == 108u8 && d == 108u8) { return i + 3u64 }
        }
    }
    let j = if x[i] == 32u8 && i + 1u64 < n { i + 1u64 } else { i }
    if letter(x[j]) {
        while j < n && letter(x[j]) { j += 1u64 }
        return j
    }
    if digit(x[i]) { return i + 1u64 }
    if !space(x[j]) && !digit(x[j]) {
        while j < n && !space(x[j]) && !letter(x[j]) && !digit(x[j]) { j += 1u64 }
        return j
    }
    j = i
    while j < n && space(x[j]) { j += 1u64 }
    // The last space belongs to the next word, unless a digit follows: digits are split off first.
    if j < n && j - i > 1u64 && !digit(x[j]) { j - 1u64 } else { j }
}

/// Text to ids. flags: 1 = start with the BOS token, 2 = read control tokens such as <|im_start|> in the text.
@overflow(wrap)
pub fn encode(k: Tok, g: [u8], x: [u8], flags: u32) -> Result<Vec<u32>, i32> {
    if k.kind == 0u32 || x.len() > TEXT_MAX { return .Err(E_ARG) }
    let w = Vec.with_capacity<u32>(x.len() + 8u64)
    if flags & 1u32 != 0u32 && k.bos != NONE { w.push(k.bos) }
    let none: [u8; 0] = []
    if k.kind == SPM {
        let from = w.len()
        let mark = [0xe2u8, 0x96u8, 0x81u8]
        if x.len() == 0u64 { return .Ok(move w) }
        let m = lookup(k, g, mark, none)
        if m == NONE { return .Err(E_ARG) }
        w.push(m)
        let i: u64 = 0
        while i < x.len() {
            if x[i] == 32u8 {
                w.push(m)
                i += 1u64
                continue
            }
            let n = if x[i] < 0x80u8 { 1u64 } else if x[i] < 0xe0u8 { 2u64 } else if x[i] < 0xf0u8 { 3u64 } else { 4u64 }
            if i + n > x.len() { return .Err(E_ARG) }
            let id = lookup(k, g, x[i..i + n], none)
            if id != NONE { w.push(id) } else {
                for j in i..i + n {
                    let b = k.byte[x[j].to_u64()]
                    if b == NONE { return .Err(E_ARG) }
                    w.push(b)
                }
            }
            i += n
        }
        join(k, g, mut w, from)
        return .Ok(move w)
    }
    for i in 0u64..x.len() { if x[i] >= 0x80u8 { return .Err(E_ARG) } }
    let i: u64 = 0
    while i < x.len() {
        // A control token ends the ordinary text before it.
        let end = x.len()
        let hit = NONE
        if flags & 2u32 != 0u32 {
            for j in i..x.len() {
                for c in 0u64..k.ctl.len() {
                    let t = k.ctl[c].to_u64()
                    let n = k.len[t].to_u64()
                    if j + n <= x.len() && same(x[j..j + n], g[k.at[t].to_u64()..k.at[t].to_u64() + n]) {
                        end = j
                        hit = t.to_u32()
                        break
                    }
                }
                if hit != NONE { break }
            }
        }
        let part = x[0u64..end]
        while i < end {
            let e = word_end(part, i)
            let from = w.len()
            for j in i..e {
                let b = k.byte[x[j].to_u64()]
                if b == NONE { return .Err(E_ARG) }
                w.push(b)
            }
            join(k, g, mut w, from)
            i = e
        }
        if hit != NONE {
            w.push(hit)
            i = end + k.len[hit.to_u64()].to_u64()
        }
    }
    .Ok(move w)
}

/// Ids to raw bytes. Control and unknown tokens print nothing. A token can end inside a UTF-8 character.
@overflow(wrap)
pub fn decode(k: Tok, g: [u8], ids: [u32]) -> Result<Vec<u8>, i32> {
    if k.kind == 0u32 { return .Err(E_ARG) }
    let o = Vec.with_capacity<u8>(ids.len() * 8u64)
    for t in 0u64..ids.len() {
        let id = ids[t].to_u64()
        if id >= k.at.len() { return .Err(E_ARG) }
        let ty = le32(g, k.ty_at + id * 4u64)
        if ty == 2u32 || ty == 3u32 { continue }
        let s = g[k.at[id].to_u64()..(k.at[id] + k.len[id]).to_u64()]
        if k.kind == SPM && ty == 6u32 {
            for b in 0u64..256u64 { if k.byte[b] == ids[t] { o.push(b.to_u8()) } }
            continue
        }
        let i: u64 = 0
        while i < s.len() {
            if k.kind == SPM {
                if i + 3u64 <= s.len() && s[i] == 0xe2u8 && s[i + 1u64] == 0x96u8 && s[i + 2u64] == 0x81u8 {
                    o.push(32u8)
                    i += 3u64
                } else {
                    o.push(s[i])
                    i += 1u64
                }
                continue
            }
            let c = s[i].to_u32()
            i += 1u64
            if c >= 0xc0u32 && i < s.len() {
                c = ((c & 31u32) << 6u32) | (s[i].to_u32() & 63u32)
                i += 1u64
            }
            let b = if c == 323u32 { 173u32 } else if c >= 289u32 { c - 162u32 } else if c >= 256u32 { c - 256u32 } else { c }
            o.push(b.to_u8())
        }
    }
    .Ok(move o)
}
````

</details>

<details><summary><code>script/build_wasm.ps1</code>, 17 lines</summary>

````powershell
# Windows twin of build_wasm.sh. Same steps, same order.
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$env:PATH = "$HOME\.blood\bin;C:\Program Files\LLVM\bin;$env:PATH"
New-Item -ItemType Directory -Force eng\out, web\wasm | Out-Null
function Invoke-Blood { & blood @args; if ($LASTEXITCODE -ne 0) { throw "blood $args failed" } }
$w = '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib', '--release', '--lto', 'thin', '--opt', '3'
Push-Location eng
try {
    Invoke-Blood pkg fetch
    Invoke-Blood build bl @w -o out/onebitliar_simd.wasm
    $env:BLOOD_CPU = '-mno-simd128'
    Invoke-Blood build bl @w -o out/onebitliar_scalar.wasm
} finally { Remove-Item Env:BLOOD_CPU -ErrorAction SilentlyContinue; Pop-Location }
Copy-Item eng\out\onebitliar_simd.wasm, eng\out\onebitliar_scalar.wasm web\wasm\
node script/make_manifest.mjs
if ($LASTEXITCODE -ne 0) { throw 'make_manifest failed' }
````

</details>

<details><summary><code>script/build_wasm.sh</code>, 15 lines</summary>

````bash
#!/usr/bin/env bash
# Builds the two shipped WASM files, one after another: parallel builds of one package fail with "superseded".
set -euo pipefail
cd "$(dirname "$0")/.."
. script/env.sh
mkdir -p eng/out web/wasm
(
  cd eng
  blood pkg fetch
  W="--target wasm32-unknown-unknown --emit cdylib --release --lto thin --opt 3"
  blood build bl $W -o out/onebitliar_simd.wasm
  BLOOD_CPU=-mno-simd128 blood build bl $W -o out/onebitliar_scalar.wasm
)
cp eng/out/onebitliar_simd.wasm eng/out/onebitliar_scalar.wasm web/wasm/
node script/make_manifest.mjs
````

</details>

<details><summary><code>script/env.sh</code>, 5 lines</summary>

````bash
# Sourced by the other scripts: puts Blood and LLVM on PATH if they are installed in the usual places.
for d in "$HOME/.blood/bin" "/c/Program Files/LLVM/bin" "/opt/homebrew/opt/llvm/bin" "/opt/homebrew/opt/lld/bin"; do
  [ -d "$d" ] && PATH="$d:$PATH"
done
export PATH
````

</details>

<details><summary><code>script/fetch_models.mjs</code>, 14 lines</summary>

````js
// Downloads the test models, pinned by commit and SHA-256. Usage: node script/fetch_models.mjs [key ...]   (default: all)
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { MODELS } from './models.mjs'
const want = process.argv.slice(2), sha = b => createHash('sha256').update(b).digest('hex')
await Promise.all(MODELS.filter(m => !want.length || want.includes(m.key)).map(async m => {
  if (fs.existsSync(m.path) && sha(fs.readFileSync(m.path)) === m.sha256) return console.log('have', m.path)
  const r = await fetch(m.source)
  if (!r.ok) throw new Error(`${m.source}: HTTP ${r.status}`)
  const b = Buffer.from(await r.arrayBuffer())
  if (sha(b) !== m.sha256) throw new Error(`${m.key}: SHA-256 is ${sha(b)}, expected ${m.sha256}`)
  fs.mkdirSync(m.path.replace(/\/[^/]*$/, ''), { recursive: true })
  fs.writeFileSync(m.path, b); console.log('got', m.path, b.length)
}))
````

</details>

<details><summary><code>script/gate</code>, 11 lines</summary>

````bash
#!/usr/bin/env bash
# Exit codes: 0 clean, 1 a check failed, 2 the gate could not run. Both 1 and 2 fail CI.
set -euo pipefail
cd "$(dirname "$0")/.."
. script/env.sh
if [ $# -eq 0 ]; then
  # The program is named by platform: Git Bash claims "bl" exists when only "bl.exe" does.
  case "$(uname -s)" in Darwin) set -- bl native.dylib ;; Linux) set -- bl native.so ;; *) set -- bl.exe native.dll ;; esac
  set -- web/wasm/onebitliar_simd.wasm web/wasm/onebitliar_scalar.wasm "eng/out/$1" "eng/out/$2"
fi
exec node script/gate.mjs "$@"
````

</details>

<details><summary><code>script/gate.mjs</code>, 47 lines</summary>

````js
// Machine-code gate. Fails if a fused multiply-add, an undecodable opcode, a libm symbol or a WASM import reaches a shipped build.
// Usage: node script/gate FILE...   Exit: 0 clean, 1 a check failed, 2 the gate could not run (never treated as a pass).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const LIBM = /^_?(expf?|exp2f?|expm1f?|logf?|log2f?|log10f?|log1pf?|powf?|sinf?|cosf?|tanf?|sincosf?|tanhf?|fmaf?|sqrtf?|cbrtf?|hypotf?)$/
const FUSED = { x64: /\bvfn?m(add|sub)[0-9a-z]*/, arm64: /\bfn?m(add|sub)\b|\bfml[as]l?2?\b|\bbfml[a-z]*\b/, wasm: /relaxed|f(32|64)(x[24])?\.q?fn?ma/ }
const die = m => { console.error('gate: could not run: ' + m); process.exit(2) }
const run = (t, a) => { try { return execFileSync(t, a, { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e) { die(`${t} ${a.join(' ')}: ${e.message.split('\n')[0]}`) } }
function kind(f) {
  const b = fs.readFileSync(f), m = b.readUInt32LE(0)
  if (m === 0x6d736100) return { fmt: 'wasm', cpu: 'wasm' }
  if (m === 0x464c457f) return { fmt: 'elf', cpu: b.readUInt16LE(18) === 0xb7 ? 'arm64' : 'x64' }
  if (m === 0xfeedfacf) return { fmt: 'macho', cpu: b.readUInt32LE(4) === 0x0100000c ? 'arm64' : 'x64' }
  if ((m & 0xffff) === 0x5a4d) return { fmt: 'pe', cpu: 'x64' }
  if ((m & 0xffff) === 0x8664) return { fmt: 'coff', cpu: 'x64' }
  die('unknown file format: ' + f)
}
function scan(f) {
  const k = kind(f), dis = run('llvm-objdump', ['-d', f]).split('\n').filter(l => /^\s*[0-9a-f]+:/.test(l))
  // llvm-objdump prints relaxed SIMD as <unknown>, so an unknown opcode counts as fused.
  const fused = dis.filter(l => FUSED[k.cpu].test(l) || l.includes('<unknown>')).length
  let syms = []
  if (k.fmt === 'wasm') { if (!f.endsWith('.o')) syms = WebAssembly.Module.imports(new WebAssembly.Module(fs.readFileSync(f))).map(i => i.name) }
  else if (k.fmt === 'pe') syms = [...run('llvm-readobj', ['--coff-imports', f]).matchAll(/Symbol: (\S+)/g)].map(m => m[1])
  else syms = run('llvm-nm', k.fmt === 'elf' && !f.endsWith('.o') ? ['-D', '--undefined-only', f] : ['-u', f]).split('\n').map(l => l.trim().split(/\s+/).pop().replace(/@.*/, '')).filter(Boolean)
  return { ...k, total: dis.length, fused, syms, libm: syms.filter(s => LIBM.test(s)) }
}
const files = process.argv.slice(2); if (!files.length) die('no files given')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-')); let bad = 0
const row = (ok, name, r) => { if (!ok) bad = 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(34)} ${r.fmt}/${r.cpu}  fused ${r.fused} of ${r.total}  libm [${r.libm}]  symbols ${r.syms.length}`) }
try {
  // Positive controls: code that DOES fuse and DOES call libm, in every format. If one does not fire, the gate is blind.
  fs.writeFileSync(path.join(tmp, 'c.c'), 'float expf(float);\nfloat control(float a, float b, float c) { return __builtin_fmaf(a, b, c) + expf(a); }\n')
  fs.writeFileSync(path.join(tmp, 'w.c'), 'typedef float v __attribute__((vector_size(16)));\nv control(v a, v b, v c) { return __builtin_wasm_relaxed_madd_f32x4(a, b, c); }\n')
  for (const [name, args] of [['coff', ['--target=x86_64-pc-windows-msvc', '-mfma']], ['elf-x64', ['--target=x86_64-unknown-linux-gnu', '-mfma']], ['elf-arm64', ['--target=aarch64-unknown-linux-gnu']], ['macho-arm64', ['--target=arm64-apple-macos15']]]) {
    const o = path.join(tmp, name + '.o'); run('clang', [...args, '-O2', '-c', path.join(tmp, 'c.c'), '-o', o]); const r = scan(o); row(r.fused > 0 && r.libm.length > 0, `control ${name} (must fire)`, r)
  }
  const o = path.join(tmp, 'w.o'); run('clang', ['--target=wasm32-unknown-unknown', '-O2', '-mrelaxed-simd', '-c', path.join(tmp, 'w.c'), '-o', o]); const r = scan(o); row(r.fused > 0, 'control wasm (must fire)', r)
  for (const f of files) {
    if (!fs.existsSync(f)) die('missing file ' + f)
    const r = scan(f); row(r.total > 1000 && r.fused === 0 && r.libm.length === 0 && (r.fmt === 'wasm' ? r.syms.length === 0 : r.syms.length > 0), path.basename(f), r)
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
process.exit(bad)
````

</details>

<details><summary><code>script/make_manifest.mjs</code>, 15 lines</summary>

````js
// Writes web/wasm/manifest.json from the files on disk. known_engines only ever grows: an old link must not become a lie.
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { MODELS } from './models.mjs'
const OUT = 'web/wasm/manifest.json', old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { known_engines: {} }
const builds = [['onebitliar_simd.wasm', true], ['onebitliar_scalar.wasm', false]].map(([file, simd]) => {
  const b = fs.readFileSync('web/wasm/' + file), x = new WebAssembly.Instance(new WebAssembly.Module(b), {}).exports
  const sha256 = createHash('sha256').update(b).digest('hex')
  return { file, simd, abi: x.bl_abi(), bytes: b.length, sha256, engine_id: sha256.slice(0, 8) }
})
const abi = builds[0].abi, known = { ...old.known_engines }
known[abi] = [...new Set([...(known[abi] ?? []), ...builds.map(b => b.engine_id)])]
const models = MODELS.map(({ path, source, ...m }) => m)
fs.writeFileSync(OUT, JSON.stringify({ receipt_version: 1, abi, scoring_mode: 2, builds, known_engines: known, models }, null, 2) + '\n')
console.log(OUT, 'abi', abi, builds.map(b => `${b.file} ${b.engine_id} ${b.bytes} B`).join(', '))
````

</details>

<details><summary><code>script/models.mjs</code>, 28 lines</summary>

````js
// The model registry. model_id is written into links, so an id is never reused or renumbered.
const HF = 'https://huggingface.co'
export const MODELS = [
  {
    model_id: 1, key: 'stories260K', label: 'Tiny (260K)', path: 'web/models/stories260K.gguf', url: 'models/stories260K.gguf',
    source: `${HF}/ggml-org/models-moved/resolve/499bc8821c6b12b4e53c5bffcb21ec206f212d81/tinyllamas/stories260K.gguf`,
    bytes: 1185376, sha256: '270cba1bd5109f42d03350f60406024560464db173c0e387d91f0426d3bd256d',
    tokenizer_sha256: 'f6c41c72d1bc13a456dc815673d45b4422c15dd584447660ca7ae18aac8f459a',
    layers: 5, vocab: 512, ctx: 2048, bos: true, story_tokens: 48,
    selftest: { prompt_ids: [1, 403, 407, 261, 378], n_gen: 8, seed: 1, temp_centi: 80, final: '797d865ba7541266275319c92b342920efe88805577dab9b1ab3e62f5d5301db' },
  },
  {
    model_id: 2, key: 'stories15M-q4_0', label: 'Better stories (15M)', path: 'models/stories15M-q4_0.gguf',
    url: `${HF}/ggml-org/models-moved/resolve/499bc8821c6b12b4e53c5bffcb21ec206f212d81/tinyllamas/stories15M-q4_0.gguf`,
    bytes: 19077344, sha256: '66967fbece6dbe97886593fdbb73589584927e29119ec31f08090732d1861739',
    tokenizer_sha256: '757c752b1bda68fa1d9219dfa58eb229b5f6da4601648611255a00f247c2fa75',
    layers: 6, vocab: 32000, ctx: 128, bos: true, story_tokens: 40,
    selftest: { prompt_ids: [1, 9038, 2501, 263, 931], n_gen: 8, seed: 1, temp_centi: 80, final: '614cd9fdc75235cef167e6864b3ec3e09d20d2ca70c04bedfe3be415df1f667c' },
  },
  {
    model_id: 3, key: 'smollm2-135m-q4_0', label: 'Chat model (135M)', path: 'models/smollm2-135m-q4_0.gguf',
    url: `${HF}/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/09816acd5d99df7be770d85ea30822623dab342c/SmolLM2-135M-Instruct-Q4_0.gguf`,
    bytes: 91893088, sha256: 'bcc3af2849ad6095af57e9b5cd43775256efdc66e306acb529172f92d0c04b03',
    tokenizer_sha256: '97c95c568340aca41a12036c9b972d66461ea72d65ae72bb5551d441881fb20b',
    layers: 30, vocab: 49152, ctx: 8192, bos: false, story_tokens: 40,
    selftest: { prompt_ids: [6403, 1980, 253, 655], n_gen: 8, seed: 1, temp_centi: 80, final: 'cf39e5646cdf63c37ab7a85b6101d4d4744c8296a27cf7dc4d9ab7f32912a4d7' },
  },
].map(m => ({ source: m.url, ...m }))
````

</details>

<details><summary><code>script/test</code>, 21 lines</summary>

````bash
#!/usr/bin/env bash
# The full local gate: Blood tests, a fresh build, the machine-code gate, then every verify_*.mjs in full.
set -euo pipefail
cd "$(dirname "$0")/.."
. script/env.sh
command -v blood >/dev/null || { echo "[test] FAILED: blood is not installed" >&2; exit 2; }
node script/fetch_models.mjs
before=$(cat web/wasm/*.wasm web/wasm/manifest.json | cksum)
(cd eng && blood pkg fetch && blood test && blood check && blood lint)
bash script/build_wasm.sh
[ "$before" = "$(cat web/wasm/*.wasm web/wasm/manifest.json | cksum)" ] || echo "[test] note: web/wasm changed; commit it if eng/ changed"
# Native replayer and shared library: the first is compared with WASM, both go through the gate.
case "$(uname -s)" in Darwin) exe=bl lib=native.dylib ;; Linux) exe=bl lib=native.so ;; *) exe=bl.exe lib=native.dll ;; esac
(
  cd eng
  blood build bl.main --release --opt 3 --lto thin -o "out/$exe"
  blood build bl --emit cdylib --release --opt 3 --lto thin -o "out/$lib"
)
bash script/gate
TEST_ARGS= bash script/test_fast
echo "[test] ALL PASSED"
````

</details>

<details><summary><code>script/test_fast</code>, 18 lines</summary>

````bash
#!/usr/bin/env bash
# Runs every tests/verify_*.mjs that exists, at the same time. A ticket adds a file; it never edits this script.
set -uo pipefail
cd "$(dirname "$0")/.."
. script/env.sh
log=$(mktemp -d); trap 'rm -rf "$log"' EXIT
names=(); pids=(); bad=0
for t in tests/verify_*.mjs; do
  [ -f "$t" ] || continue
  node "$t" ${TEST_ARGS---fast} >"$log/$(basename "$t")" 2>&1 &
  names+=("$t"); pids+=($!)
done
[ ${#names[@]} -gt 0 ] || { echo "[test_fast] no tests found"; exit 1; }
for i in "${!names[@]}"; do
  if wait "${pids[$i]}"; then s=PASS; else s=FAIL; bad=1; fi
  echo "[$s] ${names[$i]}"; [ $s = PASS ] || cat "$log/$(basename "${names[$i]}")"
done
exit $bad
````

</details>

<details><summary><code>golden/engine.json</code>, 86 lines</summary>

````json
{
  "stories260K": {
    "n_greedy": 100,
    "n_sampled": 40,
    "temp_centi": 80,
    "cases": [
      {
        "prompt_ids": [1, 403, 407, 261, 378],
        "greedy_final": "43277546f114cf153ced924461de42d466c18637729aace380ee43f44353e6b9",
        "seed": 20261226,
        "sampled_final": "bfb352b0c2fc68661ca3f4aa0041d37d250d63154c6b60cb0b06c1fd8af7a00c",
        "greedy_all_logits_prefix": "618827015c1f7ddc275e99acad36bdcc"
      },
      {
        "prompt_ids": [1, 317, 269, 274, 287, 263, 377, 267, 265, 282, 295, 433],
        "greedy_final": "ea058e0e2a6967ffb61508dd793ff73640b25e163c91031c8adbf72b6331a51d",
        "seed": 20261227,
        "sampled_final": "e2932d53615b04bc2c96e042939637f53f2ecf12c0f9c95effe75c73432615f3",
        "greedy_all_logits_prefix": "d4e5af1a3a6f054b00f2c55c7968f732"
      },
      {
        "prompt_ids": [1, 385, 328, 432, 261, 370, 400, 428],
        "greedy_final": "88afbc4eb8e2e884f1ce80c53ba74cdd9aae929084b336f3c5f62b8668bc15c7",
        "seed": 20261228,
        "sampled_final": "6d244b6982ce10c6afaf8fd88851302590dfe33987ac46af6e5e45d2ecb09fdb",
        "greedy_all_logits_prefix": "99009c63065aa3f2becc9f137e1dcfbc"
      }
    ]
  },
  "stories15M-q4_0": {
    "n_greedy": 60,
    "n_sampled": 40,
    "temp_centi": 80,
    "cases": [
      {
        "prompt_ids": [1, 9038, 2501, 263, 931],
        "greedy_final": "f874dcd87283798c432c3fbfe23d08af023aba461536ade40656bd7a85b990bd",
        "seed": 20261226,
        "sampled_final": "694fc9041ff94ca6bee524e5cb8ffced51ce688228aa339c4f6ec439ada7a4d5",
        "greedy_all_logits_prefix": "01fb28638fd6325c69c6f0363809a6ef"
      },
      {
        "prompt_ids": [1, 365, 2354, 322, 4335, 3512, 304, 278, 14089],
        "greedy_final": "8a365e609f2f3b832e2738cc58a286d825e31d24c3406dfe362e885277a69c9a",
        "seed": 20261227,
        "sampled_final": "c237a90386f39dbd294e4c42ea08cfcfd8dbdba654bed802400d01b21bfc449a",
        "greedy_all_logits_prefix": "609214e216e87d61d302762f39638b54"
      },
      {
        "prompt_ids": [1, 3118, 2462, 29892, 263, 4802, 11203],
        "greedy_final": "1573d924e3a864400ce3a040dd77a1238c22a4e9b4095806595bdd09273086dd",
        "seed": 20261228,
        "sampled_final": "9ca295697b6cedeee709f91b4f8629ac13545bb50c1a769870f83271cf101adf",
        "greedy_all_logits_prefix": "841b8b3739c932bd536da987b79db50a"
      }
    ]
  },
  "smollm2-135m-q4_0": {
    "n_greedy": 64,
    "n_sampled": 40,
    "temp_centi": 80,
    "cases": [
      {
        "prompt_ids": [1, 9690, 198, 2683, 359, 253, 5356, 5646, 11173, 3365, 3511, 308, 34519, 28, 7018, 411, 407, 19712, 8182, 2, 198, 1, 4093, 198, 1780, 314, 260, 3575, 282, 4649, 47, 2, 198, 1, 520, 9531, 198],
        "greedy_final": "35d180509945a97926007adc2e3300dde0b5a3dbe8154543ff18b5d779e0bbf4",
        "seed": 20261226,
        "sampled_final": "fc9e23347458e693ebed9f065b81edcdeeb1791ca197364d334b5f00de05e06b",
        "greedy_all_logits_prefix": "e63a7e3e99238ad2bdd748d8bef3cd88"
      },
      {
        "prompt_ids": [1, 9690, 198, 2683, 359, 253, 5356, 5646, 11173, 3365, 3511, 308, 34519, 28, 7018, 411, 407, 19712, 8182, 2, 198, 1, 4093, 198, 19161, 253, 5905, 1517, 338, 10557, 266, 253, 4928, 30, 2, 198, 1, 520, 9531, 198],
        "greedy_final": "ec428f011cfd7e584fadbd26859a3db446c904b8a71d85c86fcbb2660aadbcd0",
        "seed": 20261227,
        "sampled_final": "71a8a9c8d0e6a4a102d07fa63c377d63da6450267b49332bb032334f17fecf6b",
        "greedy_all_logits_prefix": "1c717a30b3deb74423fb97a0a3329644"
      },
      {
        "prompt_ids": [1, 9690, 198, 2683, 359, 253, 5356, 5646, 11173, 3365, 3511, 308, 34519, 28, 7018, 411, 407, 19712, 8182, 2, 198, 1, 4093, 198, 5820, 1296, 10959, 30, 2, 198, 1, 520, 9531, 198],
        "greedy_final": "2a5999d85e32675e1f7b1cde49905e47d1ddc8b674a863f8149142a1a7ec2a16",
        "seed": 20261228,
        "sampled_final": "4bef987bcb5f776583599b6545a91a7ddee8909ae2f9aeb5cb2bdf571bf0ae50",
        "greedy_all_logits_prefix": "4606d4502f292fdf0b53ced03e2e780c"
      }
    ]
  }
}
````

</details>

<details><summary><code>golden/links.json</code>, 4 lines</summary>

````json
{
  "fork": "#f=AQEBAgGu3-c9AVAFAZMDlwOFAvoCAgB4Fh742zrUjW_X26x-8E62NLM-Gg",
  "trace": "#r=AQIBAgGu3-c9AVAFAZMDlwOFAvoCAgABBbAD_wJjEfexufmNYS_QQ-8T6Gm0KE3FcbxLmuu98LVsVbdAYo47jGM1yL7Cy_mcP6yULH9ueGwYtTSWoMojjsBhCOXvsH03kf9CGU5DFy7sGXTMNdMwRwvr9wx4EXnttgJkrYkBHtugay1yFbS7XUoDwHHo31w6CHBkrfr_ig64ZKD5ICg4HA2BA55s-HoY43MzsQ6KPo4TAtCK2cdMZ1IRQY7inBxMhXgWHvh4Fh742zrUjW_X26x-8E62rYXZmw"
}
````

</details>

<details><summary><code>golden/make_tokenizer_fixture.py</code>, 14 lines</summary>

````python
# Writes golden/tokenizer.json: [texts, SmolLM2 token ids] from Hugging Face's own tokenizer. Run once; commit the result.
# pip install tokenizers; curl -L https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct/resolve/main/tokenizer.json -o tok.json
import json, random, sys
from tokenizers import Tokenizer
T = Tokenizer.from_file(sys.argv[1]); R = random.Random(1)
X = ["What is the capital of France?", "I'm sure they've said we'll go, isn't it?", "  two  spaces\n\nand\tnewlines \n", "x=12345;y[0]+=3.14e-10",
     "<|im_start|>user\nHi<|im_end|>\n", "", "a", " ", "\n", "'s 're '", "don't  STOP!!! ...", "def f(x):\n    return x**2  # ok\n", "{\"hour\": 7, \"label\": \"gym\"}"]
A = " \t\nabcdefghijklmnopqrstuvwxyzABCXYZ0123456789'.,!?-_()[]{}<>|/\\\"#@$%&*+=~`;:     eeetaoin"
for _ in range(400): X.append(''.join(R.choice(A) for _ in range(R.randint(1, 60))))
W = open('script/gate.mjs', encoding='utf8', newline='').read()
for _ in range(200): k = R.randrange(len(W) - 200); X.append(W[k:k + R.randint(5, 180)])
X = [x for x in X if x.isascii()]
json.dump([X, [T.encode(x, add_special_tokens=False).ids for x in X]], open('golden/tokenizer.json', 'w', newline='\n'))
print(len(X), 'texts')
````

</details>

<details><summary><code>web/js/bisector.js</code>, 69 lines</summary>

````js
// Verdicts and the search for the first bad link. Pure and synchronous. PLAN.md section 5 is the contract.
// Only code 'tamper_detected' may ever be shown as a lie. Every other failure says why the page cannot judge.
const verdict = (code, reason, extra = {}) => ({ code, reason, step: null, layer: null, cause: null, comparisons: 0, probes: [], ...extra })

const same4 = (a, b, i) => a[i * 4] === b[i * 4] && a[i * 4 + 1] === b[i * 4 + 1] && a[i * 4 + 2] === b[i * 4 + 2] && a[i * 4 + 3] === b[i * 4 + 3]

/** Each link includes the one before it, so after the first difference all differ. null when the last links agree. */
export function bisect(claimed, honest) {
  if (claimed.length !== honest.length || !claimed.length) throw new RangeError('traces have different shapes')
  let lo = 0, hi = claimed.length / 4 - 1
  const probes = [{ lo, hi, mid: hi, equal: same4(claimed, honest, hi) }]
  if (probes[0].equal) return null
  while (lo < hi) {
    const mid = (lo + hi) >> 1, equal = same4(claimed, honest, mid)
    probes.push({ lo, hi, mid, equal })
    if (equal) lo = mid + 1; else hi = mid
  }
  return { index: lo, comparisons: probes.length, probes }
}

/** Reasons not to judge at all, known before any replay. env: { abi, scoringMode, model: null | { layers, ctx, vocab }, modelOk, selftestOk, poked } */
export function preflight(link, env) {
  if (link.wasm_abi_version !== env.abi) return verdict('incompatible_engine_version', 'abi')
  if (link.scoring_mode !== env.scoringMode) return verdict('incompatible_engine_version', 'scoring_mode')
  if (!env.model) return verdict('unsupported_model', 'unknown_id')
  if (!env.modelOk) return verdict('unsupported_model', 'file_hash')
  const { layers, ctx, vocab } = env.model, ids = [...link.prompt_ids, ...(link.gen_ids ?? []), ...link.forks.map(f => f[1])]
  if ((link.layers !== null && link.layers !== layers) || link.prompt_ids.length + link.n_gen > ctx || ids.some(t => t >= vocab)) return verdict('malformed_receipt', 'does_not_fit_model')
  if (!env.selftestOk) return verdict('incompatible_engine_version', 'selftest')
  if (env.poked) return verdict('inconclusive', 'poked')
  return null
}

/**
 * run: { error } or { picks, links, final }. For a trace link the run was forced along link.gen_ids; picks are the honest choices.
 * links are compact (receipt.js compactLinks) at link.detail. env adds engineKnown: is link.engine_id a build we released for this abi?
 */
export function judge(link, env, run) {
  const stop = preflight(link, env)
  if (stop) return stop
  if (run.error !== undefined) return verdict('inconclusive', 'engine_error')
  const finalOk = run.final.startsWith(link.final16)
  const mismatch = extra => env.engineKnown ? verdict('tamper_detected', extra.cause, extra) : verdict('incompatible_engine_version', 'unknown_engine')
  if (link.kind === 'fork') return finalOk ? verdict('verified', 'final_hash') : mismatch({ cause: 'numbers' })

  // A fork that is declared is a story; one that is not declared is a lie.
  const declared = new Map(link.forks)
  const pick = link.gen_ids.findIndex((t, i) => t !== (declared.has(i) ? declared.get(i) : run.picks[i]))
  const found = bisect(link.links, run.links), n = link.links.length / 4, width = link.detail ? link.layers + 1 : 1
  const edge = found ? found.index : n
  for (let i = 0; i < n; i++) if (same4(link.links, run.links, i) !== i < edge) return verdict('malformed_receipt', 'trace_contradiction')
  if (finalOk !== !found) return verdict('malformed_receipt', 'trace_contradiction')
  const pickStep = pick < 0 ? Infinity : link.prompt_ids.length + pick, chainStep = found ? Math.floor(found.index / width) : Infinity
  if (pickStep === Infinity && chainStep === Infinity) return verdict('verified', 'every_step')
  if (pickStep <= chainStep) return mismatch({ cause: 'forced_word', step: pickStep })
  const k = found.index % width
  return mismatch({ cause: 'numbers', step: chainStep, layer: link.detail && k < link.layers ? k : null, comparisons: found.comparisons, probes: found.probes })
}

/** Groups tokens into words so a click never lands mid-word. pieces: raw bytes of each token. A word starts at leading whitespace. */
export function groupWords(pieces) {
  const words = []
  pieces.forEach((bytes, i) => {
    const ws = bytes.length > 0 && (bytes[0] === 32 || (bytes[0] >= 9 && bytes[0] <= 13))
    if (!words.length || ws) words.push({ start: i, end: i + 1, bytes: [...bytes] })
    else { const w = words[words.length - 1]; w.end = i + 1; w.bytes.push(...bytes) }
  })
  return words.map(w => ({ start: w.start, end: w.end, text: new TextDecoder().decode(Uint8Array.from(w.bytes)) }))
}
````

</details>

<details><summary><code>web/js/receipt.js</code>, 89 lines</summary>

````js
// Receipt links, version 1. Pure bytes in, bytes out: no DOM, no engine, no network. PLAN.md section 4 is the contract.
export const LIMITS = Object.freeze({ fragment: 4000, prompt: 128, gen: 256, forks: 16, token: 262143, layers: 64 })
export const RECEIPT_VERSION = 1
export const SCORE_ALL = 2

export class ReceiptError extends Error {
  constructor(code, detail) { super(`${code}: ${detail}`); this.name = 'ReceiptError'; this.code = code }
}
const bad = d => { throw new ReceiptError('malformed_receipt', d) }

export const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
export const unhex = s => Uint8Array.from(s.match(/../g) ?? [], x => parseInt(x, 16))

const TABLE = Uint32Array.from({ length: 256 }, (_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1; return i >>> 0 })
export function crc32(bytes) { let c = ~0; for (const x of bytes) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 }

export function toBase64url(bytes) { let s = ''; for (const x of bytes) s += String.fromCharCode(x); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '') }
export function fromBase64url(s) {
  if (!/^[A-Za-z0-9_-]+$/.test(s) || s.length % 4 === 1) bad('not base64url')
  const bytes = Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
  if (toBase64url(bytes) !== s) bad('stray bits')
  return bytes
}

/** First 4 bytes of every link, per step. detail 1: one link per layer, then the step hash. detail 0: the step hash only. */
export function compactLinks(links, layers, detail) {
  const row = (layers + 2) * 32, steps = links.length / row, first = detail ? 1 : layers + 1, width = layers + 2 - first
  const out = new Uint8Array(steps * width * 4)
  for (let s = 0, o = 0; s < steps; s++) for (let k = first; k < layers + 2; k++, o += 4) out.set(links.subarray(s * row + k * 32, s * row + k * 32 + 4), o)
  return out
}

function write(r, kind, detail) {
  const a = []
  const varint = x => { if (!Number.isInteger(x) || x < 0 || x > 0xffffffff) bad('number out of range'); while (x > 127) { a.push(x % 128 | 128); x = Math.floor(x / 128) } a.push(x) }
  a.push(RECEIPT_VERSION, kind, r.wasm_abi_version, r.scoring_mode, r.model_id, ...unhex(r.engine_id))
  varint(r.seed); varint(r.temp_centi)
  varint(r.prompt_ids.length); r.prompt_ids.forEach(varint)
  varint(r.gen_ids.length)
  varint(r.forks.length); r.forks.forEach(([at, token]) => { varint(at); varint(token) })
  if (kind === 2) { a.push(detail, r.layers); r.gen_ids.forEach(varint); for (const x of compactLinks(r.links, r.layers, detail)) a.push(x) }
  a.push(...unhex(r.final).subarray(0, 16))
  const c = crc32(a); a.push(c & 255, c >>> 8 & 255, c >>> 16 & 255, c >>> 24)
  return (kind === 1 ? '#f=' : '#r=') + toBase64url(a)
}

/** Short link: can say whether a run matches, never where it broke. */
export function encodeFork(receipt) { return write(receipt, 1, 0) }

/** Long link with the trace. Uses per-layer detail if it fits, else per-step. Never contains tamper_spec. */
export function encodeTrace(receipt, maxChars = LIMITS.fragment) {
  for (const detail of [1, 0]) { const fragment = write(receipt, 2, detail); if (fragment.length <= maxChars) return { fragment, detail } }
  throw new ReceiptError('too_long', 'the story is too long for a link')
}

/** null when the hash is not a receipt link. Throws ReceiptError for a damaged or newer link. */
export function decodeFragment(hash) {
  const kind = hash.startsWith('#f=') ? 1 : hash.startsWith('#r=') ? 2 : 0
  if (!kind) return null
  if (hash.length > LIMITS.fragment) bad('too long')
  const b = fromBase64url(hash.slice(3)), end = b.length - 4
  if (end < 30) bad('too short')
  if (crc32(b.subarray(0, end)) !== (b[end] | b[end + 1] << 8 | b[end + 2] << 16 | b[end + 3] << 24) >>> 0) bad('checksum')
  if (b[0] !== RECEIPT_VERSION) throw new ReceiptError('unsupported_version', `receipt version ${b[0]}`)
  let p = 1
  const take = n => { if (p + n > end) bad('truncated'); return b.slice(p, p += n) }
  const u8 = () => take(1)[0]
  const varint = max => { let x = 0, m = 1, c, n = 0; do { c = u8(); if (++n > 5) bad('number too long'); x += (c & 127) * m; m *= 128 } while (c > 127); if (x > max || (n > 1 && c === 0)) bad('number out of range'); return x }
  const list = (n, f) => Array.from({ length: n }, f)
  if (u8() !== kind) bad('kind')
  const r = { kind: kind === 1 ? 'fork' : 'trace', receipt_version: 1, wasm_abi_version: u8(), scoring_mode: u8(), model_id: u8(), engine_id: hex(take(4)) }
  r.seed = varint(0xffffffff); r.temp_centi = varint(1000)
  r.prompt_ids = list(varint(LIMITS.prompt), () => varint(LIMITS.token))
  r.n_gen = varint(LIMITS.gen)
  if (!r.prompt_ids.length || !r.n_gen) bad('empty run')
  let last = -1
  r.forks = list(varint(LIMITS.forks), () => { const at = varint(r.n_gen - 1); if (at <= last) bad('fork order'); last = at; return [at, varint(LIMITS.token)] })
  r.detail = null; r.layers = null; r.gen_ids = null; r.links = null
  if (kind === 2) {
    r.detail = u8(); r.layers = u8()
    if (r.detail > 1 || !r.layers || r.layers > LIMITS.layers) bad('trace shape')
    r.gen_ids = list(r.n_gen, () => varint(LIMITS.token))
    r.links = take((r.prompt_ids.length + r.n_gen) * (r.detail ? r.layers + 1 : 1) * 4)
  }
  r.final16 = hex(take(16))
  if (p !== end) bad('extra bytes')
  if (kind === 2 && hex(r.links.subarray(-4)) !== r.final16.slice(0, 8)) bad('trace does not end at the final hash')
  return r
}
````

</details>

<details><summary><code>web/js/tamper.js</code>, 20 lines</summary>

````js
// Draws one flipped bit, the same way every time for the same seed. Pure. PLAN.md section 5.4 is the contract.
export function mulberry32(a) {
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) >>> 0 }
}

/** tensor(index) returns bl_tensor's { type, rows, cols, offset }. The order of the rand() calls is part of the contract. */
export function drawTamper(rand, { layers, promptLen, nGen, tensor }) {
  const layer = rand() % layers, index = 3 + layer * 9 + 2 + rand() % 7, { type, rows, cols, offset } = tensor(index)
  let at, flip
  if (type === 0) { // F32: a low byte of one value, never the exponent
    const byte = rand() % 3
    at = offset + 4 * (rand() % (rows * cols)) + byte
    flip = 1 << rand() % (byte === 2 ? 7 : 8)
  } else { // Q4_0 (2), Q4_1 (3), Q8_0 (8): a payload byte, never a block's scale
    const data = type === 8 ? 32 : 16, block = type === 3 ? 20 : type === 2 ? 18 : 34
    at = offset + block * (rand() % (rows * cols / 32)) + (block - data) + rand() % data
    flip = type === 8 ? 1 : rand() % 2 ? 16 : 1
  }
  return { tensor: index, layer, at, flip, step: promptLen + rand() % (nGen - 1) }
}
````

</details>

<details><summary><code>tests/serve.mjs</code>, 15 lines</summary>

````js
// Shared by every browser test: serves the repo's web/ folder under /blood-llm/, the way GitHub Pages does, on a free port.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.gguf': 'application/octet-stream' }
const ROOT = path.resolve('web'), BASE = '/blood-llm/'
export async function serve() {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(ROOT, p.startsWith(BASE) ? p.slice(BASE.length) || 'index.html' : '\0')
    if (!f.startsWith(ROOT + path.sep) || f.includes('\0') || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(res)
  })
  await new Promise(ok => server.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${server.address().port}${BASE}`, close: () => { server.closeAllConnections(); server.close() } }
}
````

</details>

<details><summary><code>tests/verify_seed.mjs</code>, 33 lines</summary>

````js
// Smoke test for the shipped files: both WASM builds pass the manifest self-test and the frozen link vectors decode and replay.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { decodeFragment, hex } from '../web/js/receipt.js'
import { drawTamper, mulberry32 } from '../web/js/tamper.js'
const M = JSON.parse(fs.readFileSync('web/wasm/manifest.json', 'utf8')), model = M.models[0], NONE = 0xffffffff
const V = JSON.parse(fs.readFileSync('golden/links.json', 'utf8'))
function replay(file, { prompt_ids, n_gen, seed, temp_centi, forks = [] }) {
  const mod = new WebAssembly.Module(fs.readFileSync('web/wasm/' + file))
  assert.deepEqual(WebAssembly.Module.imports(mod), [])
  const e = new WebAssembly.Instance(mod, {}).exports; e.__wasm_call_ctors?.()
  const g = fs.readFileSync('web/' + model.url), s = e.blood_alloc(g.length, 16) >>> 0, view = () => new DataView(e.memory.buffer)
  new Uint8Array(e.memory.buffer).set(g, s)
  const st = e.bl_new(g.length); assert.equal(e.bl_append(st, s, g.length), 0); assert.equal(e.bl_open(st, 128, s, 1), 0)
  const h = view().getBigUint64(s, true), put = ids => ids.forEach((t, i) => view().setUint32(s + i * 4, t, true)), F = new Map(forks), gen = []
  put(prompt_ids); assert.equal(e.bl_begin(h, 1, seed, temp_centi, s, prompt_ids.length), 0)
  let nd = e.bl_eval(h, NONE, s, prompt_ids.length, 2)
  for (let i = 0; i < n_gen; i++) { const t = F.has(i) ? F.get(i) : e.bl_choose(h, nd); gen.push(t); put([t]); nd = e.bl_eval(h, nd, s, 1, 2); assert.ok(nd >= 0, 'eval ' + nd) }
  const w = (model.layers + 2) * 32; assert.equal(e.bl_chain(h, nd, s, w), 0)
  const final = hex(new Uint8Array(e.memory.buffer, s + w - 32, 32))
  const tensor = i => { assert.equal(e.bl_tensor(h, i, s, 4), 0); const [type, rows, cols, offset] = new Uint32Array(e.memory.buffer, s, 4); return { type, rows, cols, offset } }
  return { gen, final, tensor }
}
for (const b of M.builds) {
  const self = replay(b.file, model.selftest); assert.equal(self.final, model.selftest.final, b.file + ' self-test')
  // PLAN.md 5.4: one seed always draws one flip. Seed 11 is the recorded round's lie.
  for (const [seed, ...want] of [[7, 24, 2, 660154, 2, 44], [11, 38, 3, 937961, 64, 25], [13, 38, 3, 922138, 4, 46]]) {
    const t = drawTamper(mulberry32(seed), { layers: model.layers, promptLen: 5, nGen: 72, tensor: self.tensor })
    assert.deepEqual([t.tensor, t.layer, t.at, t.flip, t.step], want, 'seed ' + seed)
  }
  for (const v of [V.fork, V.trace]) { const l = decodeFragment(v), r = replay(b.file, l); assert.ok(r.final.startsWith(l.final16), b.file); if (l.gen_ids) assert.deepEqual(r.gen, l.gen_ids) }
  console.log('ok', b.file, b.engine_id)
}
````

</details>

<details><summary><code>.gitattributes</code>, 5 lines</summary>

````text
* text=auto eol=lf
*.wasm binary
*.gguf binary
*.png binary
*.ps1 text eol=crlf
````

</details>

<details><summary><code>.gitignore</code>, 9 lines</summary>

````text
/node_modules/
/models/
eng/out/
.blood/
eng/.blood/
test-results/
playwright-report/
.claude/prove_it/sessions/
.claude/prove_it/config.local.json
````

</details>

<details><summary><code>AGENTS.md</code>, 11 lines</summary>

````markdown
# ONE BIT LIAR: agent guide

A web page that re-runs a small language model in the visitor's tab and finds a single flipped bit. **`PLAN.md` is the contract.** Read section 0, section 7.0 and your ticket first.

- **Stay in your files** (PLAN.md section 2). Need a change elsewhere? Comment `contract` on your ticket and stop.
- **New worktree:** `npm ci && npx playwright install chromium && bash script/test_fast`
- **Inner loop:** `./script/test_fast`. **Before finishing:** `./script/test`, then `prove_it signal done`. Never edit `.claude/prove_it/config.json` or bypass a hook.
- **Blood 0.0.23.** Read `.claude/skills/blood/SKILL.md` and `references/traps.md` before writing `.blood` code. Never run two builds of one package at once.
- **Never change a golden hash to make a test pass.** Stop and ask.
- **Never write `% tot` in the sampler**, `--export-memory` in `ld_flags`, or `innerHTML` anywhere.
- **Only the verdict `tamper_detected` may be shown as a lie.**
````

</details>

<details><summary><code>CLAUDE.md</code>, 1 lines</summary>

````markdown
@AGENTS.md
````

</details>

<details><summary><code>package.json</code>, 8 lines</summary>

````json
{
  "name": "one-bit-liar",
  "private": true,
  "type": "module",
  "engines": { "node": ">=24" },
  "scripts": { "test": "bash script/test", "test:fast": "bash script/test_fast" },
  "devDependencies": { "playwright": "1.66.1" }
}
````

</details>
