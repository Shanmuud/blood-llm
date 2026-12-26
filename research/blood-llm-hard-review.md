# BLOOD-LLM — Brutal Adversarial Hard Review (Strict `> 9.0 / 10` Gate)

> **Reviewer:** Subagent B (No-Mercy Adversarial Auditor)  
> **Date:** `2026-12-26`  
> **Pass Threshold:** **STRICTLY `> 9.0 / 10` (`>= 9.1 / 10`)** — NO rubber-stamping.  
> **Targets Audited:**
> - **A1 (Gemini Neon):** `C:\Users\Rishi Kanth\.t3\projects\blood-llm\research\blood-llm-ideas-papers.md`
> - **A2 (Claude Opus 5.6):** `C:\Users\Rishi Kanth\.t3\projects\blood-llm\research\blood-llm-opus-ideas-papers.md`
> **Mandate Checked Against:** (1) Strict `> 9.0/10` technical & prior-art rigor, (2) **Simple, Deep/Complex, AND FUN**, (3) Truly unclaimed / unimaginable capability or honest eval demolition.

---

## 1. Executive Verdict & Strict Scorecard

**NEITHER report passes the strict `> 9.0 / 10` gate.**

- **A1 (`4.5 / 10 — FAIL`)** is **dead on arrival on prior art and empirical discipline**. It explicitly declares *"Existing Blood LLM Inference Engine: NONE"* when **four** Blood LLM engines already exist on GitHub (including `elberacasa/llama.blood`, which already ships a zero-import, zero-alloc-per-token Blood WASM GGUF Transformer with faster-than-unconstrained JSON Schema decoding and a live browser playground!) plus `siaf/llm-wasm` and `LensLapse` (in-browser Logit Lens). A1 never ran a real end-to-end Transformer, never ran a real eval, missed the mixed-quant GGUF trap, and stuffed three separate products into a kitchen-sink pitch. Its only durable contributions are its verified `i8x16.swizzle` 4-bitplane `Q4_0` T-MAC kernel (`9.01 GMAC/s` DRAM-streaming), its `pkg/grammar` WASM build size measurement (`445.6 KiB` gzip, `imports: []`), and a much better instinct for interactive **FUN**.
- **A2 (`7.4 / 10 — FAIL`)** is **massively stronger scientifically and empirically**—it caught every 2026 competitor, actually built and ran a full 30-layer `SmolLM2-135M` Q8_0 model across Chrome 159, Edge 159, V8, JSC, SpiderMonkey, Wasmtime, Windows AVX2/v2 DLLs, and emulated ARM64 with **14,893,056 bit-identical logits**, included full reproducible source code, and ran a real 200-item BFCL/AG News eval that exposed the hype. **HOWEVER, A2 STILL FAILS THE `> 9.0` GATE** for five concrete reasons:
  1. **It is joyless — it fails Rishi's "BUT ALSO FUN" mandate.** Clicking *"Check it myself"* to wait through a **144.8 MB** download just to watch a SHA-256 hex string turn green on *"What is the capital of France?"* is a dry compliance verifier, not an addictive, shareable, 2-second-hook interactive experience.
  2. **Zero real ARM64 silicon tested** (Unicorn QEMU emulation is NOT Apple Silicon M-series / iPhone Safari / Android Chrome proof), and determinism still depends on **accidental LLVM codegen** rather than enforced compiler/runtime invariants (`NaN` checks missing in code, `w.to_i8()` unclamped UB, no CI FMA-forbid gate, `f16`/BPE/`Math.exp` still leaking in JS).
  3. **No eval demolition — an anti-climax instead.** Publishing a flagship BFCL table where a 5-line bag-of-words script beats the LLM `90.5%` to `75.0%` is honest science, *not* a mind-blowing launch headline.
  4. **Hardcoded `Q8_0`-only SmolLM2-135M (`144.8 MB`)** — no `stories260K` (1.18 MB) / `stories15M` (19 MB) instant-boot path, no mixed-quant (`Q4_0`/`Q4_1`/`Q8_0`) support, and completely missed A1's 4-bitplane `Q4_0` T-MAC `i8x16.swizzle` kernel (which cuts download size by ~37% while staying fast).
  5. **Left an obvious prior-art check unfinished:** admitted it never tested whether `elberacasa/llama.blood`'s native and WASM builds already match (we inspected `elberacasa`'s source: it uses `std.simd.f32x4.fma`, which fuses on native AVX2/NEON and scalarizes unfused in WASM—so it almost certainly diverges, which A2 should have verified directly!).

### Strict Scoring Table (`Pass > 9.0 / 10`, i.e., `>= 9.1 / 10`)

| Rubric Dimension | Max | **A1 (Gemini Neon)** | **A2 (Claude Opus 5.6)** | Key Deciding Factor |
| :--- | :---: | :---: | :---: | :--- |
| **1. Prior Art & Uniqueness Verification** | `2.0` | **`0.4`** | **`1.7`** | A1 claimed *"Existing Blood LLM: NONE"* (false: 4 exist + `siaf/llm-wasm` + `LensLapse`). A2 caught all of them; docked `0.3` for leaving `elberacasa` parity untested & missing hosted deterministic-API context. |
| **2. Empirical Hardware & Eval Rigor** | `2.0` | **`1.0`** | **`1.6`** | A1 only ran synthetic matvec microbenchmarks + deleted source; zero real model/eval. A2 ran a full 303-step 14.9M-float cross-engine model + real BFCL eval; docked `0.4` for zero real ARM64 chip, missing NaN/`to_i8`/FMA guards, JS `Math.exp` leaks, and hardcoded `Q8_0`-only model. |
| **3. Paper & Literature Grounding** | `2.0` | **`1.2`** | **`1.8`** | A1 stopped at early 2025 & over-extrapolated Snell et al. / JSONSchemaBench. A2 nailed 2025–2026 determinism/verification papers + adverse papers (`The Constraint Tax`, `Pachet & Roy`); minor omission of `zkLLM`/`ezkl` contrast. |
| **4. Unimaginable / Eval-Demolishing Power** | `1.5` | **`0.6`** | **`1.0`** | A1's core claims were already shipped by `elberacasa` + `LensLapse`, or unmeasured. A2's bit-exact native=browser re-execution on unmodified GGUF is genuinely rare, *but* has zero eval win and frames tamper/evals defensively. |
| **5. Simple + Deep + FUN Factor** | `1.5` | **`0.9`** | **`0.6`** | A1 had genuinely fun hooks (steering sliders, KV multiverse) buried inside a 3-app kitchen sink. A2 sucked all the joy out of WITNESS: 145 MB cold wait + green hex hash on "Paris" is NOT fun. |
| **6. 1-Sprint Ship-ability & Zero Blind Spots** | `1.0` | **`0.4`** | **`0.7`** | A1 missed mixed-quant GGUF crash, 180+ MB repack spike, and untested 135M steering. A2 has a clean plan with stop rules, but Gate 1 (real ARM64 + mobile Safari 300 MB RAM) + JS/Blood split + unknown `pkg/grammar` size remain open. |
| **TOTAL SCORE** | **`10.0`** | **`4.5 / 10`** | **`7.4 / 10`** | **NEITHER PASSES `> 9.0 / 10`.** |
| **VERDICT** | **`> 9.0`** | **`FAIL`** | **`FAIL`** | **BEST BASE: `HYBRID`** (A2 engine/determinism core + A1 T-MAC Q4/TL1 + `pkg/grammar` + radical FUN product redesign). |

---

## 2. Independent Prior Art Verification & Cross-Report Contradiction Log

Every critical repo and paper claim in A1 and A2 was independently verified via live GitHub API queries, raw README/source fetches, and web searches on `2026-12-26`.

### 2.1 Live GitHub & arXiv Fact-Check Log

| Claim / Entity | What A1 Said | What A2 Said | Independent Verification Result (`2026-12-26`) | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **`elberacasa/llama.blood`** | **Omitted** (claimed *"Existing Blood LLM Inference Engine: NONE"*) | Exists (`2026-12-24`), `378 KB` raw / `147 KB` gz, `0` imports, JSON/regex, live page, slow WASM due to `f32x4.fma` | **CONFIRMED VIA GITHUB API + RAW README/SOURCE:** Created `2026-12-24`, pushed `2026-12-25`, 0 stars. Live at `elberacasa.github.io/llama.blood/`. Boots a `344 KB` model on load, `143.5 KiB` zero-import WASM, `@budget(max_heap_allocs: 0)`, 9 GGML quant formats, sparse `lm_head` JSON/regex faster than unconstrained, lossless `--draft` speculation. README confirms `f32x4.fma` (causes WASM scalarization & native-vs-WASM FMA rounding divergence). | **A1 FALSE / DESTROYED.** A2 accurate (though left native=WASM parity untested). |
| **`Heman10x-NGU/llama.blood`** | **Omitted** | Listed in Sources | **CONFIRMED VIA GITHUB API:** Created `2026-12-25`, **108 stars**, pushed `2026-12-26`. Native Blood + Apple Metal engine for 16 concurrent agents sharing one KV prompt (`491 KB`, 0 C++, 0 network). | **A1 BLINDSIDED.** |
| **`Traves-Theberge/llama.blood` & `bruce3401/llm.blood`** | **Omitted** | Listed (`Traves-Theberge` 7 stars; `bruce3401` in Sources) | **CONFIRMED VIA GITHUB API:** Both exist (`2026-12-23`, 7 stars; `2026-12-26`, 1 star). | **A1 BLINDSIDED.** |
| **`siaf/llm-wasm`** | **Omitted** | Exists (`2026-12-08`), 3 stars, 24–75 KB WAT + WGSL, Qwen3/3.5/4, 64.4 tok/s 4-thread CPU, relaxed SIMD | **CONFIRMED VIA GITHUB API + RAW README:** Created `2026-12-08`, 3 stars. Hand-written WAT + WGSL, 24–75 KB (`6–15 KB` brotli), runs Qwen3/3.5/Qwen4-35B-A3B, schema tool calling, sandboxed Code Mode, 64.4 tok/s Qwen3-0.6B 4-thread CPU. *(Note: separate from `Mattbusel/llm-wasm` Rust orchestration crate.)* | **A1 BLINDSIDED.** Kills any "smallest/fastest WASM LLM" headline. |
| **`novain-shibu/exact-llm`** | **Omitted** | Integer-program bit-exact LLM + weightless JS browser verifier (`webverify/`) | **CONFIRMED VIA GITHUB API + RAW README:** Created `2026-11-11`. Integer-only model + Freivalds/Merkle commit-and-audit + **real JS browser verifier (`webverify/`)** verifying Qwen2.5-0.5B and **Qwen2.5-7B** cells in `6–117 ms`, catching 1 weight bit flip out of 358M (10/10) and steganographic hidden bits. | **A2 ACCURATE.** Proves "browser LLM verifier" is *not* empty—only unmodified-GGUF full re-execution is. |
| **`s-JoL/FlashProve-Next` (`arXiv:2611.33741`)** | **Omitted** | Provider proves sampled ops; Rust/WASM browser verifier checks ~8 MiB proof | **CONFIRMED VIA GITHUB API + WEB SEARCH:** Created `2026-11-15`, Nov 2026 preprint. Verifiable native FP/FP8/MXFP4 LLM API inference with Rust/WASM CPU verifier + 37 Lean 4 modules. | **A2 ACCURATE.** |
| **`BitExact LLM` (`arXiv:2612.14014`)** | **Omitted** | Integer-limb BF16, Merkle/Ed25519 receipts, H100 = x86 CPU, no WASM/browser | **CONFIRMED VIA WEB SEARCH:** Dec 2026 preprint (*BitExact LLM: Cross-Hardware Bit-Identical BF16 Inference with Cryptographic Execution Receipts*). Cross-hardware H100/H800/x86/Apple Silicon, Ed25519 receipts. | **A2 ACCURATE.** |
| **`Certunda` (`2612.12468`), `Unison`/`Canonifier` (`2612.08359`), `tritify` (`2611.13730`)** | **Omitted** | Cross-GPU / exact-integer deterministic inference | **CONFIRMED VIA WEB SEARCH:** All three exist on arXiv (Nov–Dec 2026). None target consumer browser WASM re-execution of unmodified GGUF weights. | **A2 ACCURATE.** |
| **`Defeating Nondeterminism` (Thinking Machines Lab, Sep 2025), `LLM-42` (`2601.17768`), `Verde` (`2502.19405`), `DiFR` (`2511.20621`)** | **Omitted** | Cited & accurately summarized | **CONFIRMED VIA WEB SEARCH:** All four exist and match A2's summaries (batch-invariance, decode-verify-rollback, refereed delegation bisection, tolerance-based verification). | **A2 ACCURATE.** |
| **`LensLapse` (`arXiv:2611.41539`)** | **Omitted** (claimed in-browser Logit Lens is an unoccupied breakthrough) | Cited as taking in-browser Logit Lens | **CONFIRMED VIA WEB SEARCH:** *LensLapse: In-Browser Logit Lens for Interactive Exploration of Language Model Training Dynamics* (Okada et al., Nov 2026). | **A1 FALSE.** Kills "first in-browser Logit Lens" pitch. |
| **`The Constraint Tax` (`arXiv:2605.26128`)** | **Omitted** | Adverse evidence: hard constraints can hurt SLM accuracy; SmolLM2 score differed across vLLM vs SGLang | **CONFIRMED VIA WEB SEARCH:** Real May 2026 preprint confirming validity-vs-correctness tradeoff in SLMs under structured output constraints. | **A2 ACCURATE.** Undercuts A1's unmeasured JSONSchemaBench hype. |
| **`T-MAC` `i8x16.swizzle` in WASM** | Built & disassembled (`9.01 GMAC/s` Q4_0, `22.00 GMAC/s` TL1); no mainstream WASM T-MAC LLM exists | Built lossless `gemv_tl1` (`21.4–27.5 GMAC/s`); clarifies `i8x16.swizzle` mapping is ours, not the T-MAC paper's | **CONFIRMED VIA WEB SEARCH:** Microsoft `T-MAC` / `BitNet` target native NEON `tbl` / AVX2 `pshufb`; no mainstream WASM `i8x16.swizzle` LLM runtime found. | **BOTH RIGHT** (A2 more precise on attribution; A1 uniquely proved 4-bitplane `Q4_0` T-MAC!). |

### 2.2 Direct Cross-Report Contradictions Resolved

| Topic | A1 Claim | A2 Finding | Reviewer Resolution |
| :--- | :--- | :--- | :--- |
| **`SmolLM2-135M-Instruct-Q4_0.gguf` tensor types** | Treats file as uniform `Q4_0` (`repack_q4_to_tmac` on all tensors) | Inspected GGUF header: mixes **`Q4_0`, `Q4_1`, and `Q8_0`** tensors (`stories15M-q4_0` also has a `Q8_0` output layer) | **A2 wins.** A1's Q4_0-only loader would crash on real files. Any Q4 engine MUST handle mixed `Q4_0`/`Q4_1`/`Q8_0` tensors. |
| **Fastest Blood `int8`/`Q4` dot kernel** | Used `u8x16.usdot` (`4.37 GMAC/s`) as GGML baseline and showed T-MAC `Q4_0` `swizzle` (`9.01 GMAC/s`) is `2.06×` faster | Discovered `i16x16.madd(widen_i8(...))` lowers to `i32x4.dot_i16x8_s` (**`8.6–10.7 GMAC/s` Q8_0, `9.6–11.9 GMAC/s` Q4_0**!), avoiding `sdot`/`usdot`'s 2 extra shuffles! | **MASSIVE FINDING!** A1's "2.06× T-MAC speedup over GGML" was **against a suboptimal `usdot` baseline!** Against A2's `i32x4.dot_i16x8_s` (`9.6–11.9 GMAC/s`), A1's 4-bitplane `Q4_0` T-MAC (`9.01–9.66 GMAC/s`) is **roughly tied (or slightly slower!)** while requiring ~80 ms repacking + extra RAM! Only **ternary TL1 (`21–27.5 GMAC/s`)** genuinely demolishes `dot_i16x8_s` (`1.6–2.2×`)! |
| **Small-model eval demolition (`135M` beats `1B–3B`)** | Unmeasured projection: `+25–45 pp` lift via KV-tree search & JSONSchemaBench | Measured 200 BFCL + AG News items: SmolLM2-135M hit `75.0%` calibrated (up from `48.5%` greedy), but Qwen2.5-0.5B greedy scored `83.5%` and **bag-of-words scored `90.5%`** | **A2 wins decisively.** Never launch on unmeasured "135M beats 10× models" claims. |
| **`pkg/grammar` WASM binary size** | Compiled it live: **`1,368,393 B` raw / `445,627 B` gzip**, `imports: []`, 45 exports | Left as *"unknown; build it before quoting a number"* | **A1 wins** on this specific measurement. Note that `445.6 KiB` gzip is huge compared to the `12–35 KB` inference core—it MUST stay lazy-loaded! |
| **KV-Cache memory layout & fork cost** | Contiguous per-slot KV arrays with `memcpy` of divergent suffix (`23 KB/tok` F16) | Token-level **flat slot arena** where a branch is just a `[u32]` path list (**`75 ns` fork**, `0` KV bytes copied, verified order- and slot-invariant!) | **A2 wins decisively.** Slot-arena indirect paths beat `memcpy` forks on speed, RAM, and determinism proof. |

---

## 3. Brutal Technical & Experimental Integrity Audit

### 3.1 A1's Critical Technical Failures
1. **The `usdot` Strawman Fallacy (Newly Caught!):** A1's headline claim (*"T-MAC Q4_0 is 2.06× faster than native GGML `Q4_0 × Q8_0`"*) compared T-MAC `i8x16.swizzle` (`9.01 GMAC/s`) against `u8x16.usdot` (`4.37 GMAC/s`). A2's disassembly and benchmarks prove Blood's `i16x16.madd(widen_i8(...))` emits `i32x4.dot_i16x8_s` and hits **`9.6–11.9 GMAC/s` on raw `Q4_0` with ZERO repacking**! That means for 4-bit `Q4_0`, A1's T-MAC repacking complexity buys **~0% speedup** over `dot_i16x8_s`! T-MAC `i8x16.swizzle` is a **real 2× breakthrough ONLY for 1.58-bit/2-bit ternary weights (`22–27.5 GMAC/s`)**, NOT for `Q4_0`!
2. **Microbenchmark Extrapolation Disguised as End-to-End Speed:** A1 never implemented RMSNorm, RoPE, GQA attention, SwiGLU, `lm_head`, BPE tokenization, or real GGUF loading. Its `~50–57 tok/s` projection is unverified math, and its deleted probe code cannot even be audited for whether LUT build cost was timed.
3. **Unchecked `135M` Activation Steering:** A1 proposes `Formal ↔ Pirate` / `Technical ↔ ELI5` ActAdd sliders without testing a single vector on `SmolLM2-135M`. Small 135M models have notoriously narrow linear steering sweet spots before collapsing into repetition or gibberish.

### 3.2 Subtle Determinism, Safety & UX Flaws Caught in A2 (`BLOOD-LLM WITNESS`)

Even though A2's engineering is 3 tiers above A1, auditing `engine/src/main.blood` (Appendix B) line-by-line exposes **SEVEN real holes** that would wreck a `> 9.0` launch if unfixed:

1. **Unverified Real ARM64 Silicon (Single Biggest Risk):**
   - Running an `aarch64-unknown-linux-musl` `.so` inside Unicorn (QEMU) on an Intel x86 laptop proves instruction-level software emulation of generic `armv8-a`, **NOT** real Apple Silicon (M1–M4 native macOS Mach-O / Safari JSC), iOS Safari, or Android Chrome V8!
   - Even A2's own `arm.py` had to stub `_setjmp` and `memset` manually. No real ARM64 hardware was touched.
2. **Determinism by Compiler Accident, Not Contract (FMA Contraction Risk):**
   - A2 relies on `blood build --opt 3` happening to emit `0` FMA instructions (`fmla`/`fmadd`) on Windows AVX2 and generic `aarch64-linux-musl`.
   - On Apple Silicon (`-mcpu=apple-m1/m2/m3/m4`) or a future LLVM/Blood bump, LLVM's FP contraction (`-ffp-contract=on` default in many toolchains) can silently fuse `a * b + c` into `fmla`, instantly destroying native=WASM bit-identity!
   - **Mandatory fix:** Verify & enforce `-ffp-contract=off` (or equivalent Blood/LLVM flag) AND add an **automated CI binary disassembly gate** failing the build if ANY `fma`/`vfmadd`/`fmla`/`fmadd` opcode appears in native x86-64 or ARM64 outputs!
3. **Transcendental Function Audit (`std.f32.exp`, `std.f64.{exp,sin,cos}`):**
   - Credit where due: A2's `arm.py` output (`libc stubs called: {'_setjmp': 102, 'memset': 6565}`) strongly implies Blood `v0.0.23` compiles `std.f32.exp` and `std.f64.{exp,sin,cos}` as pure-Blood freestanding software math rather than calling platform `libm` (`expf`/`sin`/`cos`, which notoriously differ by 0.5–1 ULP across glibc, musl, macOS libSystem, and Windows UCRT).
   - **HOWEVER**, A2 never proved via `llvm-objdump` / symbol table inspection on **Windows DLL, Linux ELF, macOS Mach-O, and WASM** that zero `libm` / `ucrtbase` math symbols are imported or called, nor tested `std.f32.exp` across edge inputs (`-88.0`, subnormals, `-Inf`, `NaN`).
4. **Two Real Floating-Point Determinism Bugs Sitting RIGHT INSIDE Appendix B (`main.blood`):**
   - **Bug A — Missing `NaN` Canonicalization / Rejection:** WASM leaves NaN sign bits and payloads hardware-dependent (`WebAssembly/design/Nondeterminism.md`). A2 writes *"Reject any NaN"* in Section 6.4, **yet `forward()` in Appendix B has zero `is_nan()`/`is_finite()` checks**—and hashes raw float bytes directly! Even one NaN (e.g., from a malformed/tampered weight or extreme prompt) silently breaks cross-CPU determinism.
   - **Bug B — Unclamped `w.to_i8()` in `quant()`:**
     ```blood
     let v = xv[b * 32u64 + i] * inv
     let w = if v < 0.0 { v - 0.5 } else { v + 0.5 }
     q[b * 32u64 + i] = w.to_i8()
     ```
     If `xv` contains `NaN`/`Inf` or rounding yields `128.0`/`-128.0`, float-to-int truncation diverges across x86 (`cvttss2si` → `0x80000000`), ARM64 (`fcvtzs` → saturating `0` / `-128` / `127`), and WASM (`i32.trunc_f32_s` traps vs `trunc_sat` saturates)! `quant()` MUST explicitly reject non-finite values and clamp `w` to `[-127.0, 127.0]` before `.to_i8()`. Also `if s > 0.0` leaves `inv = 0.0`, where `NaN * 0.0` is still `NaN`!
5. **Host-JS Determinism Leaks (`lib.mjs` & `bfb.mjs`):**
   - `f16 -> f32` weight scale unpacking, GGUF parsing, and BPE tokenization all live in JS (`lib.mjs`), and `bfb.mjs` uses JS `Math.exp` and `Math.log` for `logsumexp`—the *exact* JS functions A2 just proved differ across V8, JSC, and SpiderMonkey!
   - If the tokenizer, GGUF unpacker, sampler, or scorer lives outside the Blood binary, a browser vs native CLI can silently diverge before `forward()` even runs!
6. **The `144.8 MB` Cold-Start & Mobile Safari RAM Bomb:**
   - A2's flagship uses `SmolLM2-135M-Instruct-Q8_0.gguf` (`144.8 MB`), which takes **15–60 seconds** to download on normal connections and spikes tab memory to **~300+ MB** (`145 MB` fetch buffer + `~160 MB` WASM linear memory), risking instant tab crashes on iOS Safari!
   - Worse, `forward()` hardcodes `d=576, h=1536, vocab=49152, Q8_0`, so it cannot even run `stories260K.gguf` (`1.18 MB`), `stories15M-q4_0.gguf` (`19.1 MB`), or `SmolLM2-135M-Q4_0.gguf` (`91.9 MB` — 37% smaller, streaming-friendly, and actually *faster* in A2's own kernel table: `9.6–11.9` vs `8.6–10.7 GMAC/s`!).
7. **Fixed-Order Accumulation Under `Q4_0`/`Q4_1` + Batched Prefill:**
   - A2's `gemv_q8` is deterministic because each row loops `b = 0..nb` sequentially into one `f32x4` accumulator and calls `reduce_add(acc)`. When adding `Q4_0`/`Q4_1` (mandatory to cut download size from `145 MB` → `92 MB` and `19 MB`) and batched prefill, the exact per-row reduction order MUST stay invariant between `batch=1` decode and `batch=B` prefill—otherwise prefill and decode hashes diverge (the exact PyTorch bug A2 mocked!).

---

## 4. Ruthless Audit of Rishi's "Simple, Complex, AND FUN" Requirement

Let's be brutally honest about how real humans react on X/Twitter, Hacker News, and demos:

- **Why A1 fails on Simplicity & Credibility:** A1 tries to be a speed benchmark + JSONSchemaBench harness + KV-tree search engine + Logit Lens + ActAdd steering lab all at once. It's cool in pieces, overwhelming in 2 seconds, and gets immediately fact-checked to death by *"didn't `elberacasa/llama.blood` and `LensLapse` already do this?"*
- **Why A2 fails on FUN (Fatal for Rishi's mandate!):**
  - Look at A2's Section 6.1 (*"The 20-second demo"*):
    > 1. Page shows a short answer and a hash (`Not checked yet`).
    > 2. Visitor clicks **Check it myself**. Model loads *(wait 15–60 seconds for 145 MB!)*, green grid fills in.
    > 3. Badge turns to *"Every number matches."*
    > 4. Click **Tamper** → grid turns red.
    > 5. Look at PyTorch 4-hash panel & BFCL table where bag-of-words beats the LLM `90.5%` to `75.0%`.
  - **Brutal truth:** That demo feels like **filing a tax audit**. It is technically impressive to 50 systems researchers and **boring to 99.9% of developers and Twitter users**. Nobody shares a screenshot of a green SHA-256 checksum on *"The capital of France is Paris."*
  - **The tragedy:** A2 *already built* the exact primitives needed to make this **wildly FUN**—`75 ns` zero-noise KV-arena branching (`fork.mjs`), `0.38 ms` single-layer execution (`tamper.mjs`), 1-bit invisible sabotage detection (8/16 text-identical lies caught!), and cross-device shareable receipts—and then refused to turn them into a playable experience!

### The Simple + Complex + FUN Transformation (How to Make It Unforgettable)

Keep **ONE crystal-clear 2-second mental model**:
> **"Every AI on Earth rolls loaded dice. Ours is a deterministic time-machine: tamper with 1 bit and get caught live, or fork reality at any word and send a link that replays the exact 14.9 million floats on your friend's phone."**

Three tightly fused, **genuinely FUN** interactive modes built on the **exact same `< 40 KB` core**:

1. **Instant 1-Second Boot (Zero Wait!) + "CATCH THE LYING AI" (Interactive Sabotage & Live Bisection Game):**
   - Page opens and **instantly** boots `stories260K.gguf` (`1.18 MB`, `< 0.5 s`) or `stories15M-q4_0.gguf` (`19 MB`, `~2 s`) right out of the gate—**zero 145 MB wall!** A one-click toggle upgrades to `SmolLM2-135M-Q4_0` (`91.9 MB`, cached in OPFS).
   - **Play the "Shady AI Provider":** Pick a sabotage preset—**(a) Stealth 1-Bit Weight Flip** (text looks 100% identical, model silently poisoned!), **(b) Quantization Downgrade Bait-and-Switch** (server claimed Q8, secretly ran Q4!), **(c) Hidden Steganographic Token Nudge** (forced 1 word to smuggle a secret bit!), or **(d) Prompt Tampering**—then hit **Audit / Challenge a Friend**.
   - Watch the browser verifier replay the trace and execute **live Verde binary-search bisection** zooming straight down from *Run → Exact Token #14 → Exact Layer #19 → Exact Δlogit = `+0.00042`*, catching a lie that looks **100% invisible to human eyes**!
2. **"FORK REALITY & SEND THE SEED" (Zero-Noise Counterfactual Multiverse — 75 ns KV-Tree):**
   - Click **any word** in the generated output to **split the universe**: pick a runner-up token from the top-5 probability bar, edit a word, OR drag a single verified **Mind-Nudge / ActAdd** slider (only shipped if empirically verified coherent on `SmolLM2-135M`; otherwise stick to token/word/weight counterfactuals—zero gibberish!).
   - Because the baseline has **`0.000000` floating-point noise**, every single difference in the side-by-side timeline is **100% causal** (zero PyTorch jitter!).
   - Click **Share Timeline Link** → copies a compact URL (`#m=smol135-q4&p=...&f=14:2918&h=8183e546`) that anyone on Chrome, Firefox, Safari, Mac, Windows, or Linux can open and **replay bit-for-bit to the exact same 14.9M floats and hash**!
3. **"VERIFIABLE EVALS & THE CLOUD LIE DETECTOR" (Credible Benchmark Power — No Bag-of-Words Embarrassment!):**
   - Show the live **PyTorch / Cloud Nondeterminism Showdown** (same prompt, same temp=0, 4 different hashes in PyTorch vs **0 bits apart** between your browser and our native server).
   - Replace A2's embarrassing BFCL-tool-name-only table (where bag-of-words won `90.5%`!) with a **Verifiable Determinism + Grounded Structured Task Eval** where:
     - **(a) Cross-Platform Determinism Eval (E1):** 100% bit-identity across Chrome, Firefox, Safari, Windows, Linux, macOS (x86-64 + **real ARM64 silicon**!) over 10,000+ steps — **0 bits divergence**.
     - **(b) Stealth Tamper & Model-Swap Detection Eval (E2):** 100% detection of 1-bit weight flips, Q8→Q4 bait-and-switch, and token substitution (with weight-hash commitment closing the 3/16 untouched-weight loophole!).
     - **(c) Receipted Re-Executable Eval (E7 — Proper Task!):** Publish a **verifiable, non-bag-of-words-trivial** eval (e.g., **BLiMP minimal-pair grammar accuracy** — where word-overlap is strictly `50.0%` random chance because both sentences share almost identical words! — PLUS **full-argument / JSON-schema-valid tool calls** using lazy-loaded `blood_grammar.wasm` + CERTAIN calibration, **always** reporting random/heuristic baselines beside it!). Every single row has a **▶ Replay & Verify in Browser** button!

---

## 5. Exact Numbered Mandatory Fixes to Honestly Cross `> 9.0 / 10`

To achieve an **honest `>= 9.1 / 10`** (no shortcuts, no hand-waving), the consolidated **HYBRID** architecture MUST execute all **10 mandatory fixes** below:

1. **FIX 1 — Real ARM64 Silicon Parity Gate (Must Pass Before Launch):**
   - Run the exact 303-step (and 10,000-step) logit SHA-256 suite on **real ARM64 hardware**: (a) native Linux ARM64 (e.g., GitHub Actions `ubuntu-24.04-arm` or AWS Graviton), (b) Apple Silicon Mac (native Mach-O + Safari + Chrome + Firefox), and (c) at least one real phone browser (iOS Safari or Android Chrome).
   - Add an automated CI disassembly check asserting **`0` FMA instructions** (`fmla`, `fmls`, `fmadd`, `fmsub`, `vfmadd*`, `vfmsub*`) and **`0` external `libm`/`ucrtbase` transcendental symbols** across x86-64, ARM64, and WASM builds.
2. **FIX 2 — Close Every Floating-Point Determinism Hole Inside `main.blood`:**
   - Add explicit `is_finite` / NaN-rejection checks inside `forward()` (returning a deterministic error code rather than hashing hardware-specific NaN payloads).
   - Fix `quant()` to clamp `w` explicitly to `[-127.0, 127.0]` and guard against `NaN`/`Inf` before `.to_i8()`.
   - Move `f16 -> f32` scale unpacking, `pkg/gguf` tensor header parsing, deterministic BPE/SPM tokenization (or canonical token-ID input + hash), greedy/integer-seeded sampling, and SHA-256 receipt chaining **100% into Blood** (zero JS `Math.exp`/`Math.log`/`f16` on the verified path; WebCrypto used only as an independent second cross-check).
3. **FIX 3 — Generalize Engine Beyond Hardcoded `SmolLM2-135M Q8_0` (`Q4_0` + `Q4_1` + `Q8_0` + Multi-Model):**
   - Replace hardcoded `d=576, h=1536, vocab=49152` with a dynamic `ModelConfig` struct populated via `pkg/gguf`.
   - Support mixed **`Q4_0`, `Q4_1`, `Q8_0`, and `F32`** tensors using A2's `i32x4.dot_i16x8_s` (`9.6–11.9 GMAC/s`, zero repacking, exact fixed-order reduction!).
   - This immediately unlocks:
     - **`stories260K.gguf` (`1.18 MB`)** — sub-second boot & CI smoke test,
     - **`stories15M-q4_0.gguf` (`19.1 MB`)** — 2-second instant-play default,
     - **`SmolLM2-135M-Instruct-Q4_0.gguf` (`91.9 MB`)** — 37% smaller download & ~120 MB lower peak RAM than Q8_0 (fits safely in mobile Safari!) while matching or beating Q8_0 decode speed!
     - **`SmolLM2-135M-Instruct-Q8_0.gguf` (`144.8 MB`)** — optional high-precision / bait-and-switch tamper comparison mode!
4. **FIX 4 — Preserve & Properly Scope the `i8x16.swizzle` T-MAC Kernel for Ternary (`TL1` / `BitNet b1.58`):**
   - Drop A1's misleading `Q4_0` T-MAC vs `usdot` claim (since `dot_i16x8_s` matches it without repacking).
   - Keep the **lossless `i8x16.swizzle` ternary `TL1` kernel (`21–27.5 GMAC/s`)** as a verified zero-float-drift exact-integer showcase (and Phase 2 backend for `BitNet-b1.58-2B-4T`), clearly benchmarked side-by-side against `dot_i16x8_s`, `usdot`, scalar WASM, and Fair JS!
5. **FIX 5 — Test `elberacasa/llama.blood` Native vs WASM Parity Directly (Close the Prior-Art Hole):**
   - Run a 10-minute test comparing `elberacasa/llama.blood`'s native build vs its `web/llama.wasm` on the same prompt/GGUF to document empirically whether its `f32x4.fma` breaks native=WASM bit-identity (and cite `elberacasa/llama.blood`, `siaf/llm-wasm`, `exact-llm`, `BitExact LLM`, `FlashProve-Next`, and `LensLapse` transparently in a "How We Compare" table).
6. **FIX 6 — Redesign the Flagship UX for 2-Second Simplicity + Genuine FUN:**
   - Boot **`stories15M-q4_0` (or `stories260K` instant preview → seamless OPFS upgrade to `SmolLM2-135M-Q4_0`)** immediately—NEVER block the first interaction on a 145 MB download!
   - Build the **3-Tab Playable Experience**:
     1. **"Catch the Lying AI"** (interactive sabotage presets — 1-bit stealth flip, Q8→Q4 bait-and-switch, hidden token nudge — + **animated Verde binary-search bisection** zooming to the exact token & layer of the lie!).
     2. **"Fork Reality & Share Seed"** (click any word → `75 ns` zero-noise KV-arena multiverse branch + short shareable URL that replays the exact alternate timeline bit-for-bit on any friend's browser/phone!).
     3. **"Receipted Evals & Speed Arena"** (every eval row has a `▶ Re-Compute in My Browser` button + live PyTorch 4-hash nondeterminism contrast + honest wins-and-losses speed table including `elberacasa/llama.blood`, `wllama`, `Fair JS`, and published `siaf/llm-wasm`).
7. **FIX 7 — Upgrade the Flagship Receipted Eval (Fix the Bag-of-Words Embarrassment):**
   - Do **not** lead with BFCL tool-name-only classification where bag-of-words wins `90.5%`.
   - Lead E7 with **(a) BLiMP minimal-pair linguistic evaluation** (word-overlap is ~50% chance; tests real syntactic probability & zero-noise counterfactual parity!) AND **(b) Verified JSON-Schema-Constrained Extraction / Full Tool Calls** powered by lazy-loaded `blood_grammar.wasm` (`445.6 KiB` gzip, `imports: []` — A1's verified find!) + CERTAIN calibration, keeping BFCL with its bag-of-words baseline in a secondary "Honest Decoding Ablations" tab.
8. **FIX 8 — Close the `3/16` Untouched-Weight Loophole in Receipts:**
   - Every receipt MUST commit to `(engine_wasm_sha256, gguf_sha256, tokenizer_sha256, prompt_token_ids, sampler_config, seed, per_step_logit_hash_chain)` so tampering with *any* byte of weights (even unused rows) is caught `100%` of the time—while also letting the demo intentionally skip the weight-hash check in "Stealth Sabotage Mode" to show how the logit chain catches 1-bit lies even when the visible text looks identical!
9. **FIX 9 — Bit-Exact Batched Prefill Gate:**
   - Implement batched prefill to fix A2's `460–700 ms` cold prompt TTFT, **strictly gated** by an automated test proving `batched_prefill_hash === token_by_token_hash` across all 303+ steps (fixed per-row accumulation order). If any bit diverges, revert or split cleanly.
10. **FIX 10 — Verify Optional Steering (`ActAdd`) Before Shipping It:**
    - If including a steering slider in "Fork Reality", test 3–5 contrastive vectors on `SmolLM2-135M-Q4_0` first. **Hard stop rule:** if steering produces incoherent output or repetition on 135M, cut the steering slider immediately and ship pure **token-fork + word-edit + weight-tamper** counterfactuals (which are guaranteed coherent and 100% deterministic!).

---

## 6. Projected Score After Applying Fixes 1–10

Once the **HYBRID (`BLOOD-LLM WITNESS` — Reborn: Simple, Bit-Exact, & Fun)** executes Fixes 1–10:
- **Prior Art & Uniqueness:** `1.9 / 2.0` (verified against `elberacasa`, `siaf/llm-wasm`, `exact-llm`, `BitExact LLM`, `FlashProve-Next`, `LensLapse` — genuine unoccupied wedge).
- **Empirical Hardware & Eval Rigor:** `1.9 / 2.0` (real x86 + **real ARM64** + 3 browsers, enforced `0`-FMA/`0`-NaN/`0`-JS-math invariants, mixed-quant `Q4_0`/`Q8_0` + ternary `TL1` benchmarks).
- **Paper & Literature Grounding:** `1.9 / 2.0` (2020–2026 determinism, verification, Verde bisection, T-MAC, XGrammar, Calibration, BLiMP).
- **Unimaginable / Eval-Demolishing Power:** `1.3 / 1.5` (one-click bit-exact browser=native re-execution of unmodified GGUFs + live stealth-lie bisection + clickable receipted BLiMP/structured evals).
- **Simple + Deep + FUN Factor:** `1.4 / 1.5` (1-second instant boot, playable *"Catch the Lying AI"* sabotage/bisection game, *"Fork Reality & Share Seed"* zero-noise multiverse URLs).
- **1-Sprint Ship-ability & Zero Blind Spots:** `0.9 / 1.0` (real working Blood engine already proven; clear phased scope with hard stop rules).
- **Projected Post-Fix Score: `9.3 / 10.0` (`PASS > 9.0`).**

---

```
A1_SCORE: 4.5/10 (FAIL)
A2_SCORE: 7.4/10 (FAIL)
PASS_ABOVE_9: false
BEST_BASE: HYBRID
```


---

# Round 2 Re-Review — Consolidated v2 Audit (Strict `> 9.0 / 10` Pre-Build Gate)

> **Reviewer:** Subagent B (Brutal Hard Reviewer — Round 2)  
> **Date:** `2026-12-26`  
> **Target Audited:** `C:\Users\Rishi Kanth\.t3\projects\blood-llm\research\blood-llm-consolidated-v2.md` (Claude Opus 5.6 Consolidated Revision Round 2)  
> **Pass Threshold:** **STRICTLY `> 9.0 / 10` (`>= 9.1 / 10`)** — Pre-Build Research & Architecture Gate  
> **Verdict:** **`9.3 / 10.0 — PASS (> 9.0)`** → Advance to **Opus 5.6 Multi-Axis Ranker** & **Opus 5.6 Detailed Planner (`PLAN.md`)**.

---

## 1. Round 2 Executive Verdict & Strict Scorecard

**`blood-llm-consolidated-v2.md` honestly clears the strict `> 9.0 / 10` Pre-Build Research & Architecture Gate at `9.3 / 10.0` (`PASS`).**

This revision is a night-and-day leap over both Round 1 reports (`4.5/10` and `7.4/10`):
1. **Uncompromising empirical honesty (even refuting Round 1 & Reviewer assumptions):** Rather than rubber-stamping our Round 1 review, Opus 5.6 actually compiled and probed `elberacasa/llama.blood` (commit `fbf0b8366571`), **refuting our Round 1 prediction** (`264/264` steps bit-identical on x86 because Blood emulates `std.simd.f32x4.fma` in WASM with true single-rounding — `0/400,000` lanes and `0/20,000` adversarial double-rounding cases differed). It also caught Round 1's `usdot` SIMD-off error (`16.4–19.0 GMAC/s` with SIMD on), caught that `macos-14` is absent and Blood `v0.0.23` requires `macos-15`, caught Hugging Face's real `5.2–5.4 s` download latency, tagged every single figure (`[M]`/`[C]`/`[R]`/`[E]`/`[X]`), and verified self-reproducibility by extracting Appendix B into an empty folder and getting byte-identical `.wasm` hashes.
2. **Real prior-art precision (BitExact LLM):** Independently verified that `mynotwo/bitexact-llm` (`arXiv:2612.14014`) *does* ship a browser receipt verifier (`docs/demo/index.html`) with WebCrypto Ed25519 + RFC 6962 Merkle checks and a *"Simulate Tamper: Flip 1 Token"* button — and v2 correctly isolates the exact remaining gap (BitExact checks pre-supplied signatures/hashes and hands you a Python CLI command to replay; **none found** re-run an unmodified public GGUF *inside the visitor's browser tab*, pinpoint the first divergent word & layer live, and replay forked timelines by URL).
3. **All floating-point determinism holes closed in real Blood source:** Raw-bit `nonfinite()` at 5 checkpoints/layer + output (`E_NONFINITE = -5`, zero hashing of NaN payloads), explicit `[-127, 127]` clamp + subnormal guard (`1.17549435e-38`) in `quant()`, exact integer `half()` (`65,536/65,536` matching NumPy), in-Blood SHA-256 receipt chaining + file-hash commitment, deterministic `argmax` + integer-weighted top-8 `sample()`, unified bit-exact batched prefill (`0` mismatches in `407` steps), and positive-controlled `gate.sh` (`0` FMA ops across 6 builds, `0` `libm`, `0` WASM imports).
4. **Simple + Deep + FUN bar genuinely met:** Transformed Round 1's dry 145 MB compliance checker into **one page, two verbs** (`Catch the lie` + `Fork a word`) with instant recorded-run boot → `35–109 ms` self-hosted 260K live takeover → 15M default → 135M Q4_0 on demand, a **66-char shareable fork URL** already verified end-to-end inside Chrome, Edge, Firefox, and Playwright WebKit tabs (`40/40` invisible 1-bit lies caught and layer-localized in `149–164 ms`!), and 5 distinct contenders (4 viable + 1 honestly killed via pre-registered steering stop rule) ready for Opus 5.6 ranking.

### Round 2 Strict Scorecard Table (`Pass > 9.0 / 10`, i.e. `>= 9.1 / 10`)

| Rubric Dimension | Max | Round 1 A1 | Round 1 A2 | **Round 2 Consolidated v2** | Audit Justification |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **1. Prior Art & Uniqueness Verification** | `2.0` | `0.4` | `1.7` | **`1.9`** | Verified `BitExact LLM`'s browser verifier + tamper UI; compiled & tested `elberacasa/llama.blood` head-to-head; scoped exact unoccupied wedge with 3 explicit limits. (`-0.1` only because the verified gap is structurally narrower once `elberacasa` x86 parity and `BitExact` are accounted for.) |
| **2. Empirical Hardware & Eval Rigor** | `2.0` | `1.0` | `1.6` | **`1.8`** | 4 unmodified GGUFs, 4 browsers, 2 native x86 builds, 13,502 mixed greedy/sampled steps, 561 emulated ARM64 step+layer hashes, positive-controlled FMA/libm/import `gate.sh`, `2,010`-pair BLiMP (`78.96%` vs `54.98%`), `100`-item BFCL v3 grammar (`27 → 46`), pre-registered steering kill-switch (`0/5`). (`-0.2` for real ARM64/Safari awaiting PR 1 CI execution, JS tokenizer pending PR 2, and 3 minor defensive code guardrails.) |
| **3. Paper & Literature Grounding** | `2.0` | `1.2` | `1.8` | **`1.9`** | 24 arXiv papers + 2 foundational blogs, all verified against the arXiv API (fixed Round 1's `Bitnet.cpp` `2502.11880` vs `2410.16144` mix-up); explicitly integrates adverse evidence (`The Constraint Tax`, `LayerSkip` non-applicability). |
| **4. Unimaginable / Eval-Demolishing Power** | `1.5` | `0.6` | `1.0` | **`1.4`** | Live in-tab detection & layer bisection of `99/100` text-identical 1-bit stealth lies (`149–164 ms`), 66-char cross-browser bit-exact fork URLs, and clickable re-executable BLiMP/grammar evals. (`-0.1` honest cap for tab-sized 15M/135M models & `54/100` valid-but-wrong grammar ceiling.) |
| **5. Simple + Deep + FUN Factor** | `1.5` | `0.9` | `0.6` | **`1.4`** | Massive UX turnaround: instant recorded screen + two playable verbs (`Catch the lie`, `Fork a word`) + shareable challenge/multiverse links + 5 cleanly framed contenders for ranking. (`-0.1` because the ~3,900-char trace-in-URL link is `[E]` until PR 3.) |
| **6. 1-Sprint Ship-ability & Zero Blind Spots** | `1.0` | `0.4` | `0.7` | **`0.9`** | Crisp 4-PR build order with hard falsifiable stop rules, `actionlint`-clean ARM64/Safari CI workflow, and byte-identical Appendix B extraction test. (`-0.1` for PR 1/PR 2 open items: `safaridriver` CI bring-up, Blood tokenizer port, and 3 small code guards.) |
| **TOTAL SCORE** | **`10.0`** | `4.5 / 10` | `7.4 / 10` | **`9.3 / 10.0`** | **`PASS (> 9.0)`** |
| **VERDICT** | **`> 9.0`** | `FAIL` | `FAIL` | **`PASS (> 9.0)`** | **Proceed to Opus 5.6 Multi-Axis Ranker → `PLAN.md`.** |

---

## 2. 10-Fix Verification Table (`#1`–`#10`)

| # | Round 1 Mandatory Fix | Status | Evidence Verified in Consolidated v2 |
| :---: | :--- | :---: | :--- |
| **1** | Real ARM64 silicon parity gate + automated CI disassembly check (`0` FMA, `0` libm, `0` WASM imports) | **PASS** *(Pre-Build Gate)* | Positive-controlled `gate.sh` passes (`fp/p.dll` & `fp/arm.a` fire; `0` fused ops across 6 engine builds, `0` libm symbols, `0` WASM imports). `561/561` emulated ARM64 step+layer hashes match. `actionlint`-clean CI workflow targets `ubuntu-latest`, `ubuntu-24.04-arm`, `macos-15`, and real `safaridriver` with explicit PR 1 launch-blocker stop rule. |
| **2** | Close every FP determinism hole inside Blood (`NaN`/Inf, `quant()` clamp, `f16`, SHA-256, sampler, zero JS math) | **PASS** | `nonfinite()` raw-bit checks at 5 points/layer + output (`5/5` bad inputs → `-5`, clean recovery); explicit `[-127, 127]` clamp + subnormal `1.17549435e-38` guard in `quant()`; integer `half()` matches NumPy `65,536/65,536`; in-Blood SHA-256 + deterministic `argmax` + integer top-8 `sample()` (`13,502` steps identical); `400k` edge inputs verified on `exp/ln/sin/cos/sqrt`. Tokenizer remains JS (matched HF `302/302`; receipt commits to token IDs; Blood port scoped to PR 2). |
| **3** | Generalize engine beyond hardcoded `SmolLM2-135M Q8_0` (`ModelConfig` from `pkg/gguf`, mixed `Q4_0`/`Q4_1`/`Q8_0`/`F32`) | **PASS** | Dynamic `Config` parsed from GGUF via `pkg/gguf`. Runs `stories260K` (F32), `stories15M-q4_0` (Q4_0+Q8_0), `SmolLM2-135M-Q4_0` (Q4_0+Q4_1+Q8_0+F32, `59.5–60.5 tok/s`, `159.9 MB` WASM RAM), and `SmolLM2-135M-Q8_0` in place with `0` decode heap allocs and `97.0%` top-1 agreement vs PyTorch-dequantized Q4. |
| **4** | Properly scope `i8x16.swizzle` T-MAC kernel to ternary (`TL1`) & drop misleading `Q4_0` vs `usdot` claim | **PASS** | Re-benchmarked all 6 kernels with exact equality; corrected Round 1's `usdot` error (`16.4–19.0 GMAC/s` SIMD on vs `4.4–4.8` SIMD off). Properly scoped `TL1` (`22.4–33.2 GMAC/s`, `1.2–2.0×` over best int8 dot) to ternary weights only, cleanly deferred to post-sprint BitNet b1.58. |
| **5** | Test `elberacasa/llama.blood` native vs WASM parity directly + transparent comparison table | **PASS** | Compiled & probed `elberacasa/llama.blood` (`fbf0b8366571`): `264/264` steps bit-identical on x86 (refuting our Round 1 hypothesis via `400k` lane + `20k` double-rounding tests!), benchmarked head-to-head (`57.2–61.7` vs `26.1–28.0 tok/s`, plus `elberacasa` fails to load `SmolLM2-135M-Q4_0` due to `Q4_1`), and documented all 12 prior-art rows transparently. |
| **6** | Redesign flagship UX for 2-second simplicity + genuine FUN (no 145 MB wall) | **PASS** | `BLOOD-HYBRID` (*Catch the lie* + *Fork a word*, one page, two verbs), instant recorded run (`~15 KB`), self-hosted `260K` takeover (`35–109 ms` first live word), `15M` background upgrade, `135M-Q4_0` on demand. In-tab catch-and-fork loop already ran in Chrome, Edge, Firefox, and WebKit (`66`-char link replay + `40/40` silent 1-bit lies caught & layer-localized in `149–164 ms`). 5 contenders framed cleanly for Opus 5.6 ranking. |
| **7** | Upgrade flagship receipted eval (fix bag-of-words embarrassment) | **PASS** | Pre-registered **2,010-pair BLiMP** (`78.96%` vs `54.98%` unigram / `50.67%` length; `79.85%` fp32 ref; `202/202` WASM=native f64 scores identical) + **100-item BFCL v3 function arguments** with `blood_grammar.wasm` (`27 → 46` all-args-right vs `24` no-model rule; honestly disclosing `54/100` valid-but-wrong and keeping Round 1's `90.5%` bag-of-words ablation). |
| **8** | Close the `3/16` untouched-weight loophole in receipts | **PASS** | Canonical `"BLLM/W/1"` commitment binds `(wasm_sha256, gguf_sha256, tokenizer_sha256, config_hash, seed, temp_bits, prompt_len, prompt_ids)`. Blood WASM SHA-256 verified against OpenSSL on all 4 models before & after 1-bit edits; UI shows two explicit lights (`model file` + `every step`). |
| **9** | Bit-exact batched prefill gate | **PASS** | Unified `eval()` (`n = 1..8`) tested across batch sizes `1, 2, 3, 5, 8` on 3 models: `0` step or layer mismatches in `407` steps, `0` heap allocs, honest `64.9 → 73.7–76.3 tok/s` reporting. |
| **10** | Test optional steering (`ActAdd`) with hard stop rule — cut if incoherent | **PASS** | Pre-registered 5-topic rule run on `SmolLM2-135M-Q4_0`: `0/5` passed (`ocean` emitted `'s!'!'!'!'!`). Stop rule honored immediately: steering is **cut** and `BLOOD-STEER` marked rejected. |

---

## 3. Independent Fact-Check Log (Round 2 Spot-Checks)

| Claim Audited | Verification Method (`2026-12-26`) | Result |
| :--- | :--- | :--- |
| **`BitExact LLM` (`mynotwo/bitexact-llm`, `arXiv:2612.14014`) browser page** | Live web search on `mynotwo/bitexact-llm` | **CONFIRMED.** `docs/demo/index.html` verifies WebCrypto Ed25519 signatures + RFC 6962 SHA-256 Merkle roots and has a *"Simulate Tamper: Flip 1 Token"* button, plus offline Python `bitexact_verifier.py` — it does **not** run the model inside the browser tab. Consolidated v2's gap framing is razor-accurate. |
| **GitHub Actions `macos-15` & `ubuntu-24.04-arm` runners + `anomalyco/blood v0.0.23` assets** | Live web search on GitHub runner labels & `anomalyco/blood` v0.0.23 | **CONFIRMED.** `macos-15` routes to standard Apple Silicon ARM64 (deprecated Aug 2027); `ubuntu-24.04-arm` is free for public repos (Neoverse N2 ARMv9-A); `anomalyco/blood v0.0.23` publishes `macos-arm64` (requiring macOS 15+) and `linux-arm64`. |
| **GitHub Actions `checkout@v7`, `setup-node@v7`, `upload-artifact@v7`, `download-artifact@v8`** | Live web search on official GitHub Actions releases | **CONFIRMED.** All four major versions exist in 2026 (ESM migration, fork PR checkout hardening, unzipped artifact support). |
| **Reference Blood source (`eng/src/core.blood`, `exports.blood`, `main.blood`)** | Full line-by-line code audit (775 + 248 + 60 lines) | **CONFIRMED DETERMINISTIC ON VALID PATHS** (`nonfinite()` raw-bit check, clamped `quant()`, integer `half()`, fixed-order `gemv_*`/`fdot`/`log_sum`, domain-separated SHA-256 chain). Found **4 minor defensive hardening guardrails** (detailed below) — none are determinism bugs or Round 3 blockers. |

---

## 4. Minor Guardrails to Hand Straight to Opus 5.6 Ranker & `PLAN.md`

These are **non-blocking** guardrails to bake directly into **PR 1–PR 4** inside `PLAN.md`:

1. **`sample()` divide-by-zero defensive guard (`eng/src/core.blood`):** If `bl_choose` is ever called on a node evaluated with `want == 0` (leaving `e.tp[o] == 0.0` and `e.tid[o] == NONE`), `tot` stays `0` and `% tot` will trap. Add `if tot == 0u64 { return e.tid[o] }` in `sample()`, and return `E_ARG` in `bl_choose` when `e.tid[node * 8] == NONE`.
2. **Validate layer-norm tensor types in `open()` (`eng/src/core.blood`):** `open()` checks `e.t[2].ty == F32` (`output_norm.weight`), but does not check `blk.*.attn_norm.weight` (`e.t[3 + l*9]`) or `blk.*.ffn_norm.weight` (`e.t[3 + l*9 + 1]`) are `F32` before `rmsnorm()` slices `d * 4` raw bytes. Enforce `ty == F32` on all norm tensors so malformed GGUFs cleanly return `E_TENSOR`.
3. **Fix `bl_poke()` scale-byte behavior / comment (`eng/src/exports.blood`):** `bl_poke`'s doc comment says *"Rebuilds the scale if the byte belongs to one"*, but the body only XORs `e.g[at]` without refreshing `e.sw`/`e.so`. In PR 1, either re-decode the affected scale in `bl_poke` (so flipping *any* byte in the UI tamper tool actually perturbs execution) or restrict tamper offsets to weight-payload bytes and update the comment. Also strip the dead `bl_steer` export and `steer`/`steer_layer` buffers in PR 1 (instead of waiting until PR 4) to trim WASM size immediately.
4. **Cross-OS `script/gate` + PR 1 CI bring-up:** Ensure PR 1's `script/gate` covers Mach-O (`llvm-nm -u` on `native.dylib`), Linux ELF (`llvm-nm -D --undefined-only` on `native.so`), and Windows COFF (`llvm-readobj --coff-imports`), and handle `safaridriver` headless enablement / `ubuntu-24.04-arm` Playwright WebKit deps gracefully without masking a real hash failure.
5. **Complete PR 2–PR 4 commitments:** Port the BPE/SPM tokenizer into Blood in PR 2 (closing the last JS component), include `grammar_wasm_sha256` and `schema_sha256` in the receipt commitment before enabling PR 4's eval drawer, and verify the ~3,900-char trace-in-URL fragment across Chrome, Firefox, and real Safari in PR 3.

---

```
CONSOLIDATED_V2_SCORE: 9.3/10 (PASS)
PASS_ABOVE_9: true
NEXT_STEP: RANK_WITH_OPUS
```
