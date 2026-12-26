# BLOOD-LLM consolidated v2: the browser tab that re-runs the AI and names the lie

> Round 2 revision, 2026-12-26. Replaces both Round 1 reports. Answers the hard review's ten fixes.
> Machine: Intel Core Ultra 7 258V, Windows 11, Blood 0.0.23, Node 24.14.0.
> Tags: **[M]** measured today · **[C]** carried from Round 1, not re-run today · **[R]** reported by its authors · **[E]** estimate · **[X]** not done.

## 0. Read this first

**Build BLOOD-HYBRID: one page, two verbs.** *Catch* the lying AI, and *fork* its story at any word. Both run on one engine, written in Blood, that gives the same bits in a browser tab and in a native program.

What now works, on unmodified public GGUF files:

- **Same bits everywhere I could run it.** One 158 KB `.wasm` with no imports gives identical results in Chrome, Edge, Firefox and Playwright's WebKit, and matches two native x86-64 builds, for four models. **[M]**
- **It catches lies you cannot see.** I flipped one bit in the 15M-parameter story model before it answered, 100 times. The text stayed the same 99 times. All 100 flips were caught, and the right layer was named every time, in at most 10 comparisons. **[M]**
- **A story you can fork travels in a link.** A sampled story, forked twice, fits in 66 characters (151 for the 135M chat model). Two other WASM builds, the native build and all four browsers replayed the 15M story exactly. **[M]**
- **The small model earns its place on an honest test.** On BLiMP grammar pairs it scores 78.96%, against 54.98% for a word-frequency baseline. On filling in function arguments, the grammar module raised fully correct answers from 27 to 46 out of 100, against 24 for a rule with no model. **[M]**

What does **not** work, or is not done:

- **No real ARM64 chip and no real Safari has run this.** ARM64 was tested in emulation only. The CI workflow that settles it is written and lint-clean, but has never run. This is the launch blocker (section 4).
- **Steering is cut.** It failed its pre-set rule on all 5 topics.
- **"Boots in under 2 seconds" is false if the page waits for a download.** Here, Hugging Face took 5.2–5.4 s for the 19 MB model and 1.1–4.4 s for the 1.2 MB one. The page must open on a recorded run (section 7).
- **Receipts for LLM output are not new.** BitExact LLM (8 December 2026) already has signed receipts, layer bisection and a browser page with a tamper button. What I did not find anywhere is narrower, and section 2 states it exactly.

## 1. Corrections to earlier rounds

Seven things said in Round 1, the hard review or this round's brief did not survive testing.

| Earlier claim | What I found |
|---|---|
| elberacasa/llama.blood's `f32x4.fma` breaks native = WASM identity (review) | **Refuted on x86.** 264 of 264 steps identical across three models. Blood emulates `fma` in WASM with correct rounding: 0 of 400,000 lanes differed from hardware, and 0 of 20,000 cases built to break a naive emulation. **[M]** |
| Native = browser identity is our unique result (Round 1) | It is not. The engine above has it too, untested and unclaimed by its author. Our claim has to rest on receipts, bisection and replay. |
| `usdot` is slow in WASM, 4.37 GMAC/s (Round 1, repeated in the review) | **Not reproduced.** I get 16.4–19.0 GMAC/s, level with `dot_i16x8_s`. With SIMD switched off I get 4.4–4.8. **[M]** |
| Casting out-of-range floats to `i8` is undefined behaviour here (review, Bug B) | Blood already saturates, the same way on native and WASM. The explicit clamp stays, as a written contract. **[M]** |
| Core under 40 KB gzip (Round 1 gate) | **Missed.** 60,185 B, or 43,494 B built for size. It now holds the GGUF reader, SHA-256, sampler and four weight formats. **[M]** |
| Use `macos-14` for CI (brief) | GitHub's current runner list has no `macos-14`, and Blood needs macOS 15 or later. Use `macos-15`. **[M]** |
| Forking costs 75 ns, "under 1 ms" (Round 1) | True for the bookkeeping only. Seeing the first new word costs one model step: 0.20 ms (260K), 4.2 ms (15M), 24.9 ms (135M). **[M]** |

## 2. Who is already here, and the exact gap

Repository data comes from the GitHub API and READMEs, 2026-12-26.

| Project | Runs the model in a browser tab | Receipt | Finds the bad layer | Native = browser, tested | Fork and replay by link |
|---|---|---|---|---|---|
| **This design** | yes, 0 imports **[M]** | per token and per layer **[M]** | yes, in the tab **[M]** | yes, x86-64 **[M]**; ARM64 chip **[X]** | yes **[M]** |
| [elberacasa/llama.blood](https://github.com/elberacasa/llama.blood) (0 stars) | yes, 143.5 KiB gzip, 0 imports | none found | no | identical in my test; not claimed | none found |
| [Heman10x-NGU/llama.blood](https://github.com/Heman10x-NGU/llama.blood) (111) | no; Metal, 16 agents on one prompt | none found | no | not applicable | no |
| [Traves-Theberge/llama.blood](https://github.com/Traves-Theberge/llama.blood) (7) | yes; 178 architectures, also NVIDIA | none found | no | no claim found | none found |
| [bruce3401/llm.blood](https://github.com/bruce3401/llm.blood) (1) | no mention | none found | no | not applicable | no |
| [siaf/llm-wasm](https://github.com/siaf/llm-wasm) (3) | yes, 24–75 KB, WAT and WebGPU | none found | no | no claim found | none found |
| [BitExact LLM](https://github.com/mynotwo/bitexact-llm) | **no**; its page checks the signature and hash tree, then gives you a command to replay on your CPU | **yes**, signed | **yes**, in Python | GPU = x86 = Apple Silicon **[R]** | none found |
| [exact-llm](https://github.com/novain-shibu/exact-llm) (0) | no; its page checks a proof **without** the weights | yes | per-operation checks | integer model, by design | no |
| [FlashProve-Next](https://github.com/s-JoL/FlashProve-Next) (0) | no; Rust/WASM proof checker | yes, a proof | no | not applicable | no |
| [LensLapse](https://arxiv.org/abs/2611.41539) | yes; logit lens during training | no | no | no | no |
| [wllama](https://github.com/ngxson/wllama) (1,462), [WebLLM](https://github.com/mlc-ai/web-llm) (19,511), [Transformers.js](https://github.com/huggingface/transformers.js) (16,533) | yes | none found | no | no claim found | none found |
| [Thinking Machines Lab, 2025](https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/) | no; server GPUs | no | no | same answer at any batch size **[R]**; not across devices | no |
| [ezkl](https://github.com/zkonduit/ezkl) (1,240), zkLLM, opML, Verde | proof or dispute systems, not chat pages | proof or commitment | Verde and opML: yes | varies | no |

**The gap, in one sentence:** I found no project where a visitor's own browser tab re-runs an unmodified public GGUF model, checks someone else's answer bit for bit, and shows the first word and the layer where it changed, with nothing to install.

Three limits on that sentence:

1. It rests on searches made on 26 December 2026. "None found" is not "none exists".
2. exact-llm and FlashProve do something harder. Their checker does not need the weights. Ours re-runs the whole model, so it only suits models that fit in a tab.
3. siaf/llm-wasm is smaller, and reports 64.4 tok/s on a larger model using four threads **[R]**. **Do not claim smallest or fastest.**

**Head to head with elberacasa**, the closest neighbour. Same Q8_0 file, Node, one thread, runs interleaved:

| | This engine | elberacasa, as shipped |
|---|---|---|
| Decode, SmolLM2-135M Q8_0 | **57.2–61.7 tok/s**; 53.9–57.4 with receipts on **[M]** | 26.1–28.0 tok/s, short 8-token answer **[M]** |
| SmolLM2-135M **Q4_0** file | loads **[M]** | fails to load: the file holds Q4_1 tensors, which it does not list **[M]** |
| Module, gzip | 60,185 B **[M]** | 147,774 B **[C]** |
| Wins over us | – | more formats, draft-model speculation, built-in JSON, a live site |

## 3. The engine

About 1,000 lines of Blood. The host page passes in bytes, integers and one float, the sampling temperature. It does no arithmetic on model values. Full source is in Appendix B.

### 3.1 What it runs

`ModelConfig` is read from the GGUF header; nothing is hardcoded. Weights are used in place, unmodified.

| Model | File | Weight formats found in the file | Memory in WASM, 512 tokens | Use |
|---|---|---|---|---|
| stories260K | 1,185,376 B | F32 only | 7.4 MB | first live run, CI |
| stories15M-q4_0 | 19,077,344 B | Q4_0, plus a Q8_0 output layer | 36.2 MB | default toy |
| SmolLM2-135M-Instruct Q4_0 | 91,893,088 B | 207 Q4_0, 3 Q4_1, Q8_0 embedding, F32 norms | 159.9 MB | chat, evals |
| SmolLM2-135M-Instruct Q8_0 | 144,811,360 B | Q8_0, F32 norms | 208.5 MB | the "claimed model" in the swap trick |

The three files the page would fetch (not the Q8_0 one) answer cross-origin range requests with `access-control-allow-origin: *`. **[M]**

**Fidelity.** Against PyTorch fp32 on 320 positions, the top word agrees 97.5% of the time for Q8_0 and 75.3% for Q4_0. That gap comes from the Q4_0 *file*: against the same Q4 weights expanded in PyTorch, the engine agrees 97.0% (200 positions). **[M]** The two story models were checked only by eye: they write coherent stories. No reference comparison was run for them.

### 3.2 Closing the floating-point holes

| Hole | What the engine does now | Test |
|---|---|---|
| NaN and infinity | `nonfinite()` checks raw bits at five points per layer and at the output. `bl_eval` returns `-5` and hashes nothing | Injected NaN, −NaN with payload, +Inf, −Inf, 1e38: all return `-5`, and the next clean run gives the original chain. Native, SIMD and scalar agree **[M]** |
| `quant()` range | Clamped to [−127, 127]. A block whose scale is below the smallest normal float becomes zero, because `1/s` could overflow | same suite **[M]** |
| Half floats | Decoded in Blood with integer operations | 65,536 of 65,536 match NumPy **[M]** |
| Token choice | `argmax`: lowest id wins a tie. Sampling: integer weights over the top 8, integer seed | 13,502 mixed greedy and sampled steps identical **[M]** |
| Hashing | SHA-256 in Blood | same suites **[M]** |
| `exp`, `ln`, `sin`, `cos`, `sqrt` | Compiled in; no system math library | about 400,000 inputs each, native = SIMD = scalar **[M]** |
| Bad input | Fixed codes: `-1` handle, `-2` file, `-3` tensor, `-4` full, `-6` argument | truncated, corrupt and empty files; bad token, parent and count **[M]** |

**One part is still JavaScript:** the tokenizer. It matched the Hugging Face tokenizer on 302 of 302 texts **[M]**, and the receipt commits to token *ids*, so a tokenizer bug cannot change a verified result. It could change what the ids say on screen. Porting it to Blood is in PR 2.

### 3.3 The machine-code gate

`gate.sh` disassembles every build and fails on any fused multiply-add, any imported math function or any WASM import. It also needs two control builds to *fire*, so a broken scan cannot pass.

```
control x86-64 (calls fma)         fused ops    1 of  13793 instructions  expect fires PASS
control arm64 linux (calls fma)    fused ops    2 of  37942 instructions  expect fires PASS
engine x86-64 AVX2 dll             fused ops    0 of  60469 instructions  expect zero  PASS
engine x86-64 exe                  fused ops    0 of  63994 instructions  expect zero  PASS
engine arm64 linux                 fused ops    0 of  50167 instructions  expect zero  PASS
engine wasm simd                   fused ops    0 of  68726 instructions  expect zero  PASS
engine wasm simd_z                 fused ops    0 of  43533 instructions  expect zero  PASS
engine wasm scalar                 fused ops    0 of  72878 instructions  expect zero  PASS
(each wasm: imports [])   x86 dll: libm symbols 0 of 50 imports   arm64: 0       exit 0
```

I broke the gate on purpose. With LLVM missing it exits 2, and an empty module fails. An earlier version printed PASS for empty modules; that is fixed.

### 3.4 Size and speed

| Build | Raw | gzip -9 | Imports |
|---|---|---|---|
| `simd.wasm` (`--opt 3`) | 158,486 B | 60,185 B | 0 |
| `simd_z.wasm` (`--opt z`) | 103,993 B | 43,494 B | 0 |
| `scalar.wasm` (no SIMD) | 165,196 B | 60,373 B | 0 |
| `blood_grammar.wasm`, loaded only when used | 1,368,393 B | 444,168 B | 0 |
| same, `--opt z` | 719,851 B | 269,750 B | 0 |

| Model, Node, one thread **[M]** | Receipts off | Receipts on | Heap allocations while decoding |
|---|---|---|---|
| stories260K | 9,174 tok/s | 7,463 tok/s | 0 |
| stories15M Q4_0 | 443 tok/s | 348 tok/s | 0 |
| SmolLM2-135M Q4_0 | 59.5–60.5 tok/s | 55.7–55.9 tok/s | 0 |
| SmolLM2-135M Q8_0 | 57.2–61.7 tok/s | 53.9–57.4 tok/s | 0 |

An earlier session on the same machine gave 49–55 tok/s for the Q4_0 model. Treat ±15% as normal. In browser workers, 135M steps took 26–30 ms with full logit hashing on.

### 3.5 Batched prompt reading: passed its gate

Batches of 1, 2, 3, 5 and 8 tokens gave the same hash for every step and layer: **0 mismatches in 407 steps** across three models. **[M]** One token and eight tokens go through the same code, with one fixed order of addition, so this holds by design as well.

The gain is modest: 64.9 → 73.7–76.3 tok/s on the 135M model. Skipping output scores for words nobody needs is worth more (about 1.28×).

### 3.6 Kernels, and where the lookup-table trick belongs

All integer kernels gave exactly equal results. Three matrix shapes, two runs. **[M]**

| Kernel | SIMD, GMAC/s | SIMD off |
|---|---|---|
| **TL1 lookup, ternary weights** (`i8x16.swizzle`) | **22.4–33.2** | 0.26 |
| int8 dot (`i32x4.dot_i16x8_s`) | 14.5–19.7 | 3.7–4.3 |
| int8 dot (`usdot`) | 16.4–19.0 | 4.4–4.8 |
| Q4_0 with block scales, the engine's kernel | 12.5–13.5 | 3.3–3.5 |
| Q8_0 with block scales, the engine's kernel | 11.9–13.7 | 3.2–3.4 |
| Fair JavaScript, int8 dot | 1.7–2.0 | – |

TL1 is 1.2–2.0× faster than the best int8 dot for each shape, **on ternary weights only**. I make no claim that it helps Q4_0. It stays out of the launch and is saved for a BitNet b1.58 model. With SIMD off it is slower than plain JavaScript, so it needs a SIMD check.

## 4. Same bits: what ran, and what did not

Each row hashes every output score of every step. "Equal" means equal to every other row for that model.

| Where | 260K | 15M | 135M Q4_0 | 135M Q8_0 |
|---|---|---|---|---|
| Native x86-64 with AVX2 | equal | equal | equal | equal |
| Native x86-64 without AVX | equal | equal | equal | equal |
| Node (V8), Bun (JavaScriptCore) | equal | equal | equal | equal |
| Chrome 159.0.8154.113, Edge 159.0.4402.78 | equal | equal | equal | equal |
| Firefox 162.0.1, WebKit 27.2 (Playwright builds) | equal | equal | equal | equal |
| WASM without SIMD, WASM built for size | equal | equal | – | – |
| **ARM64 build, emulated on x86** | 325 of 325 steps | 201 of 201 | 35 of 35 | – |
| **macOS ARM64 build** | not built: Windows lacks Apple's `libtool` | | | |
| **Real ARM64 chip** | **[X]** | **[X]** | **[X]** | **[X]** |
| **Real Safari, any phone** | **[X]** | **[X]** | **[X]** | **[X]** |

- **Catching and forking also ran inside the tab.** In each of the four browsers, a worker decoded the 66-character link and replayed it correctly, then caught 40 of 40 one-bit lies and named the right layer 40 of 40 times. The text was unchanged in all 40. One check took 149–164 ms. **[M]**
- Browser run: 1,132 steps per browser. Combined hashes: 260K `a61ad3293059bf24`, 15M `3a3c4064015bb15d`, Q4_0 `a770dae539d9057a`, Q8_0 `5ff365e784e7f535`.
- Longer run: 13,502 random greedy and sampled steps on the two small models, about 115 million numbers. Native = SIMD = no-SIMD.
- The native build reproduces the browsers' four combined hashes in full, all 64 hex digits each.
- The Q8_0 hashes also equal those from Round 1's separate engine: `53db65fdaf9ccb68…`, `f83175dfebf048d7…`, `fbb593fbf22ec220…`.
- The ARM64 rows ran the real ARM64 machine code in the Unicorn emulator and compared every step *and layer* hash. That tests the compiler's output. It does not test a chip's floating-point unit.

**Why I expect real ARM64 to pass:** IEEE 754 fixes the result of add, multiply, divide and square root. The usual ways ARM differs are fused operations, the system math library and NaN bits, and each is removed or rejected. That is a reason to expect it, not proof.

### 4.1 The CI that settles it

It costs nothing on a public repository. `actionlint` 1.7.12 reports no problems. **It has not run on GitHub**, because this task did not include pushing code. The Safari driver script did run here, against real Chrome through ChromeDriver, and gave the correct hashes.

`script/build`, `script/gate`, `script/models` and `test/*` are PR 1's names for the Appendix B files.

```yaml
name: bit-exact
on: [push, pull_request]
permissions: { contents: read }
env: { BLOOD_VERSION: 0.0.23, HF: https://huggingface.co }
jobs:
  engine:                       # one job per CPU: build, scan the machine code, compare hashes
    strategy:
      fail-fast: false
      matrix:
        include:
          - { os: ubuntu-latest,    asset: linux-x86_64, lib: native.so,    cpu: x86-64 }
          - { os: ubuntu-24.04-arm, asset: linux-arm64,  lib: native.so,    cpu: arm64 }
          - { os: macos-15,         asset: macos-arm64,  lib: native.dylib, cpu: arm64 }
    runs-on: ${{ matrix.os }}
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: 24 }
      - name: Show the real CPU
        run: uname -m; (lscpu || sysctl -n machdep.cpu.brand_string) | head -20
      - name: LLVM tools
        run: |
          if [ "$RUNNER_OS" = macOS ]; then brew install llvm lld; echo "$(brew --prefix llvm)/bin" >> "$GITHUB_PATH"; echo "$(brew --prefix lld)/bin" >> "$GITHUB_PATH"
          else sudo apt-get update && sudo apt-get install -y clang llvm lld; for t in llvm-objdump llvm-nm wasm-ld; do command -v $t || sudo ln -s "$(ls /usr/bin/$t-* | tail -1)" /usr/local/bin/$t; done; fi
      - name: Blood toolchain, checked against the release checksums
        env: { GH_TOKEN: "${{ github.token }}" }
        run: |
          gh release download "v$BLOOD_VERSION" -R anomalyco/blood -p "blood-$BLOOD_VERSION-${{ matrix.asset }}.tar.gz" -p SHA256SUMS.txt
          grep "${{ matrix.asset }}" SHA256SUMS.txt | (sha256sum -c - || shasum -a 256 -c -)
          mkdir -p "$HOME/blood" && tar xzf blood-*.tar.gz -C "$HOME/blood" --strip-components=1
          echo "$HOME/blood/bin" >> "$GITHUB_PATH"
      - name: Models, pinned by SHA-256
        run: |
          mkdir -p models
          curl -fsSL "$HF/ggml-org/models/resolve/main/tinyllamas/stories260K.gguf" -o models/stories260K.gguf
          curl -fsSL "$HF/ggml-org/models/resolve/main/tinyllamas/stories15M-q4_0.gguf" -o models/stories15M-q4_0.gguf
          curl -fsSL "$HF/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q4_0.gguf" -o models/smol135-q4.gguf
          sha256sum -c models.sha256 || shasum -a 256 -c models.sha256
      - name: Build native and WASM
        run: ./script/build ${{ matrix.lib }}
      - name: Gate 1, no fused multiply-add, no libm, no imports
        run: ./script/gate ${{ matrix.cpu }}
      - name: Gate 2, native = WASM = golden hashes
        run: |
          python3 -m pip install --user --break-system-packages numpy || python3 -m pip install --user numpy
          for m in stories260K stories15M-q4_0 smol135-q4; do
            python3 test/native.py eng/out/${{ matrix.lib }} models/$m.gguf golden/$m.json
            node test/wasm.mjs eng/out/simd.wasm models/$m.gguf golden/$m.json
          done
      - uses: actions/upload-artifact@v7
        if: matrix.os == 'ubuntu-latest'
        with: { name: wasm, path: eng/out/*.wasm }
  browsers:                     # the same .wasm file in every browser, on x86 and on ARM
    needs: engine
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, ubuntu-24.04-arm, macos-15]
        browser: [chromium, firefox, webkit]
        include:
          - { os: macos-15, browser: safari }
    runs-on: ${{ matrix.os }}
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: 24 }
      - uses: actions/download-artifact@v8
        with: { name: wasm, path: eng/out }
      - run: ./script/models
      - if: matrix.browser != 'safari'
        run: npm ci && npx playwright install --with-deps ${{ matrix.browser }} && node test/browser.mjs ${{ matrix.browser }} golden
      - name: Real Safari (Playwright's WebKit is not Safari)
        if: matrix.browser == 'safari'
        run: |
          sudo safaridriver --enable
          safaridriver -p 4444 & sleep 3
          node test/webdriver.mjs http://127.0.0.1:4444 safari golden
```

**Launch rule:** if any row differs, the page says "x86-64 only" or does not ship. A phone check is manual: open the page on one iPhone and one Android phone and compare the four hashes above.

## 5. Receipts

### 5.1 What is committed

```
commitment = wasm_sha256 ‖ gguf_sha256 ‖ tokenizer_sha256 ‖ model_config_hash
           ‖ seed (u64) ‖ temperature (f32 bits) ‖ prompt length (u32) ‖ prompt_token_ids (u32 each)
root       = SHA256("BLLM/W/1" ‖ commitment)

for each token:   link 0      = SHA256(previous step hash, or root ‖ token id ‖ position)
for each layer:   link l+1    = SHA256(link l ‖ SHA256(values after layer l))
at the end:       step hash   = SHA256(last link ‖ SHA256(output scores))
```

All integers are little-endian. A 135M step has 32 links. Blood computes every hash except `wasm_sha256`: a module cannot hash itself, so the page passes it in from WebCrypto. My test runs set that field to zero so that different builds could be compared.

### 5.2 Finding the lie

Each link contains the one before it, so once two chains differ, they differ from there on. Binary search therefore finds the first bad link. This is the idea behind Verde's dispute protocol.

| Lie | Result **[M]** |
|---|---|
| One weight bit flipped, 260K model, 100 trials | 98 caught by the chain, right layer 98 of 98, at most 10 comparisons |
| Same, 15M model, 100 trials | **100 caught, right layer 100 of 100**, at most 10 comparisons over 360 links. Text unchanged in 99 |
| Same, 135M Q4_0, 16 trials | **16 caught, right layer 16 of 16**, 12 comparisons over 1,696 links. Text unchanged in all 16 |
| Same, 135M Q8_0, 16 trials | 14 caught, right layer 14 of 14. Text unchanged in 7 |
| One bit flipped **in the middle of an answer**, 15M, 100 trials | 97 caught, 94 of them with unchanged text. Right layer 97 of 97. Exact word 63 of 97 |
| Same, 135M Q4_0, 12 trials | 9 caught, 6 of them with unchanged text. Right layer 9 of 9. Exact word 2 of 9 |
| Q4_0 model sold as Q8_0 | caught at step 0, layer 0, in 12 comparisons |
| One word forced to the runner-up | sampler check names the exact word |
| One prompt token edited | names the exact token |
| One forked word in a link changed | caught |

**What the search names.** It names the *first word whose numbers changed*. A forced word or an edited prompt is therefore found exactly. A flipped weight has no effect until some word uses it, so the word named can come later than the sabotage: up to 10 steps later in these runs. A weight flipped before the run usually shows up at the very first token. The layer was right in every case caught. The page must say "first word affected", not "the word they attacked".

**The loophole.** The chain alone misses weights the run never used: 2 of 100 and 2 of 16 flips made before the run, and 3 of 100 and 3 of 12 made during it. The file hash in the commitment covers a doctored file. This holds by construction, because any edit changes a SHA-256. What needed testing was the hash itself: for all four models, the value Blood computes in WASM equals OpenSSL's, before and after a one-bit edit. **[M]** A flip in memory that never changes a number changes no answer either. A full receipt needs both checks, and the page shows them as two separate lights.

Checking costs the same as running: 10 ms for 65 steps (260K), 134 ms for 45 (15M), 1.4 s for 53 (135M Q4_0).

### 5.3 What a receipt does not prove

- It does not say the answer is **true**, only which computation produced it.
- It does not say **who** ran it. That needs a signature, which is not built.
- It means nothing until someone **re-runs** it. Hashes alone can be made up.
- The bisection here runs with both full traces on one machine. A two-party version, where a referee re-runs only the disputed layer, needs that layer's inputs too. **[X]**

## 6. Evals: what the small model can honestly claim

Settings were fixed before I saw results, except where noted. Seed 20261226.

### 6.1 BLiMP: which sentence is grammatical?

30 pairs from each of the 67 paradigms, 2,010 pairs. The model wins a pair if it gives the correct sentence a higher probability. SmolLM2-135M-Instruct Q4_0. **[M]**

| Method | Accuracy | 95% interval |
|---|---|---|
| **Blood engine, Q4_0** | **78.96%** | 77.1–80.7 |
| PyTorch, fp32 weights | 79.85% | – |
| Word-frequency sum | 54.98% | 52.8–57.1 |
| Shorter sentence wins | 50.67% | 48.5–52.9 |

- Best: determiner–noun agreement, 94.2%. Worst: island effects, 66.2%. It beats chance on 60 of 67 paradigms.
- The 4-bit file agrees with fp32 on 91.8% of pairs. The two are level overall: 91 pairs only fp32 got right, 73 only the engine.
- WASM and native gave identical 64-bit scores on 202 of 202 sentences checked.
- **This is not a record**, and nothing here beats a larger model. The point is that anyone can recompute any row in a tab.

### 6.2 Filling in function arguments

100 flat-schema items from BFCL v3 "simple", chosen by seed from 391 that qualify. Greedy decoding, SmolLM2-135M Q4_0. My own scorer, modelled on BFCL's accepted-answer lists, not the official one. **[M]**

| Method | Valid against schema | All arguments right | Valid but wrong |
|---|---|---|---|
| Model alone | 62 | 27 (19–36) | 35 |
| **Model with `blood_grammar.wasm`** | **100** | **46 (37–56)** | 54 |
| No model: copy numbers and names in order | 98 | 24 (17–33) | 74 |

- The grammar made 20 items right and 1 item wrong.
- **100% valid is by construction**, so it is not the result. The result is 27 → 46, with a no-model rule at 24.
- **More than half of the valid answers are wrong.** The page must say so.
- My first run did not tell the model which fields were required, which was unfair to it. That run gave 22 → 48. The table shows the fairer second run, which I added after seeing the first.
- *The Constraint Tax* (2605.26128) found the opposite: strict schemas lowered accuracy on its tasks. Here most of the gain comes from fixing types and missing fields. Do not generalise.
- Cost: 13–27 ms to load the vocabulary, up to 22 ms to compile a schema, about 0.1 ms per word.

### 6.3 Steering: cut

Rule, set in advance: ship only if 4 of 5 topics raise on-topic answers by half, beat a random push of equal size, and stay fluent. **0 of 5 passed.** The "ocean" setting printed `'s!'!'!'!'!`. **[M]** I tried one recipe: mean differences at 3 layers and 3 strengths, the weakest 0.3× the normal signal. A gentler push or another method might work. This shows the recipe failed, not that steering cannot work on this model. By the rule, it is cut.

The logit lens works (the last layer matched the output 48 of 48 times) but is dull on this model. The winning word usually takes the lead only at the last of 30 layers. LensLapse also got there first.

### 6.4 Kept from Round 1 as an ablation

On picking the right tool *name*, a bag-of-words rule scored 90.5% and this model 75.0% **[C]**. That stays on the page as a counter-example.

## 7. Five contenders

All five use the engine above. "Closest" is the nearest existing thing I found.

### 1. BLOOD-WITNESS: Catch the Lying AI

- **Two-second hook:** two identical answers side by side. *"One of these AIs was tampered with. Which one?"* You can't tell. Press **Catch it**, and a beam halves its way down to one word and one layer.
- **How you play:** you are the crooked provider. Pick a trick (flip one bit, swap in a cheaper model, force a word, edit the prompt) and try to slip it past the page. Then send a friend the doctored answer.
- **The depth:** the receipt chain and binary search of section 5.
- **Evidence:** 100 of 100 one-bit lies caught on the 15M model, 99 of them invisible in the text. Forced words are named exactly. For flipped weights the page names the layer and the first word affected.
- **Closest:** BitExact LLM's page also has a tamper button. It checks hashes that were supplied to it; it does not run the model.
- **Trade-off:** it proves which computation ran, not that the answer is true. Checking costs a full re-run.
- **Kill it if:** a real ARM64 chip or real Safari gives different bits and cannot be fixed in two days; or fewer than 4 of 5 first-time testers can say what happened after one round.

### 2. BLOOD-FORK: the multiverse in a link

- **Two-second hook:** a story on screen, every word clickable. Click *park*, choose *zoo*, and a second timeline grows beside the first.
- **How you play:** fork, fork again, then copy a link. Your friend sees the same two worlds, word for word.
- **The depth:** branches share history. A new branch copies no cached state; it just points at its parent. A forked run equals a fresh run exactly, 9 of 9 on three models.
- **Evidence:** a 66-character link replayed exactly in three other builds and in four browsers. First new word: 4.2 ms on the 15M model.
- **Closest:** story-branching tools exist. I found none whose link replays bit for bit from the seed alone.
- **Trade-off:** a plain-text link could show the same story. The exact replay matters only when paired with checking.
- **Kill it if:** testers do not fork a second time without being asked.

### 3. BLOOD-EVAL: the scoreboard you can re-run

- **Two-second hook:** a score table where every row has a **▶ Re-run in my tab** button that turns green or red.
- **How you play:** guess the grammatical sentence before the model does, then check its score and ours.
- **The depth:** BLiMP and function arguments, with baselines and the losing rows shown.
- **Evidence:** 78.96% on BLiMP; 27 → 46 on arguments; identical scores on 202 of 202 sentences.
- **Closest:** eval sites publish numbers. I found none that recomputes them, bit for bit, in the reader's tab.
- **Trade-off:** the honest model is a small one, and the grammar module adds 444 KB on demand.
- **Kill it if:** a 30-pair row takes more than 30 s in a mid-range laptop's browser. About 10 s is my estimate. **[E]**

### 4. BLOOD-STEER: bend the AI's mind

- **Two-second hook:** a slider marked *ocean*. Drag it, and the story fills with water.
- **The depth:** logit lens and activation steering, replayable by link.
- **Evidence: the kill switch fired.** 0 of 5 topics passed; see 6.3. One recipe was tried.
- **Closest:** LensLapse has the in-browser logit lens.
- **What would revive it:** gentler strengths, another recipe or a larger model that passes the same rule on fresh prompts. That is a separate project.
- **Status: rejected.** Listed so that the ranking has a complete field.

### 5. BLOOD-HYBRID: WITNESS + FORK (recommended)

- **Two-second hook:** a story is already on the page. Two buttons: **Catch the lie** and **Fork a word**.
- **How you play:** fork a story, slip in a lie, and send the link. Your friend's tab replays it and either turns green or points at the first word that changed, and the layer.
- **Two kinds of link:** a short fork link holds only the final hash, so it can say *match* or *differs*. To name the word and layer, the link must carry the trace: 360 hashes cut to 8 bytes make about 3,900 characters for a 45-word story, still small enough for a URL fragment. **[E]** That longer link is not built yet.
- **Why together:** each covers the other's weak spot. Forking gives checking something worth sharing, and checking gives the fork link its reason to exist.
- **Closest:** the gap sentence in section 2.
- **Trade-off:** two verbs instead of one. The eval table stays in a closed drawer to protect the first screen.
- **Kill it if:** either half's own kill rule fires. Then ship the surviving half alone.

```
┌──────────────────────────────────────────────────────────────┐
│  Once upon a time, a little boy named Tim went to the park…  │
│                                              ▲ click any word │
│     [ Catch the lie ]        [ Fork a word ]                  │
│  model file ● match     every step ● match        copy link   │
│                                                 ▸ Receipts    │
└──────────────────────────────────────────────────────────────┘
```

**How it opens fast.** The page includes one recorded run: its words, top choices and full hash trace, about 15 KB for 45 words. **[E]** That is on screen at once and labelled *recorded*. The 1.2 MB model ships from our own site, so there is no redirect. The first live check runs on it. The 19 MB model loads behind and takes over; the 92 MB chat model loads only on request. From a local server the first live word took 35–109 ms (260K), 272–546 ms (15M) and 1.7–2.4 s (135M Q4_0) across the four browsers. **[M]**

### Inputs for the ranking

These are my judgements, for the ranking round to challenge.

| | Fun in 2 s | Depth | Room left by others | Evidence today | Sprint fit |
|---|---|---|---|---|---|
| WITNESS | high | high | medium: BitExact is close | strong | yes |
| FORK | high | medium | medium | strong | yes |
| EVAL | medium | medium | high | strong | yes |
| STEER | high if it worked | medium | low: LensLapse | **failed** | no |
| **HYBRID** | **high** | **high** | **high** | **strong** | yes, with the drawer last |

## 8. Build order and stop rules

| PR | Contents | Stop rule |
|---|---|---|
| **1** | Engine, `gate.sh`, golden hashes, the CI above | Any hash differs on real ARM64 or Safari: stop and fix, or label the page x86-64 only |
| **2** | Page shell, recorded run, 260K and 15M models, **Catch the lie**, tokenizer in Blood | First screen needs the network, or 4 of 5 testers do not get it |
| **3** | **Fork a word**, short link, long link with the trace, link replay | A link fails to replay in any CI browser |
| **4** | Drawer: BLiMP rows, grammar module, 135M model on request | Cut first if time runs short |
| Later | TL1 with a BitNet model; signatures; two-party disputes | not in the sprint |

Two additions before PR 4: the commitment needs the grammar module's hash and the schema's hash, and the steering export must be removed.

## 9. What a hostile reader will say

- **"BitExact LLM did this three weeks ago."** It did receipts and bisection first, on GPUs, for far larger models. Its page checks a signature. Ours runs the model. We should cite it on the page.
- **"Just hash the text."** The text was unchanged in 99 of 100 lies.
- **"Just hash the model file."** That shows you hold the right file, not that the answer came from it. The page shows both lights for this reason.
- **"It's a toy model."** Yes. Re-running is only practical for models that fit in a tab. Exact-llm and FlashProve cover the rest.
- **"elberacasa is already bit-identical."** Yes, in my test, and we should say so. It has no receipts, bisection or replay links.
- **"WebAssembly is already deterministic."** Mostly. NaN bits and relaxed SIMD are not, and the native side is not covered at all. That is what the gate is for.
- **"The grammar result is just valid JSON."** Correct answers went from 27 to 46. 54 are still wrong, and the page says so.

## 10. The ten fixes

| # | Fix | Status | Key number |
|---|---|---|---|
| 1 | Real ARM64 gate and disassembly check | **Half done.** Disassembly gate passes; ARM64 emulated only; CI written, **not run** | 0 fused ops in 6 builds; 561 of 561 emulated steps; 0 real-chip steps |
| 2 | Close float holes in the engine | Done, except that the tokenizer is still JavaScript | 5 of 5 bad values → code −5; 65,536 of 65,536 half floats |
| 3 | General engine, mixed formats | Done | 4 models, 4 formats; Q4_0 at 59.5–60.5 tok/s |
| 4 | Scope the lookup kernel | Done | TL1 22.4–33.2 against 14.5–19.7 GMAC/s, ternary only |
| 5 | Test elberacasa parity | Done; prediction refuted | 264 of 264 steps identical |
| 6 | Playable design, no 145 MB wait | Designed; page **not built** | 66-character link; first live word 35–109 ms, local server |
| 7 | Better evals | Done; no calibration run | BLiMP 78.96% against 54.98%; arguments 27 → 46 |
| 8 | Close the untouched-weight loophole | Done | Blood's file hash correct on 4 of 4 models, and on 4 of 4 edited copies |
| 9 | Bit-exact batched prompt | Done | 0 mismatches in 407 steps |
| 10 | Test steering or cut it | Done; **cut** | 0 of 5 topics passed |

## 11. Papers

Titles, authors and dates were checked today against the arXiv API. A venue appears only where arXiv or the publisher's page confirms it.

**Low-bit kernels**
1. Wei et al. *T-MAC: CPU Renaissance via Table Lookup for Low-Bit LLM Deployment on Edge.* EuroSys 2025. [2407.00088](https://arxiv.org/abs/2407.00088). Source of the lookup idea; the WASM `swizzle` mapping is ours.
2. Ma et al. *The Era of 1-bit LLMs: All Large Language Models are in 1.58 Bits.* arXiv 2024. [2402.17764](https://arxiv.org/abs/2402.17764).
3. Wang et al. *Bitnet.cpp: Efficient Edge Inference for Ternary LLMs.* [ACL 2025](https://aclanthology.org/2025.acl-long.457/). [2502.11880](https://arxiv.org/abs/2502.11880). The TL1 layout. An earlier report by overlapping authors is *1-bit AI Infra: Part 1.1*, [2410.16144](https://arxiv.org/abs/2410.16144). Round 1 mixed up the two.

**Constrained output**
4. Willard and Louf. *Efficient Guided Generation for Large Language Models* (Outlines). arXiv 2023. [2307.09702](https://arxiv.org/abs/2307.09702).
5. Dong et al. *XGrammar: Flexible and Efficient Structured Generation Engine for Large Language Models.* MLSys 2025. [2411.15100](https://arxiv.org/abs/2411.15100).
6. Geng et al. *JSONSchemaBench: A Rigorous Benchmark of Structured Outputs for Language Models.* arXiv 2025. [2501.10868](https://arxiv.org/abs/2501.10868).
7. Beurer-Kellner, Fischer and Vechev. *Guiding LLMs The Right Way: Fast, Non-Invasive Constrained Generation* (DOMINO). [PMLR 235, 2024](https://proceedings.mlr.press/v235/beurer-kellner24a.html). [2403.06988](https://arxiv.org/abs/2403.06988).
8. Ray. *The Constraint Tax.* arXiv 2026. [2605.26128](https://arxiv.org/abs/2605.26128). Evidence against us; see 6.2.

**Decoding and state**
9. Leviathan, Kalman and Matias. *Fast Inference from Transformers via Speculative Decoding.* ICML 2023. [2211.17192](https://arxiv.org/abs/2211.17192).
10. Elhoushi et al. *LayerSkip: Enabling Early Exit Inference and Self-Speculative Decoding.* [ACL 2024](https://aclanthology.org/2024.acl-long.681/). [2404.16710](https://arxiv.org/abs/2404.16710). Not used: the best word often appears only at the last layer here.
11. Snell et al. *Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model Parameters.* arXiv 2024. [2408.03314](https://arxiv.org/abs/2408.03314).
12. Xiao et al. *Efficient Streaming Language Models with Attention Sinks* (StreamingLLM). ICLR 2024. [2309.17453](https://arxiv.org/abs/2309.17453).

**Verifying a run**
13. Arun et al. *Verde: Verification via Refereed Delegation for Machine Learning Programs.* arXiv 2025. [2502.19405](https://arxiv.org/abs/2502.19405). The dispute search.
14. Conway et al. *opML: Optimistic Machine Learning on Blockchain.* arXiv 2024. [2401.17555](https://arxiv.org/abs/2401.17555).
15. Sun, Li and Zhang. *zkLLM: Zero Knowledge Proofs for Large Language Models.* ACM CCS 2024. [2404.16109](https://arxiv.org/abs/2404.16109).
16. Mao. *BitExact LLM: Cross-Hardware Bit-Identical BF16 Inference with Cryptographic Execution Receipts.* arXiv 2026. [2612.14014](https://arxiv.org/abs/2612.14014). **The closest prior work.**
17. Song. *FlashProve-Next: Verifiable Inference for Production LLM APIs.* arXiv 2026. [2611.33741](https://arxiv.org/abs/2611.33741).
18. Karvonen et al. *DiFR: Inference Verification Despite Nondeterminism.* arXiv 2025. [2511.20621](https://arxiv.org/abs/2511.20621).
19. Also in this area: *EigenAI* [2602.00182](https://arxiv.org/abs/2602.00182), *Canonifier* [2612.08359](https://arxiv.org/abs/2612.08359), *Certunda* [2612.12468](https://arxiv.org/abs/2612.12468), Cankaya's bit-exact verification [2606.00279](https://arxiv.org/abs/2606.00279), Karim's exact integer inference [2611.13730](https://arxiv.org/abs/2611.13730).

**Evals and looking inside**
20. Warstadt et al. *BLiMP: The Benchmark of Linguistic Minimal Pairs for English.* [TACL 2020](https://aclanthology.org/2020.tacl-1.25/). [1912.00582](https://arxiv.org/abs/1912.00582).
21. Zou et al. *Representation Engineering: A Top-Down Approach to AI Transparency.* arXiv 2023. [2310.01405](https://arxiv.org/abs/2310.01405).
22. Turner et al. *Steering Language Models With Activation Engineering* (ActAdd). arXiv 2023. [2308.10248](https://arxiv.org/abs/2308.10248).
23. Okada, Sakai and Watanabe. *LensLapse: In-Browser Logit Lens for Interactive Exploration of Language Model Training Dynamics.* AACL-IJCNLP 2026 demo. [2611.41539](https://arxiv.org/abs/2611.41539).
24. Eldan and Li. *TinyStories.* arXiv 2023. [2305.07759](https://arxiv.org/abs/2305.07759). Ben Allal et al. *SmolLM2.* arXiv 2025. [2502.02737](https://arxiv.org/abs/2502.02737). The models.

**Blog posts, not papers**
- He and Thinking Machines Lab. [*Defeating Nondeterminism in LLM Inference*](https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/), September 2025.
- nostalgebraist. [*interpreting GPT: the logit lens*](https://www.lesswrong.com/posts/AcKRB8wDpdaN6v6ru/interpreting-gpt-the-logit-lens), LessWrong, 2020.

<details><summary>Full author lists, from the arXiv API</summary>

- **2611.41539** LensLapse: In-Browser Logit Lens for Interactive Exploration of Language Model Training Dynamics: Tatsuki Okada, Yusuke Sakai, Taro Watanabe.
- **2407.00088** T-MAC: CPU Renaissance via Table Lookup for Low-Bit LLM Deployment on Edge: Jianyu Wei, Shijie Cao, Ting Cao, Lingxiao Ma, Lei Wang, Yanyong Zhang, Mao Yang.
- **2402.17764** The Era of 1-bit LLMs: All Large Language Models are in 1.58 Bits: Shuming Ma, Hongyu Wang, Lingxiao Ma, Lei Wang, Wenhui Wang, Shaohan Huang, Li Dong, Ruiping Wang, Jilong Xue, Furu Wei.
- **2502.11880** Bitnet.cpp: Efficient Edge Inference for Ternary LLMs: Jinheng Wang, Hansong Zhou, Ting Song, Shijie Cao, Yan Xia, Ting Cao, Jianyu Wei, Shuming Ma, Hongyu Wang, Furu Wei.
- **2410.16144** 1-bit AI Infra: Part 1.1, Fast and Lossless BitNet b1.58 Inference on CPUs: Jinheng Wang, Hansong Zhou, Ting Song, Shaoguang Mao, Shuming Ma, Hongyu Wang, Yan Xia, Furu Wei.
- **2307.09702** Efficient Guided Generation for Large Language Models: Brandon T. Willard, Rémi Louf.
- **2411.15100** XGrammar: Flexible and Efficient Structured Generation Engine for Large Language Models: Yixin Dong, Charlie F. Ruan, Yaxing Cai, Ruihang Lai, Ziyi Xu, Yilong Zhao, Tianqi Chen.
- **2501.10868** JSONSchemaBench: A Rigorous Benchmark of Structured Outputs for Language Models: Saibo Geng, Hudson Cooper, Michał Moskal, Samuel Jenkins, Julian Berman, Nathan Ranchin, Robert West, Eric Horvitz, Harsha Nori.
- **2403.06988** Guiding LLMs The Right Way: Fast, Non-Invasive Constrained Generation: Luca Beurer-Kellner, Marc Fischer, Martin Vechev.
- **2605.26128** The Constraint Tax: Measuring Validity-Correctness Tradeoffs in Structured Outputs for Small Language Models: Jaideep Ray.
- **2211.17192** Fast Inference from Transformers via Speculative Decoding: Yaniv Leviathan, Matan Kalman, Yossi Matias.
- **2404.16710** LayerSkip: Enabling Early Exit Inference and Self-Speculative Decoding: Mostafa Elhoushi, Akshat Shrivastava, Diana Liskovich, Basil Hosmer, Bram Wasti, Liangzhen Lai, Anas Mahmoud, Bilge Acun, Saurabh Agarwal, Ahmed Roman, Ahmed A Aly, Beidi Chen, Carole-Jean Wu.
- **2408.03314** Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model Parameters: Charlie Snell, Jaehoon Lee, Kelvin Xu, Aviral Kumar.
- **2309.17453** Efficient Streaming Language Models with Attention Sinks: Guangxuan Xiao, Yuandong Tian, Beidi Chen, Song Han, Mike Lewis.
- **2502.19405** Verde: Verification via Refereed Delegation for Machine Learning Programs: Arasu Arun, Adam St. Arnaud, Alexey Titov, Brian Wilcox, Viktor Kolobaric, Marc Brinkmann, Oguzhan Ersoy, Ben Fielding, Joseph Bonneau.
- **2401.17555** opML: Optimistic Machine Learning on Blockchain: KD Conway, Cathie So, Xiaohang Yu, Kartin Wong.
- **2404.16109** zkLLM: Zero Knowledge Proofs for Large Language Models: Haochen Sun, Jason Li, Hongyang Zhang.
- **2612.14014** BitExact LLM: Cross-Hardware Bit-Identical BF16 Inference with Cryptographic Execution Receipts: Yu Mao.
- **2611.33741** FlashProve-Next: Verifiable Inference for Production LLM APIs: Liang Song.
- **2511.20621** DiFR: Inference Verification Despite Nondeterminism: Adam Karvonen, Daniel Reuter, Roy Rinberg, Luke Marks, Adrià Garriga-Alonso, Keri Warr.
- **2602.00182** EigenAI: Deterministic Inference, Verifiable Results: David Ribeiro Alves, Vishnu Patankar, Matheus Pereira, Jamie Stephens, Nima Vaziri, Sreeram Kannan.
- **2612.08359** Canonifier: Byzantine Fault-Tolerant, Deterministic LLM Inference Across Heterogeneous GPUs: Alberto Sonnino, Lefteris Kokoris Kogias.
- **2612.12468** Certunda: Certified Rounding for Bit-Identical LLM Inference Across Independent Implementations: Yunqi Zhang, Vassil Dimitrov, Shaileshh Bojja Venkatakrishnan, Shayan Hamidi Dehshali.
- **2606.00279** Bit-Exact AI Inference Verification Without Performance Tradeoffs: Naci Cankaya.
- **2611.13730** Deterministic, Reproducible Inference in Exact Integer Arithmetic, and Verifiable Distributed Inference as Its Consequence: Sayed Amir Karim.
- **1912.00582** BLiMP: The Benchmark of Linguistic Minimal Pairs for English: Alex Warstadt, Alicia Parrish, Haokun Liu, Anhad Mohananey, Wei Peng, Sheng-Fu Wang, Samuel R. Bowman.
- **2310.01405** Representation Engineering: A Top-Down Approach to AI Transparency: Andy Zou, Long Phan, Sarah Chen, James Campbell, Phillip Guo, Richard Ren, Alexander Pan, Xuwang Yin, Mantas Mazeika, Ann-Kathrin Dombrowski, Shashwat Goel, Nathaniel Li, Michael J. Byun, Zifan Wang, Alex Mallen, Steven Basart, Sanmi Koyejo, Dawn Song, Matt Fredrikson, J. Zico Kolter, Dan Hendrycks.
- **2308.10248** Steering Language Models With Activation Engineering: Alexander Matt Turner, Lisa Thiergart, Gavin Leech, David Udell, Juan J. Vazquez, Ulisse Mini, Monte MacDiarmid.
- **2305.07759** TinyStories: How Small Can Language Models Be and Still Speak Coherent English?: Ronen Eldan, Yuanzhi Li.
- **2502.02737** SmolLM2: When Smol Goes Big -- Data-Centric Training of a Small Language Model: Loubna Ben Allal, Anton Lozhkov, Elie Bakouch, Gabriel Martín Blázquez, Guilherme Penedo, Lewis Tunstall, Andrés Marafioti, Hynek Kydlíček, Agustín Piqueres Lajarín, Vaibhav Srivastav, Joshua Lochner, Caleb Fahlgren, Xuan-Son Nguyen, Clémentine Fourrier, Ben Burtenshaw, Hugo Larcher, Haojun Zhao, Cyril Zakka, Mathieu Morlon, Colin Raffel, Leandro von Werra, Thomas Wolf.

</details>

## 12. Limits

- A short fork link cannot locate a lie, only detect one. See section 7, idea 5.
- One x86-64 laptop. No real ARM64 chip, Safari, phone, AMD processor or Linux host.
- Speeds are from Node on a laptop that also ran other programs.
- The page is a design. The engine, receipts, links and evals are working probes, not a product.
- BLiMP used 30 pairs per paradigm. Function arguments used 100 items, so its intervals are wide.
- The elberacasa test rebuilt its source with Blood 0.0.23 and one added export for reading scores. Its published `.wasm`, built with 0.0.22, was used only for the speed row.
- Round 1's PyTorch result (one prompt, four different hashes across thread and batch settings) is carried, not re-run. **[C]**

---

## Appendix A. Reproduce it

Needs Blood 0.0.23, LLVM on `PATH`, Node 24, and Python with numpy, torch, transformers, tokenizers, jsonschema, wordfreq and unicorn. Put the Appendix B files in one folder.

```bash
# data: BFCL questions and answers, the tokenizer, BLiMP at commit 3e56b06f
B=https://huggingface.co/datasets/gorilla-llm/Berkeley-Function-Calling-Leaderboard/resolve/main
mkdir -p models data; curl -L $B/BFCL_v3_simple.json -o data/simple.json
curl -L $B/possible_answer/BFCL_v3_simple.json -o data/simple_ans.json
curl -L https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct/resolve/main/tokenizer.json -o tok.json
git clone https://github.com/alexwarstadt/blimp blimp_repo

# models/ : names used below, with their SHA-256
cat > models.sha256 <<'X'
270cba1bd5109f42d03350f60406024560464db173c0e387d91f0426d3bd256d  models/stories260K.gguf
66967fbece6dbe97886593fdbb73589584927e29119ec31f08090732d1861739  models/stories15M-q4_0.gguf
bcc3af2849ad6095af57e9b5cd43775256efdc66e306acb529172f92d0c04b03  models/smol135-q4.gguf
5a1395716f7913741cc51d98581b9b1228d80987a9f7d3664106742eb06bba83  models/smol135-q8.gguf
X
# from huggingface.co/ggml-org/models/resolve/main/tinyllamas/ and
# huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/

mkdir -p eng/out && (cd eng && blood pkg lock && blood pkg fetch)
bash build.sh && bash controls.sh && bash gate.sh                         # 3.3
node mkids.mjs                                                            # prompts
python nat2.py eng/out/native.dll models/smol135-q4.gguf ids.json 64      # 4, native
node   det2.mjs eng/out/simd.wasm models/smol135-q4.gguf ids.json 64      # 4, WASM: same lines
node   br.mjs firefox smol135-q4.gguf,ids.json,64                         # 4, real browser
node   link.mjs 15M && cp link.json link15.json && node tab.mjs firefox 40  # 4, catch and fork in a tab
python arm2.py models/stories260K.gguf ids_260K.json 100 600              # 4, emulated ARM64
node   soak.mjs eng/out/simd.wasm models/stories260K.gguf 80 120          # 4, long run
python robust.py; node robust.mjs eng/out/simd.wasm                       # 3.2
node   hashes.mjs                                                         # 5.2, file hash
python comb.py models/smol135-q4.gguf ids.json 64                         # 4, the browsers' hash, natively
python hdr.py models/*.gguf                                               # 3.1, weight formats
node   pre.mjs models/smol135-q4.gguf ids.json                            # 3.5
node   tamper2.mjs models/stories15M-q4_0.gguf ids_15M-q4_0.json 40 100   # 5.2
node   tamper3.mjs models/stories15M-q4_0.gguf ids_15M-q4_0.json 40 100   # 5.2, mid-answer
node   link.mjs 15M && python link.py eng/out/native.dll                  # fork link
python blimp.py eng/out/native.dll 0 1 models/smol135-q4.gguf && python blimp_sum.py   # 6.1
python gram_items.py && node gram2.mjs 0 1 && python gram2_sum.py         # 6.2
node   steer.mjs ocean                                                    # 6.3
```

Expected step hash and all-scores hash per prompt (260K at 100 new tokens, 15M at 60, the 135M models at 64):

```
stories260K
  e567f7bdb0215345:618827015c1f7ddc275e99acad36bdcc
  d9369b3db03b5de3:d4e5af1a3a6f054b00f2c55c7968f732
  3f67ad2e19dc7d4e:99009c63065aa3f2becc9f137e1dcfbc
stories15M-q4_0
  6465fcb51b33d4e9:01fb28638fd6325c69c6f0363809a6ef
  757ebea56a6da41f:609214e216e87d61d302762f39638b54
  27aff092625c613d:841b8b3739c932bd536da987b79db50a
smol135-q4
  3411920d291fe564:e63a7e3e99238ad2bdd748d8bef3cd88
  38c017ae780e960b:1c717a30b3deb74423fb97a0a3329644
  389a2461fa70ef63:4606d4502f292fdf0b53ced03e2e780c
smol135-q8
  3ee884639e19b8fc:53db65fdaf9ccb68dff95ae0b15c8149
  2bb9c1388062c9e7:f83175dfebf048d758f5d189fb58030f
  59e4dd6bcfbfcd16:fbb593fbf22ec220950207a46ae18775
```

`blood_grammar.wasm` is Blood's own `grammar` package, built with `blood build grammar --target wasm32-unknown-unknown --emit cdylib --release --lto thin --opt 3`. The TL1 benchmark uses the Round 1 engine source (Appendix B of `blood-llm-opus-ideas-papers.md`) plus the `usdot` kernel below.

## Appendix B. Source

These are the exact files that produced the numbers above. As a check, I extracted them from this document into an empty folder and rebuilt: all three `.wasm` files came out byte-identical (`56ddd7116c66b48d`, `45bb83e07942702c`, `c198cd66a9760871`), the gate passed, and the 260K and 15M hashes, bad-input codes and fork link matched. The small edits made after that check touch only host scripts, not the engine.

`fid2.py` and `elcmp.*` also need elberacasa/llama.blood cloned at `comp/elber`. To repeat the parity test there: check out commit `fbf0b8366571`, add the probe below, set the toolchain version in `workspace.blood` to 0.0.23, run `blood pkg update`, then:

```bash
blood build llama.wasm --target wasm32-unknown-unknown --emit cdylib --release --opt 3 --lto thin -o e.wasm
blood build llama.wasm --emit cdylib --release --opt 3 --lto thin -o e.dll
```

### Engine

<details><summary><code>eng/package.blood</code>, 7 lines</summary>

````rust
Package {
    name: "bl"
    entry: "bl.main"
    caps: [.Env, .Fs, .Stdio, .Clock]
    deps: [ Dep { name: "gguf", source: .Blood } ]
    ffi: Ffi { symbols: ["bl_*"] }
}
````

</details>

<details><summary><code>eng/src/core.blood</code>, 775 lines</summary>

````rust
/// BLOOD-LLM verified core: GGUF in, logits + hash chain out. No unsafe, no imports, no host maths.
namespace bl

pub const E_HANDLE: i32 = -1
pub const E_GGUF: i32 = -2
pub const E_TENSOR: i32 = -3
pub const E_FULL: i32 = -4
/// A NaN or infinity reached a checked point. Same code on every target; nothing is hashed.
pub const E_NONFINITE: i32 = -5
pub const E_ARG: i32 = -6

priv const F32: u32 = 0
priv const Q4_0: u32 = 2
priv const Q4_1: u32 = 3
priv const Q8_0: u32 = 8
priv const BMAX: u64 = 8
priv const NONE: u32 = 0xffff_ffff
priv const TOPK: u64 = 8
/// "BLLM/W/1": separates these hashes from any other use of SHA-256.
priv const DOMAIN: [u8; 8] = [66u8, 76u8, 76u8, 77u8, 47u8, 87u8, 47u8, 49u8]

/// Every shape the forward pass needs, read from GGUF metadata. Nothing about a model is hard-coded.
@derive(Copy)
pub struct Config {
    pub d: u64
    pub h: u64
    pub layers: u64
    pub heads: u64
    pub kv_heads: u64
    pub hd: u64
    pub vocab: u64
    pub ctx: u64
    pub eps: f32
    pub theta: f32
}

@derive(Copy)
struct Tensor {
    pub ty: u32
    pub rows: u64
    pub cols: u64
    pub at: u64 // byte offset of the data in the GGUF
    pub s: u64 // first entry in the decoded scale table
    pub m: u64 // first entry in the decoded offset table (Q4_1 only)
}

pub struct Engine {
    pub c: Config
    pub g: Vec<u8> // the unmodified GGUF; weights are read in place
    pub t: Vec<Tensor> // emb, out, out_norm, then 9 per layer
    pub sw: Vec<f32>
    pub so: Vec<f32>
    pub cap: u64
    pub used: u64
    pub last: u64
    pub cs: Vec<f32>
    pub kk: Vec<f32>
    pub vv: Vec<f32>
    pub parent: Vec<u32>
    pub depth: Vec<u32>
    pub token: Vec<u32>
    pub path: Vec<u32>
    pub f: Vec<f32>
    pub nx: Vec<f32>
    pub a: Vec<f32>
    pub b: Vec<f32>
    pub sm: Vec<f32>
    pub xq: Vec<i8>
    pub xs: Vec<f32>
    pub xt: Vec<i32>
    pub logits: Vec<f32>
    pub leaf: Vec<u8>
    pub chain: Vec<u8> // cap * (layers + 2) * 32
    pub root: [u8; 32]
    pub hashing: bool
    pub sum_all: bool
    pub all: std.crypto.Sha256 // hash of every logit vector, for the cross-engine test
    pub tap: Vec<f32> // residual stream after each layer, last token
    pub steer: Vec<f32>
    pub steer_layer: u64
    pub tid: Vec<u32> // top-8 per node
    pub tp: Vec<f32>
}

// ---------- decoding ----------

/// IEEE half to single by integer arithmetic only.
@overflow(wrap)
@inline(always)
pub fn half(h: u32) -> f32 {
    let s = (h & 0x8000u32) << 16u32
    let e = (h >> 10u32) & 31u32
    let m = h & 1023u32
    if e == 31u32 { return std.f32.from_bits(s | 0x7f80_0000u32 | (m << 13u32)) }
    if e != 0u32 { return std.f32.from_bits(s | ((e + 112u32) << 23u32) | (m << 13u32)) }
    // m * 2^-24 is exact; the sign goes on as a bit so -0.0 survives.
    std.f32.from_bits(s | std.f32.to_bits(m.to_f32() * 5.9604644775390625e-8))
}

@inline(always)
priv fn u16_at(g: [u8], at: u64) -> u32 { g[at].to_u32() | (g[at + 1u64].to_u32() << 8u32) }

/// True if any value is NaN or infinite. Works on bits, so no float comparison can hide a NaN.
@overflow(wrap)
@inline(never)
pub fn nonfinite(x: [f32], at: u64, n: u64) -> bool {
    let v = x[at..at + n]
    let m = 0u32
    for i in 0u64..n {
        let b = std.f32.to_bits(v[i]) & 0x7fff_ffffu32
        if b > m { m = b }
    }
    m >= 0x7f80_0000u32
}

// ---------- kernels: every float sum has one fixed order ----------

@inline(always)
@overflow(wrap)
priv fn fold(a: simd<i32, 8>, b: simd<i32, 8>) -> simd<i32, 4> {
    let r = std.simd.i32x8.to_array(a + b)
    std.simd.i32x4.from_array([r[0], r[1], r[2], r[3]]) + std.simd.i32x4.from_array([r[4], r[5], r[6], r[7]])
}

@inline(never)
@overflow(wrap)
priv fn gemv_q8(w: [u8], sw: [f32], xq: [i8], xs: [f32], mut y: [f32], yo: u64, ys: u64, rows: u64, cols: u64, n: u64) {
    let nb = cols / 32u64
    let wv = w[0u64..rows * nb * 34u64]
    let sv = sw[0u64..rows * nb]
    let qv = xq[0u64..n * cols]
    let xv = xs[0u64..n * nb]
    for r in 0u64..rows {
        for j in 0u64..n {
            let acc = std.simd.f32x4.splat(0.0)
            for b in 0u64..nb {
                let at = (r * nb + b) * 34u64 + 2u64
                let xa = j * cols + b * 32u64
                let p = std.simd.i16x16.madd(std.simd.i16x16.widen_i8(std.simd.i8x16.load(wv, at)), std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(qv, xa)))
                let q = std.simd.i16x16.madd(std.simd.i16x16.widen_i8(std.simd.i8x16.load(wv, at + 16u64)), std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(qv, xa + 16u64)))
                acc = acc + std.simd.i32x4.to_f32(fold(p, q)) * std.simd.f32x4.splat(sv[r * nb + b] * xv[j * nb + b])
            }
            y[yo + j * ys + r] = std.simd.f32x4.reduce_add(acc)
        }
    }
}

@inline(never)
@overflow(wrap)
priv fn gemv_q4_0(w: [u8], sw: [f32], xq: [i8], xs: [f32], mut y: [f32], yo: u64, ys: u64, rows: u64, cols: u64, n: u64) {
    let nb = cols / 32u64
    let wv = w[0u64..rows * nb * 18u64]
    let sv = sw[0u64..rows * nb]
    let qv = xq[0u64..n * cols]
    let xv = xs[0u64..n * nb]
    let lo = std.simd.u8x16.splat(15u8)
    let four = std.simd.u8x16.splat(4u8)
    let eight = std.simd.i16x16.splat(8i16)
    for r in 0u64..rows {
        for j in 0u64..n {
            let acc = std.simd.f32x4.splat(0.0)
            for b in 0u64..nb {
                let raw = std.simd.u8x16.load(wv, (r * nb + b) * 18u64 + 2u64)
                let xa = j * cols + b * 32u64
                let p = std.simd.i16x16.madd(std.simd.i16x16.widen_u8(raw & lo) - eight, std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(qv, xa)))
                let q = std.simd.i16x16.madd(std.simd.i16x16.widen_u8(raw >> four) - eight, std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(qv, xa + 16u64)))
                acc = acc + std.simd.i32x4.to_f32(fold(p, q)) * std.simd.f32x4.splat(sv[r * nb + b] * xv[j * nb + b])
            }
            y[yo + j * ys + r] = std.simd.f32x4.reduce_add(acc)
        }
    }
}

/// Q4_1 weights are q * scale + offset, so each block also adds offset * sum(x). `xt` holds those sums.
@inline(never)
@overflow(wrap)
priv fn gemv_q4_1(w: [u8], sw: [f32], so: [f32], xq: [i8], xs: [f32], xt: [i32], mut y: [f32], yo: u64, ys: u64, rows: u64, cols: u64, n: u64) {
    let nb = cols / 32u64
    let wv = w[0u64..rows * nb * 20u64]
    let sv = sw[0u64..rows * nb]
    let ov = so[0u64..rows * nb]
    let qv = xq[0u64..n * cols]
    let xv = xs[0u64..n * nb]
    let tv = xt[0u64..n * nb]
    let lo = std.simd.u8x16.splat(15u8)
    let four = std.simd.u8x16.splat(4u8)
    for r in 0u64..rows {
        for j in 0u64..n {
            let acc = std.simd.f32x4.splat(0.0)
            let off: f32 = 0.0
            for b in 0u64..nb {
                let raw = std.simd.u8x16.load(wv, (r * nb + b) * 20u64 + 4u64)
                let xa = j * cols + b * 32u64
                let p = std.simd.i16x16.madd(std.simd.i16x16.widen_u8(raw & lo), std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(qv, xa)))
                let q = std.simd.i16x16.madd(std.simd.i16x16.widen_u8(raw >> four), std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(qv, xa + 16u64)))
                let sx = xv[j * nb + b]
                acc = acc + std.simd.i32x4.to_f32(fold(p, q)) * std.simd.f32x4.splat(sv[r * nb + b] * sx)
                off = off + ov[r * nb + b] * sx * tv[j * nb + b].to_f32()
            }
            y[yo + j * ys + r] = std.simd.f32x4.reduce_add(acc) + off
        }
    }
}

@inline(never)
@overflow(wrap)
priv fn gemv_f32(w: [u8], x: [f32], mut y: [f32], yo: u64, ys: u64, rows: u64, cols: u64, n: u64) {
    let wv = w[0u64..rows * cols * 4u64]
    let xv = x[0u64..n * cols]
    for r in 0u64..rows {
        for j in 0u64..n {
            let acc = std.simd.f32x4.splat(0.0)
            for i in 0u64..cols / 4u64 {
                acc = acc + std.simd.f32x4.load(wv, (r * cols + i * 4u64) * 4u64) * std.simd.f32x4.load_slice(xv, j * cols + i * 4u64)
            }
            y[yo + j * ys + r] = std.simd.f32x4.reduce_add(acc)
        }
    }
}

/// 8-bit blocks of 32 with one scale each. Callers reject NaN/Inf first (see `nonfinite`).
@inline(never)
@overflow(wrap)
priv fn quant(x: [f32], mut q: [i8], mut sx: [f32], mut st: [i32], n: u64) {
    let xv = x[0u64..n]
    for b in 0u64..n / 32u64 {
        let m = std.simd.f32x4.splat(0.0)
        for i in 0u64..8u64 {
            m = std.simd.f32x4.max(m, std.simd.f32x4.abs(std.simd.f32x4.load_slice(xv, b * 32u64 + i * 4u64)))
        }
        let s = std.simd.f32x4.reduce_max(m) / 127.0
        // Below the smallest normal number 1/s can overflow to infinity, so treat the block as zero.
        let inv: f32 = if s >= 1.17549435e-38 { 1.0 / s } else { 0.0 }
        sx[b] = s
        let t = 0i32
        for i in 0u64..32u64 {
            let v = xv[b * 32u64 + i] * inv
            let w = if v < 0.0 { v - 0.5 } else { v + 0.5 }
            let c = if w > 127.0 { 127.0 } else if w < -127.0 { -127.0 } else { w }
            let k = c.to_i8()
            q[b * 32u64 + i] = k
            t = t + k.to_i32()
        }
        st[b] = t
    }
}

@inline(always)
@overflow(wrap)
priv fn fdot(a: [f32], ao: u64, b: [f32], bo: u64, n: u64) -> f32 {
    let acc = std.simd.f32x4.splat(0.0)
    for i in 0u64..n / 4u64 {
        acc = acc + std.simd.f32x4.load_slice(a, ao + i * 4u64) * std.simd.f32x4.load_slice(b, bo + i * 4u64)
    }
    std.simd.f32x4.reduce_add(acc)
}

@inline(never)
@overflow(wrap)
priv fn rmsnorm(x: [f32], xo: u64, w: [u8], mut out: [f32], oo: u64, n: u64, eps: f32) {
    let ss = fdot(x, xo, x, xo, n)
    let k = std.simd.f32x4.splat(1.0 / (ss / n.to_f32() + eps).sqrt())
    for i in 0u64..n / 4u64 {
        std.simd.f32x4.store_slice(std.simd.f32x4.load_slice(x, xo + i * 4u64) * k * std.simd.f32x4.load(w, i * 16u64), mut out, oo + i * 4u64)
    }
}

@inline(always)
@overflow(wrap)
priv fn rope(mut v: [f32], off: u64, cs: [f32], pos: u64, hd: u64) {
    for i in 0u64..hd / 2u64 {
        let c = cs[pos * hd + i * 2u64]
        let s = cs[pos * hd + i * 2u64 + 1u64]
        let a = v[off + i * 2u64]
        let b = v[off + i * 2u64 + 1u64]
        v[off + i * 2u64] = a * c - b * s
        v[off + i * 2u64 + 1u64] = a * s + b * c
    }
}

@inline(never)
@overflow(wrap)
priv fn attend(c: Config, qq: [f32], qo: u64, kk: [f32], vv: [f32], path: [u32], np: u64, base: u64, mut att: [f32], ao: u64, mut p: [f32]) {
    let hd = c.hd
    let kvd = c.kv_heads * hd
    let rep = c.heads / c.kv_heads
    let scale = 1.0 / hd.to_f32().sqrt()
    for h in 0u64..c.heads {
        let kh = h / rep * hd
        let mx: f32 = -1.0e30
        for i in 0u64..np {
            let s = fdot(qq, qo + h * hd, kk, (base + path[i].to_u64()) * kvd + kh, hd) * scale
            p[i] = s
            if s > mx { mx = s }
        }
        let sum: f32 = 0.0
        for i in 0u64..np {
            let e = std.f32.exp(p[i] - mx)
            p[i] = e
            sum += e
        }
        for i in 0u64..hd { att[ao + h * hd + i] = 0.0 }
        for i in 0u64..np {
            let w = std.simd.f32x4.splat(p[i] / sum)
            let o = (base + path[i].to_u64()) * kvd + kh
            for j in 0u64..hd / 4u64 {
                let at = ao + h * hd + j * 4u64
                std.simd.f32x4.store_slice(std.simd.f32x4.load_slice(att, at) + w * std.simd.f32x4.load_slice(vv, o + j * 4u64), mut att, at)
            }
        }
    }
}

// ---------- loading ----------

priv fn meta_u(g: [u8], key: str, dflt: u64) -> u64 {
    if gguf.find_kv(g, key) is .Some(e) {
        if e.as_u32(g) is .Some(v) { return v.to_u64() }
    }
    dflt
}

priv fn meta_f(g: [u8], key: str, dflt: f32) -> f32 {
    if gguf.find_kv(g, key) is .Some(e) {
        if e.as_f32(g) is .Some(v) { return v }
    }
    dflt
}

priv fn row_bytes(ty: u32, cols: u64) -> u64 {
    if ty == F32 { return cols * 4u64 }
    if cols % 32u64 != 0u64 { return 0u64 }
    if ty == Q4_0 { return cols / 32u64 * 18u64 }
    if ty == Q4_1 { return cols / 32u64 * 20u64 }
    if ty == Q8_0 { return cols / 32u64 * 34u64 }
    0u64
}

/// Finds one tensor, checks type, shape and bounds, and decodes its half-float scales.
priv fn add_tensor(mut e: Engine, info: gguf.Info, name: str, rows: u64, cols: u64) -> bool {
    let .Some(ti) = gguf.find_tensor(e.g, info, name) else { return false }
    let .Some(sp) = gguf.tensor_data_span(info, ti) else { return false }
    let rb = row_bytes(ti.elem_type, cols)
    let have = if ti.n_dims > 1u32 { ti.dims[1] } else { 1u64 }
    if rb == 0u64 || ti.dims[0] != cols || have != rows || sp.len < rb * rows || sp.offset + rb * rows > e.g.len() { return false }
    if cols % 4u64 != 0u64 { return false }
    let t = Tensor { ty: ti.elem_type, rows, cols, at: sp.offset, s: e.sw.len(), m: e.so.len() }
    if t.ty != F32 {
        let bb = rb / (cols / 32u64)
        for b in 0u64..rows * cols / 32u64 {
            e.sw.push(half(u16_at(e.g, t.at + b * bb)))
            if t.ty == Q4_1 { e.so.push(half(u16_at(e.g, t.at + b * bb + 2u64))) }
        }
        if nonfinite(e.sw, t.s, rows * cols / 32u64) { return false }
        if t.ty == Q4_1 && nonfinite(e.so, t.m, rows * cols / 32u64) { return false }
    }
    e.t.push(t)
    true
}

pub fn open(move g: Vec<u8>, slots: u64) -> Result<Engine, i32> {
    let info = gguf.inspect(g, g.len())
    if !info.is_ok() { return .Err(E_GGUF) }
    let d = meta_u(g, "llama.embedding_length", 0u64)
    let heads = meta_u(g, "llama.attention.head_count", 0u64)
    let kvh = meta_u(g, "llama.attention.head_count_kv", heads)
    let layers = meta_u(g, "llama.block_count", 0u64)
    let h = meta_u(g, "llama.feed_forward_length", 0u64)
    if d == 0u64 || heads == 0u64 || kvh == 0u64 || layers == 0u64 || h == 0u64 || layers > 512u64 || d > 65536u64 || h > 262144u64 { return .Err(E_GGUF) }
    if d % heads != 0u64 || heads % kvh != 0u64 || d / heads % 4u64 != 0u64 { return .Err(E_GGUF) }
    let .Some(te) = gguf.find_tensor(g, info, "token_embd.weight") else { return .Err(E_TENSOR) }
    let c = Config {
        d, h, layers, heads, kv_heads: kvh, hd: d / heads, vocab: te.dims[1],
        ctx: meta_u(g, "llama.context_length", 2048u64),
        eps: meta_f(g, "llama.attention.layer_norm_rms_epsilon", 0.00001),
        theta: meta_f(g, "llama.rope.freq_base", 10000.0),
    }
    let cap = std.num.max(slots, BMAX)
    let kvd = kvh * c.hd
    let w = std.num.max(d, h)
    let e = Engine {
        c, g, t: Vec.with_capacity<Tensor>(3u64 + layers * 9u64), sw: Vec.new<f32>(), so: Vec.new<f32>(),
        cap, used: 0u64, last: 0u64,
        cs: Vec.filled<f32>(cap * c.hd, 0.0),
        kk: Vec.filled<f32>(cap * layers * kvd, 0.0), vv: Vec.filled<f32>(cap * layers * kvd, 0.0),
        parent: Vec.filled<u32>(cap, NONE), depth: Vec.filled<u32>(cap, 0u32), token: Vec.filled<u32>(cap, 0u32), path: Vec.filled<u32>(cap, 0u32),
        f: Vec.filled<f32>(BMAX * d, 0.0), nx: Vec.filled<f32>(BMAX * w, 0.0), a: Vec.filled<f32>(BMAX * w, 0.0), b: Vec.filled<f32>(BMAX * w, 0.0),
        sm: Vec.filled<f32>(cap, 0.0),
        xq: Vec.filled<i8>(BMAX * w, 0i8), xs: Vec.filled<f32>(BMAX * w / 32u64 + 1u64, 0.0), xt: Vec.filled<i32>(BMAX * w / 32u64 + 1u64, 0i32),
        logits: Vec.filled<f32>(c.vocab, 0.0),
        leaf: Vec.filled<u8>(BMAX * (layers + 1u64) * 32u64, 0u8), chain: Vec.filled<u8>(cap * (layers + 2u64) * 32u64, 0u8),
        root: [0u8; 32], hashing: true, sum_all: false, all: std.crypto.Sha256.new(),
        tap: Vec.filled<f32>(layers * d, 0.0), steer: Vec.filled<f32>(d, 0.0), steer_layer: layers,
        tid: Vec.filled<u32>(cap * TOPK, NONE), tp: Vec.filled<f32>(cap * TOPK, 0.0),
    }
    if !add_tensor(mut e, info, "token_embd.weight", c.vocab, d) { return .Err(E_TENSOR) }
    if gguf.find_tensor(e.g, info, "output.weight") is .Some(_) {
        if !add_tensor(mut e, info, "output.weight", c.vocab, d) { return .Err(E_TENSOR) }
    } else {
        let tied = e.t[0]
        e.t.push(tied)
    }
    if !add_tensor(mut e, info, "output_norm.weight", 1u64, d) { return .Err(E_TENSOR) }
    for l in 0u64..layers {
        if !add_tensor(mut e, info, "blk.${l}.attn_norm.weight", 1u64, d) { return .Err(E_TENSOR) }
        if !add_tensor(mut e, info, "blk.${l}.ffn_norm.weight", 1u64, d) { return .Err(E_TENSOR) }
        if !add_tensor(mut e, info, "blk.${l}.attn_q.weight", d, d) { return .Err(E_TENSOR) }
        if !add_tensor(mut e, info, "blk.${l}.attn_k.weight", kvd, d) { return .Err(E_TENSOR) }
        if !add_tensor(mut e, info, "blk.${l}.attn_v.weight", kvd, d) { return .Err(E_TENSOR) }
        if !add_tensor(mut e, info, "blk.${l}.attn_output.weight", d, d) { return .Err(E_TENSOR) }
        if !add_tensor(mut e, info, "blk.${l}.ffn_gate.weight", h, d) { return .Err(E_TENSOR) }
        if !add_tensor(mut e, info, "blk.${l}.ffn_up.weight", h, d) { return .Err(E_TENSOR) }
        if !add_tensor(mut e, info, "blk.${l}.ffn_down.weight", d, h) { return .Err(E_TENSOR) }
    }
    if e.t[2].ty != F32 { return .Err(E_TENSOR) }
    let ln = std.f64.ln(c.theta.to_f64())
    for p in 0u64..cap {
        for i in 0u64..c.hd / 2u64 {
            let x = p.to_f64() * std.f64.exp(0.0 - ln * i.to_f64() / (c.hd / 2u64).to_f64())
            e.cs[p * c.hd + i * 2u64] = std.f64.cos(x).to_f32()
            e.cs[p * c.hd + i * 2u64 + 1u64] = std.f64.sin(x).to_f32()
        }
    }
    .Ok(move e)
}

// ---------- hashing ----------

@overflow(wrap)
priv fn put32(mut b: [u8], at: u64, v: u32) {
    b[at] = (v & 255u32).to_u8()
    b[at + 1u64] = ((v >> 8u32) & 255u32).to_u8()
    b[at + 2u64] = ((v >> 16u32) & 255u32).to_u8()
    b[at + 3u64] = (v >> 24u32).to_u8()
}

/// Feeds f32 values as little-endian bytes.
@overflow(wrap)
@inline(never)
priv fn feed(mut h: std.crypto.Sha256, x: [f32], at: u64, n: u64) {
    let b: [u8; 256] = [0u8; 256]
    let i: u64 = 0
    while i < n {
        let k = std.num.min(64u64, n - i)
        for j in 0u64..k { put32(mut b, j * 4u64, std.f32.to_bits(x[at + i + j])) }
        h.update(b[0u64..k * 4u64])
        i += k
    }
}

priv fn put_digest(mut h: std.crypto.Sha256, mut out: [u8], at: u64) {
    let d = h.finish()
    for i in 0u64..32u64 { out[at + i] = d[i] }
}

/// Binds everything the run depends on into the first link of the chain.
pub fn set_root(mut e: Engine, commitment: [u8]) {
    let h = std.crypto.Sha256.new()
    h.update(DOMAIN)
    h.update(commitment)
    e.root = h.finish()
}

/// SHA-256 over the canonical config words.
pub fn config_hash(c: Config) -> [u8; 32] {
    let b: [u8; 40] = [0u8; 40]
    let v = [c.d.to_u32(), c.h.to_u32(), c.layers.to_u32(), c.heads.to_u32(), c.kv_heads.to_u32(), c.hd.to_u32(), c.vocab.to_u32(), c.ctx.to_u32(), std.f32.to_bits(c.eps), std.f32.to_bits(c.theta)]
    for i in 0u64..10u64 { put32(mut b, i * 4u64, v[i]) }
    std.crypto.sha256(b)
}

pub fn tokenizer_hash(g: [u8]) -> [u8; 32] {
    let h = std.crypto.Sha256.new()
    let info = gguf.inspect(g, g.len())
    let it = gguf.KvIter.new(info)
    while it.next(g) is .Some(kv) {
        let .Some(key) = kv.key.slice(g) else { break }
        if !key.starts_with(std.bytes.of_str("tokenizer.")) { continue }
        let .Some(end) = gguf.skip_value(g, kv.value_offset, kv.value_type) else { break }
        h.update(key)
        h.update(g[kv.value_offset..end])
    }
    h.finish()
}

/// Canonical commitment bytes: 4 hashes, seed, temperature bits, prompt length, prompt ids. All little-endian.
pub fn commitment(wasm: [u8], gguf_sha: [u8], tok: [u8], cfg: [u8], seed: u64, temp: f32, ids: [u32]) -> Vec<u8> {
    let b = Vec.with_capacity<u8>(144u64 + ids.len() * 4u64)
    b.push_bytes(wasm)
    b.push_bytes(gguf_sha)
    b.push_bytes(tok)
    b.push_bytes(cfg)
    let w: [u8; 4] = [0u8; 4]
    let head = [(seed & 0xffff_ffffu64).to_u32(), (seed >> 32u64).to_u32(), std.f32.to_bits(temp), ids.len().to_u32()]
    for i in 0u64..4u64 {
        put32(mut w, 0u64, head[i])
        b.push_bytes(w)
    }
    for i in 0u64..ids.len() {
        put32(mut w, 0u64, ids[i])
        b.push_bytes(w)
    }
    b
}

// ---------- forward ----------

@inline(never)
@overflow(wrap)
priv fn mat(g: [u8], sw: [f32], so: [f32], t: Tensor, x: [f32], xq: [i8], xs: [f32], xt: [i32], mut y: [f32], yo: u64, ys: u64, n: u64) {
    let w = g[t.at..t.at + row_bytes(t.ty, t.cols) * t.rows]
    if t.ty == F32 {
        gemv_f32(w, x, mut y, yo, ys, t.rows, t.cols, n)
        return
    }
    let nb = t.rows * t.cols / 32u64
    let s = sw[t.s..t.s + nb]
    if t.ty == Q8_0 { gemv_q8(w, s, xq, xs, mut y, yo, ys, t.rows, t.cols, n) }
    if t.ty == Q4_0 { gemv_q4_0(w, s, xq, xs, mut y, yo, ys, t.rows, t.cols, n) }
    if t.ty == Q4_1 { gemv_q4_1(w, s, so[t.m..t.m + nb], xq, xs, xt, mut y, yo, ys, t.rows, t.cols, n) }
}

@overflow(wrap)
priv fn embed(e: Engine, tok: u64, mut f: [f32], fo: u64) {
    let t = e.t[0]
    let g: [u8] = e.g
    if t.ty == F32 {
        for i in 0u64..t.cols {
            let a = t.at + (tok * t.cols + i) * 4u64
            f[fo + i] = std.f32.from_bits(g[a].to_u32() | (g[a + 1u64].to_u32() << 8u32) | (g[a + 2u64].to_u32() << 16u32) | (g[a + 3u64].to_u32() << 24u32))
        }
        return
    }
    let nb = t.cols / 32u64
    let bb = row_bytes(t.ty, 32u64)
    for b in 0u64..nb {
        let at = t.at + (tok * nb + b) * bb
        let s = e.sw[t.s + tok * nb + b]
        for i in 0u64..32u64 {
            if t.ty == Q8_0 {
                let v = g[at + 2u64 + i].to_i32()
                f[fo + b * 32u64 + i] = (if v > 127i32 { v - 256i32 } else { v }).to_f32() * s
            } else {
                let by = g[at + bb - 16u64 + i % 16u64].to_i32()
                let q = if i < 16u64 { by & 15i32 } else { by >> 4i32 }
                f[fo + b * 32u64 + i] = if t.ty == Q4_0 { (q - 8i32).to_f32() * s } else { q.to_f32() * s + e.so[t.m + tok * nb + b] }
            }
        }
    }
}

@inline(never)
@overflow(wrap)
priv fn layer(mut e: Engine, l: u64, first: u64, n: u64, np0: u64) -> bool {
    let c = e.c
    let d = c.d
    let kvd = c.kv_heads * c.hd
    let o = 3u64 + l * 9u64
    let base = l * e.cap
    let kb = (base + first) * kvd
    let an = e.t[o]
    for j in 0u64..n { rmsnorm(e.f, j * d, e.g[an.at..an.at + d * 4u64], mut e.nx, j * d, d, c.eps) }
    let tq = e.t[o + 2u64]
    let tk = e.t[o + 3u64]
    let tv = e.t[o + 4u64]
    if nonfinite(e.nx, 0u64, n * d) { return false }
    quant(e.nx, mut e.xq, mut e.xs, mut e.xt, n * d / 32u64 * 32u64)
    mat(e.g, e.sw, e.so, tq, e.nx, e.xq, e.xs, e.xt, mut e.a, 0u64, d, n)
    mat(e.g, e.sw, e.so, tk, e.nx, e.xq, e.xs, e.xt, mut e.kk, kb, kvd, n)
    mat(e.g, e.sw, e.so, tv, e.nx, e.xq, e.xs, e.xt, mut e.vv, kb, kvd, n)
    for j in 0u64..n {
        let pos = np0 + j
        for i in 0u64..c.heads { rope(mut e.a, j * d + i * c.hd, e.cs, pos, c.hd) }
        for i in 0u64..c.kv_heads { rope(mut e.kk, kb + j * kvd + i * c.hd, e.cs, pos, c.hd) }
    }
    for j in 0u64..n { attend(c, e.a, j * d, e.kk, e.vv, e.path, np0 + j + 1u64, base, mut e.b, j * d, mut e.sm) }
    if nonfinite(e.b, 0u64, n * d) { return false }
    quant(e.b, mut e.xq, mut e.xs, mut e.xt, n * d / 32u64 * 32u64)
    mat(e.g, e.sw, e.so, e.t[o + 5u64], e.b, e.xq, e.xs, e.xt, mut e.a, 0u64, d, n)
    for i in 0u64..n * d { e.f[i] = e.f[i] + e.a[i] }
    let fnm = e.t[o + 1u64]
    for j in 0u64..n { rmsnorm(e.f, j * d, e.g[fnm.at..fnm.at + d * 4u64], mut e.nx, j * d, d, c.eps) }
    if nonfinite(e.nx, 0u64, n * d) { return false }
    quant(e.nx, mut e.xq, mut e.xs, mut e.xt, n * d / 32u64 * 32u64)
    mat(e.g, e.sw, e.so, e.t[o + 6u64], e.nx, e.xq, e.xs, e.xt, mut e.a, 0u64, c.h, n)
    mat(e.g, e.sw, e.so, e.t[o + 7u64], e.nx, e.xq, e.xs, e.xt, mut e.b, 0u64, c.h, n)
    for i in 0u64..n * c.h { e.a[i] = e.a[i] / (1.0 + std.f32.exp(0.0 - e.a[i])) * e.b[i] }
    if nonfinite(e.a, 0u64, n * c.h) { return false }
    quant(e.a, mut e.xq, mut e.xs, mut e.xt, n * c.h / 32u64 * 32u64)
    mat(e.g, e.sw, e.so, e.t[o + 8u64], e.a, e.xq, e.xs, e.xt, mut e.b, 0u64, d, n)
    for i in 0u64..n * d { e.f[i] = e.f[i] + e.b[i] }
    if e.steer_layer == l {
        for j in 0u64..n { for i in 0u64..d { e.f[j * d + i] = e.f[j * d + i] + e.steer[i] } }
    }
    !nonfinite(e.f, 0u64, n * d)
}

/// Turns the residual at `x` (row `j`) into logits.
@overflow(wrap)
priv fn head(mut e: Engine, tapped: bool, off: u64) -> bool {
    let c = e.c
    let nm = e.t[2]
    if tapped {
        rmsnorm(e.tap, off, e.g[nm.at..nm.at + c.d * 4u64], mut e.nx, 0u64, c.d, c.eps)
    } else {
        rmsnorm(e.f, off, e.g[nm.at..nm.at + c.d * 4u64], mut e.nx, 0u64, c.d, c.eps)
    }
    if nonfinite(e.nx, 0u64, c.d) { return false }
    quant(e.nx, mut e.xq, mut e.xs, mut e.xt, c.d / 32u64 * 32u64)
    mat(e.g, e.sw, e.so, e.t[1], e.nx, e.xq, e.xs, e.xt, mut e.logits, 0u64, c.vocab, 1u64)
    !nonfinite(e.logits, 0u64, c.vocab)
}

/// Evaluates up to 8 tokens after `parent` (NONE = start). One token and eight tokens run the same code.
/// want: 0 = no logits, 1 = logits for the last token, 2 = logits for every token. Returns the last node.
@overflow(wrap)
pub fn eval(mut e: Engine, parent: u32, toks: [u32], want: u32) -> i32 {
    let c = e.c
    let n = toks.len()
    if n == 0u64 || n > BMAX { return E_ARG }
    if parent != NONE && parent.to_u64() >= e.used { return E_ARG }
    let first = e.used
    let np0 = if parent == NONE { 0u64 } else { e.depth[parent.to_u64()].to_u64() + 1u64 }
    if first + n > e.cap || np0 + n > c.ctx { return E_FULL }
    for j in 0u64..n { if toks[j].to_u64() >= c.vocab { return E_ARG } }
    let k = np0
    let at = parent
    while k > 0u64 {
        k = k - 1u64
        e.path[k] = at
        at = e.parent[at.to_u64()]
    }
    for j in 0u64..n {
        e.path[np0 + j] = (first + j).to_u32()
        embed(e, toks[j].to_u64(), mut e.f, j * c.d)
    }
    let lv = c.layers + 1u64
    for l in 0u64..c.layers {
        if !layer(mut e, l, first, n, np0) { return E_NONFINITE }
        if e.hashing {
            for j in 0u64..n {
                let h = std.crypto.Sha256.new()
                feed(mut h, e.f, j * c.d, c.d)
                put_digest(mut h, mut e.leaf, (j * lv + l) * 32u64)
            }
        }
        for i in 0u64..c.d { e.tap[l * c.d + i] = e.f[(n - 1u64) * c.d + i] }
    }
    for j in 0u64..n {
        let nd = first + j
        e.parent[nd] = if j == 0u64 { parent } else { (nd - 1u64).to_u32() }
        e.depth[nd] = (np0 + j).to_u32()
        e.token[nd] = toks[j]
        let on = want == 2u32 || (want == 1u32 && j + 1u64 == n)
        if on {
            if !head(mut e, false, j * c.d) { return E_NONFINITE }
            top8(mut e, nd)
        }
        if e.hashing {
            let h = std.crypto.Sha256.new()
            if on { feed(mut h, e.logits, 0u64, c.vocab) }
            put_digest(mut h, mut e.leaf, (j * lv + c.layers) * 32u64)
            link(mut e, nd, j)
        }
        if on && e.sum_all { feed(mut e.all, e.logits, 0u64, c.vocab) }
    }
    e.used = first + n
    e.last = e.used - 1u64
    e.last.to_i32()
}

/// chain[0] = H(previous step, token, position); chain[l+1] = H(chain[l], leaf[l]); the last one is the step hash.
@overflow(wrap)
priv fn link(mut e: Engine, nd: u64, j: u64) {
    let lv = e.c.layers + 1u64
    let w = lv + 1u64
    let h = std.crypto.Sha256.new()
    if e.depth[nd] == 0u32 {
        h.update(e.root)
    } else {
        let p = (e.parent[nd].to_u64() * w + lv) * 32u64
        h.update(e.chain[p..p + 32u64])
    }
    let b: [u8; 8] = [0u8; 8]
    put32(mut b, 0u64, e.token[nd])
    put32(mut b, 4u64, e.depth[nd])
    h.update(b)
    put_digest(mut h, mut e.chain, nd * w * 32u64)
    for l in 0u64..lv {
        let g = std.crypto.Sha256.new()
        let p = (nd * w + l) * 32u64
        g.update(e.chain[p..p + 32u64])
        let q = (j * lv + l) * 32u64
        g.update(e.leaf[q..q + 32u64])
        put_digest(mut g, mut e.chain, p + 32u64)
    }
}

// ---------- choosing ----------

/// Lowest token id wins ties, so the choice never depends on scan order.
@overflow(wrap)
pub fn argmax(x: [f32]) -> u32 {
    let m: u64 = 0
    for i in 1u64..x.len() { if x[i] > x[m] { m = i } }
    m.to_u32()
}

/// Top 8 tokens with softmax probabilities, stored per node so a click can show them later.
@overflow(wrap)
priv fn top8(mut e: Engine, nd: u64) {
    let o = nd * TOPK
    let n: u64 = 0
    let low: f32 = -3.4e38
    for i in 0u64..e.c.vocab {
        let v = e.logits[i]
        if n == TOPK && v <= low { continue }
        let k = if n < TOPK { n } else { TOPK - 1u64 }
        while k > 0u64 && e.tp[o + k - 1u64] < v {
            e.tp[o + k] = e.tp[o + k - 1u64]
            e.tid[o + k] = e.tid[o + k - 1u64]
            k = k - 1u64
        }
        e.tp[o + k] = v
        e.tid[o + k] = i.to_u32()
        if n < TOPK { n += 1u64 }
        low = e.tp[o + n - 1u64]
    }
    let mx = e.tp[o]
    let z = log_sum(e.logits, mx)
    for k in 0u64..n { e.tp[o + k] = std.f64.exp((e.tp[o + k] - mx).to_f64() - z).to_f32() }
}

/// ln(sum(exp(x - mx))) in Blood arithmetic, one fixed order.
@overflow(wrap)
@inline(never)
priv fn log_sum(x: [f32], mx: f32) -> f64 {
    let s: f64 = 0.0
    for i in 0u64..x.len() { s += std.f32.exp(x[i] - mx).to_f64() }
    std.f64.ln(s)
}

pub fn logprob(e: Engine, tok: u32) -> f64 {
    let mx = e.logits[argmax(e.logits).to_u64()]
    (e.logits[tok.to_u64()] - mx).to_f64() - log_sum(e.logits, mx)
}

@overflow(wrap)
priv fn mix(x: u64) -> u64 {
    let z = x + 0x9e37_79b9_7f4a_7c15u64
    let a = (z ^ (z >> 30u64)) * 0xbf58_476d_1ce4_e5b9u64
    let b = (a ^ (a >> 27u64)) * 0x94d0_49bb_1331_11ebu64
    b ^ (b >> 31u64)
}

/// Samples from the node's top 8 with 32-bit integer weights. temp <= 0 is greedy.
@overflow(wrap)
pub fn sample(e: Engine, nd: u64, seed: u64, temp: f32) -> u32 {
    let o = nd * TOPK
    if !(temp > 0.0) { return e.tid[o] }
    let w: [u64; 8] = [0u64; 8]
    let tot: u64 = 0
    let l0 = std.f32.ln(e.tp[o])
    for k in 0u64..TOPK {
        if e.tid[o + k] == NONE || !(e.tp[o + k] > 0.0) { break }
        w[k] = (std.f32.exp((std.f32.ln(e.tp[o + k]) - l0) / temp) * 4294967295.0).to_u64()
        tot += w[k]
    }
    let r = mix(seed ^ mix(e.depth[nd].to_u64())) % tot
    for k in 0u64..TOPK {
        if r < w[k] { return e.tid[o + k] }
        r = r - w[k]
    }
    e.tid[o]
}
````

</details>

<details><summary><code>eng/src/exports.blood</code>, 248 lines</summary>

````rust
/// Thin C ABI. Every function takes an opaque handle; errors are negative.
namespace bl

priv struct Staged { bytes: Vec<u8>, sha: std.crypto.Sha256 }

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

/// Consumes the staged bytes. `gguf_sha` receives the SHA-256 of the file. Handle goes to `out`.
@export("bl_open")
pub fn bl_open(h: u64, slots: u32, mut gguf_sha: [u8], mut out: [u64]) -> i32 {
    let .Some(Staged { bytes, sha }) = std.hot.try_box_into_inner<Staged>(h) else { return E_HANDLE }
    if gguf_sha.len() < 32u64 || out.len() < 1u64 { return E_ARG }
    let d = sha.finish()
    for i in 0u64..32u64 { gguf_sha[i] = d[i] }
    match open(move bytes, slots.to_u64()) {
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

/// d, h, layers, heads, kv_heads, head_dim, vocab, ctx, then the type of emb, out and each layer-0 matrix.
@export("bl_config")
pub fn bl_config(h: u64, mut out: [u32], mut sha: [u8]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let c = e.c
    let v = [c.d, c.h, c.layers, c.heads, c.kv_heads, c.hd, c.vocab, c.ctx]
    for i in 0u64..8u64 { out[i] = v[i].to_u32() }
    let k = config_hash(c)
    for i in 0u64..32u64 { sha[i] = k[i] }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    0i32
}

/// Clears the token tree and binds the commitment bytes into the chain root.
@export("bl_begin")
pub fn bl_begin(h: u64, commitment: [u8], hashing: u32) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    e.used = 0u64
    e.hashing = hashing & 1u32 != 0u32
    e.sum_all = hashing & 2u32 != 0u32
    e.all = std.crypto.Sha256.new()
    set_root(mut e, commitment)
    let _ = std.hot.try_box_put<Engine>(h, move e)
    0i32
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

@export("bl_choose")
pub fn bl_choose(h: u64, node: u32, seed: u64, temp: f32) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let r = if node.to_u64() < e.used { sample(e, node.to_u64(), seed, temp).to_i32() } else { E_ARG }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    r
}

@export("bl_top8")
pub fn bl_top8(h: u64, node: u32, mut ids: [u32], mut p: [f32]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    for k in 0u64..8u64 {
        ids[k] = e.tid[node.to_u64() * 8u64 + k]
        p[k] = e.tp[node.to_u64() * 8u64 + k]
    }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    0i32
}

@export("bl_logprob")
pub fn bl_logprob(h: u64, tok: u32) -> f64 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return 1.0 }
    let r = logprob(e, tok)
    let _ = std.hot.try_box_put<Engine>(h, move e)
    r
}

@export("bl_logits")
pub fn bl_logits(h: u64, mut out: [f32]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    for i in 0u64..e.c.vocab { out[i] = e.logits[i] }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    0i32
}

/// Picks the best token allowed by a bit mask (one bit per token id).
@export("bl_masked_argmax")
@overflow(wrap)
pub fn bl_masked_argmax(h: u64, mask: [u32]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let r = -1i32
    let m: f32 = 0.0
    for i in 0u64..e.c.vocab {
        if (mask[i / 32u64] >> (i % 32u64).to_u32()) & 1u32 != 0u32 && (r < 0i32 || e.logits[i] > m) {
            m = e.logits[i]
            r = i.to_i32()
        }
    }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    r
}

/// The (layers + 2) chain links of one step, 32 bytes each.
@export("bl_chain")
pub fn bl_chain(h: u64, node: u32, mut out: [u8]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let w = (e.c.layers + 2u64) * 32u64
    for i in 0u64..w { out[i] = e.chain[node.to_u64() * w + i] }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    0i32
}

/// SHA-256 of every logit vector so far (needs bl_begin flag 2).
@export("bl_all")
pub fn bl_all(h: u64, mut out: [u8]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let d: [u8; 32] = [0u8; 32]
    e.all.finish_into(mut d)
    for i in 0u64..32u64 { out[i] = d[i] }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    0i32
}

/// Flips bits of one GGUF byte (the "lie"). Rebuilds the scale if the byte belongs to one.
@export("bl_poke")
pub fn bl_poke(h: u64, at: u64, flip: u32) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let ok = at < e.g.len()
    if ok { e.g[at] = e.g[at] ^ (flip & 255u32).to_u8() }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    if ok { 0i32 } else { E_ARG }
}

/// Test hook: overwrites one decoded scale with raw bits, to drive the NaN path.
@export("bl_poke_scale")
pub fn bl_poke_scale(h: u64, i: u32, bits: u32) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let old = std.f32.to_bits(e.sw[i.to_u64()]).to_i32()
    e.sw[i.to_u64()] = std.f32.from_bits(bits)
    let _ = std.hot.try_box_put<Engine>(h, move e)
    old
}

/// Byte range and type of one matrix of one layer: q k v o gate up down = 2..8.
@export("bl_tensor")
pub fn bl_tensor(h: u64, idx: u32, mut out: [u32]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let t = e.t[idx.to_u64()]
    let v = [t.ty.to_u64(), t.rows, t.cols, t.at, t.s]
    for i in 0u64..5u64 { out[i] = v[i].to_u32() }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    0i32
}

/// Adds `v` to the residual stream after layer `l` on every later step. l >= layers turns it off.
@export("bl_steer")
pub fn bl_steer(h: u64, l: u32, v: [f32]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    e.steer_layer = l.to_u64()
    for i in 0u64..std.num.min(v.len(), e.c.d) { e.steer[i] = v[i] }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    0i32
}

/// Copies the residual stream after layer `l` for the last token.
@export("bl_tap")
pub fn bl_tap(h: u64, l: u32, mut out: [f32]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    for i in 0u64..e.c.d { out[i] = e.tap[l.to_u64() * e.c.d + i] }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    0i32
}

/// Logit lens: replaces the current logits with the ones layer `l` would give.
@export("bl_lens")
pub fn bl_lens(h: u64, l: u32) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let ok = l.to_u64() < e.c.layers && head(mut e, true, l.to_u64() * e.c.d)
    let _ = std.hot.try_box_put<Engine>(h, move e)
    if ok { argmax_of(h) } else { E_ARG }
}

priv fn argmax_of(h: u64) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let r = argmax(e.logits).to_i32()
    let _ = std.hot.try_box_put<Engine>(h, move e)
    r
}

@export("bl_sha256")
pub fn bl_sha256(x: [u8], mut out: [u8]) {
    let d = std.crypto.sha256(x)
    for i in 0u64..32u64 { out[i] = d[i] }
}

@export("bl_allocs")
pub fn bl_allocs() -> u64 { std.perf.heap_allocs() }

/// Edge-input probe for the maths functions the engine uses.
@export("bl_math")
pub fn bl_math(k: u32, x: [f32], mut out: [f32]) {
    for i in 0u64..x.len() {
        out[i] = if k == 0u32 { std.f32.exp(x[i]) } else if k == 1u32 { std.f32.ln(x[i]) } else if k == 2u32 { std.f64.exp(x[i].to_f64()).to_f32() } else if k == 3u32 { std.f64.sin(x[i].to_f64()).to_f32() } else if k == 4u32 { std.f64.cos(x[i].to_f64()).to_f32() } else if k == 5u32 { x[i].sqrt() } else { half(std.f32.to_bits(x[i]) & 0xffffu32) }
    }
}

/// SHA-256 over every raw tokenizer key and value in the GGUF, in file order.
@export("bl_tok_sha")
pub fn bl_tok_sha(h: u64, mut out: [u8]) -> i32 {
    let .Some(e) = std.hot.try_box_take<Engine>(h) else { return E_HANDLE }
    let d = tokenizer_hash(e.g)
    for i in 0u64..32u64 { out[i] = d[i] }
    let _ = std.hot.try_box_put<Engine>(h, move e)
    0i32
}
````

</details>

<details><summary><code>eng/src/main.blood</code>, 60 lines</summary>

````rust
/// Native replayer: bl MODEL.gguf GEN SEED TEMP_PERCENT IDS [IDS...]   (IDS = comma-separated token ids)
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
        let bytes = std.sys.Fs.read(a[0])?
        let gsha = std.crypto.sha256(bytes)
        let gen = std.num.parse_u64(a[1])?
        let seed = std.num.parse_u64(a[2])?
        let temp = std.num.parse_u64(a[3])?.to_f32() / 100.0
        let .Ok(e) = open(move bytes, 512u64) else {
            std.sys.Stdio.write_out("open failed\n")?
            return 2u8
        }
        let tok = tokenizer_hash(e.g)
        let cfg = config_hash(e.c)
        let zero: [u8; 32] = [0u8; 32]
        let w = (e.c.layers + 2u64) * 32u64
        e.sum_all = true
        for k in 4u64..a.len() {
            let ids: Vec<u32> = []
            for p in a[k].split(",") { ids.push(std.num.parse_u64(p)?.to_u32()) }
            e.used = 0u64
            let cm = commitment(zero, gsha, tok, cfg, seed, temp, ids)
            set_root(mut e, cm)
            let node = 0xffff_ffffu32
            for i in 0u64..ids.len() {
                let r = eval(mut e, node, ids[i..i + 1u64], 2u32)
                if r < 0i32 {
                    std.sys.Stdio.write_out("error ${r}\n")?
                    return 3u8
                }
                node = r.to_u32()
            }
            let line = ""
            for i in 0u64..gen {
                let t = sample(e, node.to_u64(), seed, temp)
                line.push(" ${t}")
                let one = [t]
                node = eval(mut e, node, one, 2u32).to_u32()
            }
            let at = (node.to_u64() + 1u64) * w - 32u64
            std.sys.Stdio.write_out("prompt ${k - 4u64} chain ${hex(e.chain[at..at + 32u64])} tokens${line}\n")?
        }
        let d = e.all.finish()
        std.sys.Stdio.write_out("gguf ${hex(gsha)} tok ${hex(tok)} cfg ${hex(cfg)}\nall-logits ${hex(d)}\n")?
        0u8
    }
}
````

</details>

### Build and gate

<details><summary><code>build.sh</code>, 4 lines</summary>

````bash
set -e; cd "$(dirname "$0")/eng"; W="--target wasm32-unknown-unknown --emit cdylib --release --lto thin"; blood check | tail -1
blood build bl $W --opt 3 -o out/simd.wasm & blood build bl --emit cdylib --release --opt 3 --lto thin -o out/native.dll & wait
BLOOD_CPU=-mno-simd128 blood build bl $W --opt 3 -o out/scalar.wasm & BLOOD_CPU=x86-64-v2 blood build bl --emit cdylib --release --opt 3 --lto thin -o out/native_v2.dll & blood build bl.main --release --opt 3 --lto thin -o out/bl.exe & 
(blood build bl --target aarch64-unknown-linux-musl --emit staticlib --release --opt 3 -o out/arm.a; cd out; U=$(for s in new append open free config begin eval trim choose top8 logprob chain all poke_scale math allocs tok_sha; do echo "-u bl_$s --export-dynamic-symbol=bl_$s"; done); ld.lld -shared --gc-sections $U -z undefs -o arm.so --whole-archive arm.a) & wait; blood build bl $W --opt z -o out/simd_z.wasm
````

</details>

<details><summary><code>controls.sh</code>, 3 lines</summary>

````bash
# positive controls for gate.sh: these two builds DO call fma
set -e; cd "$(dirname "$0")/fp"; echo 'Package { name: "fmaprobe", ffi: Ffi { symbols: ["*"] } }' > package.blood
blood build fmaprobe --emit cdylib --release --opt 3 -o p.dll; blood build fmaprobe --target aarch64-unknown-linux-musl --emit staticlib --release --opt 3 -o arm.a
````

</details>

<details><summary><code>gate.sh</code>, 17 lines</summary>

````bash
#!/usr/bin/env bash
# Fails if any fused multiply-add, libm symbol or WASM import reaches a verified build.
set -u; X86='\bvfn?m(add|sub)[0-9a-z]*'; ARM='\bfn?m(add|sub)\b|\bfml[as]l?2?\b|\bbfml[a-z]*\b'; W='relaxed|f(32|64)x?[24]?\.(q?fn?ma)'
LIBM='\b_?(expf?|exp2f?|expm1f?|logf?|log2f?|log1pf?|powf?|sinf?|cosf?|sincosf?|tanhf?|fmaf?|sqrtf?)$'
for t in llvm-objdump llvm-readobj llvm-nm node; do command -v $t >/dev/null || { echo "gate: $t not found"; exit 2; }; done
bad=0; n(){ llvm-objdump -d "$1" 2>/dev/null | grep -cE "$2"; }
row(){ local want=$1 name=$2 f=$3 re=$4; local c=$(n "$f" "$re") i=$(llvm-objdump -d "$f" 2>/dev/null | grep -cE '^ *[0-9a-f]+:'); local v=PASS; [ $i -gt 1000 ] || { v='FAIL-EMPTY'; bad=1; }; if [ $want = zero ] && [ $c -ne 0 ]; then v=FAIL; bad=1; fi; if [ $want = fires ] && [ $c -eq 0 ]; then v=FAIL; bad=1; fi; printf '%-34s fused ops %4d of %6d instructions  expect %-5s %s\n' "$name" $c $i $want $v; }
row fires "control x86-64 (calls fma)" fp/p.dll "$X86"
row fires "control arm64 linux (calls fma)" fp/arm.a "$ARM"
row zero "engine x86-64 AVX2 dll" eng/out/native.dll "$X86"
row zero "engine x86-64 exe" eng/out/bl.exe "$X86"
[ -f eng/out/arm.so ] && row zero "engine arm64 linux" eng/out/arm.so "$ARM"
[ -f eng/out/mac.a ] && row zero "engine arm64 macOS" eng/out/mac.a "$ARM"
for w in simd simd_z scalar; do row zero "engine wasm $w" eng/out/$w.wasm "$W"; node -e 'const m=new WebAssembly.Module(require("fs").readFileSync(process.argv[1]));const i=WebAssembly.Module.imports(m);console.log("  imports:",JSON.stringify(i));process.exit(i.length?1:0)' eng/out/$w.wasm || bad=1; done
c=$(llvm-readobj --coff-imports eng/out/native.dll | grep -E 'Symbol:' | sed -E 's/.*Symbol: ([^ ]+).*/\1/' | grep -cE "$LIBM"); echo "x86 dll: imported libm symbols $c of $(llvm-readobj --coff-imports eng/out/native.dll | grep -c Symbol:)"; [ $c -eq 0 ] && [ $(llvm-readobj --coff-imports eng/out/native.dll | grep -c Symbol:) -gt 0 ] || bad=1
[ -f eng/out/arm.so ] && { c=$(llvm-nm -D --undefined-only eng/out/arm.so | awk '{print $NF}' | grep -cE "$LIBM"); echo "arm64: undefined libm symbols $c"; [ $c -eq 0 ] || bad=1; }
exit $bad
````

</details>

<details><summary><code>fp/src/main.blood</code>, 19 lines</summary>

````rust
// Positive control for the FMA gate, and a test of what std.simd.f32x4.fma does per target.
@overflow(wrap)
@export("k_fma")
pub fn k_fma(a: [f32], b: [f32], c: [f32], mut o: [f32]) {
    for i in 0u64..a.len() / 4u64 {
        std.simd.f32x4.store_slice(std.simd.f32x4.fma(std.simd.f32x4.load_slice(a, i * 4u64), std.simd.f32x4.load_slice(b, i * 4u64), std.simd.f32x4.load_slice(c, i * 4u64)), mut o, i * 4u64)
    }
}
@overflow(wrap)
@export("k_mul_add")
pub fn k_mul_add(a: [f32], b: [f32], c: [f32], mut o: [f32]) {
    for i in 0u64..a.len() / 4u64 {
        std.simd.f32x4.store_slice(std.simd.f32x4.load_slice(a, i * 4u64) * std.simd.f32x4.load_slice(b, i * 4u64) + std.simd.f32x4.load_slice(c, i * 4u64), mut o, i * 4u64)
    }
}
@export("cast_i8")
pub fn cast_i8(x: f32) -> i32 { x.to_i8().to_i32() }
@export("cast_sat")
pub fn cast_sat(x: f32) -> i32 { std.f32.to_i32_sat(x) }
````

</details>

<details><summary><code>fp/t.mjs</code>, 5 lines</summary>

````js
import fs from 'fs';import crypto from 'crypto'
const e=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('p.wasm')),{}).exports;e.__wasm_call_ctors?.()
const N=400000;const P=['a','b','c','o'].map(()=>e.blood_alloc(N*4,16)>>>0);const b=fs.readFileSync('in.bin');const U=new Uint8Array(e.memory.buffer);U.set(b,P[0]);if(P[1]!=P[0]+N*4)for(let i=0;i<3;i++)U.set(b.subarray(i*N*4,(i+1)*N*4),P[i])
for(const f of['k_fma','k_mul_add']){e[f](P[0],N,P[1],N,P[2],N,P[3],N);const o=U.slice(P[3],P[3]+N*4);fs.writeFileSync(f+'.wasm.bin',o);console.log('wasm',f,'case0',new Float32Array(o.buffer)[0],crypto.createHash('sha256').update(o).digest('hex').slice(0,16))}
for(const x of[127.4,128,200,-129,-300,1e20,NaN,Infinity,-Infinity]){let r;try{r=e.cast_i8(x)}catch(q){r='TRAP '+q.message}let s;try{s=e.cast_sat(x)}catch(q){s='TRAP'}console.log('wasm to_i8',x,r,'sat',s)}
````

</details>

<details><summary><code>fp/t.py</code>, 11 lines</summary>

````python
import numpy as np,ctypes as C,hashlib,os,sys
N=400000;r=np.random.default_rng(1);a,b,c=[(r.standard_normal(N)*np.exp2(r.integers(-6,6,N))).astype(np.float32) for _ in range(3)]
c=np.where(np.arange(N)%2==0,(-(a.astype(np.float64)*b)).astype(np.float32),c)
a[:4]=b[:4]=np.float32(1+2**-23);c[:4]=np.float32(-(1+2**-22));np.concatenate([a,b,c]).tofile('in.bin')
if len(sys.argv)>1:sys.exit()
d=C.CDLL(os.path.abspath('p.dll'));p=lambda x:(x.ctypes.data_as(C.c_void_p),C.c_size_t(x.size))
for f in('k_fma','k_mul_add'):
    o=np.zeros(N,np.float32);getattr(d,f)(*p(a),*p(b),*p(c),*p(o));w=np.fromfile(f+'.wasm.bin',np.float32)
    print('native',f,'case0',o[0],hashlib.sha256(o.tobytes()).hexdigest()[:16],'lanes differing from wasm',int((o.view(np.uint32)!=w.view(np.uint32)).sum()),'/',N)
d.cast_i8.argtypes=d.cast_sat.argtypes=[C.c_float]
for x in (127.4,128,200,-129,-300,1e20,float('nan'),float('inf'),float('-inf')):print('native to_i8',x,d.cast_i8(x),'sat',d.cast_sat(x),'trap',d.blood_last_trap_code() if hasattr(d,'blood_last_trap_code') else '?')
````

</details>

<details><summary><code>fp/dr.py</code>, 12 lines</summary>

````python
# double-rounding cases: a*b+c where rounding through f64 first gives the wrong f32
import numpy as np,ctypes as C,os,sys
from fractions import Fraction as F
r=np.random.default_rng(3);N=20000;A=[];B=[];K=[];T=[];NV=0
def f32r(x): # exact Fraction -> nearest-even f32
    y=np.float32(float(x));best=min((abs(F(float(z))-x),int(np.float32(z).view(np.uint32))&1,float(z)) for z in(np.nextafter(y,np.float32(-np.inf)),y,np.nextafter(y,np.float32(np.inf))));return best[2]
for _ in range(N):
    k=int(r.integers(1,2**11))*2+1;a=np.float32(1+k*2.0**-12);p=F(float(a))**2 # product has bits down to 2^-24
    c=np.float32(float(r.choice([-1,1]))*2.0**-int(r.integers(55,100)));t=f32r(p+F(float(c)));A.append(a);B.append(a);K.append(c);T.append(t);NV+=np.float32(np.float64(a)*np.float64(a)+np.float64(c))!=np.float32(t)
a,b,c,t=[np.array(x,np.float32) for x in(A,B,K,T)]
np.concatenate([a,b,c]).tofile('dr.bin');d=C.CDLL(os.path.abspath('p.dll'));p=lambda x:(x.ctypes.data_as(C.c_void_p),C.c_size_t(x.size));o=np.zeros(N,np.float32);d.k_fma(*p(a),*p(b),*p(c),*p(o))
os.system('node dr.mjs');w=np.fromfile('dr.out',np.float32);print('double-rounding cases',N,'| naive f64 path wrong',int(NV),'| native fma wrong',int((o!=t).sum()),'| wasm fma wrong',int((w!=t).sum()))
````

</details>

<details><summary><code>fp/dr.mjs</code>, 1 lines</summary>

````js
import fs from 'fs';const e=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('p.wasm')),{}).exports;e.__wasm_call_ctors?.();const b=fs.readFileSync('dr.bin'),N=b.length/12,p=e.blood_alloc(N*16,16)>>>0;new Uint8Array(e.memory.buffer).set(b,p);e.k_fma(p,N,p+N*4,N,p+N*8,N,p+N*12,N);fs.writeFileSync('dr.out',new Uint8Array(e.memory.buffer,p+N*12,N*4))
````

</details>

### Host glue and tokenizers

<details><summary><code>bl.mjs</code>, 24 lines</summary>

````js
// Host glue: moves bytes and integers. The one float it passes in is the temperature. Math.min below only sizes copy chunks.
export const NONE=0xffffffff
export function boot(wasmBytes){const e=new WebAssembly.Instance(new WebAssembly.Module(wasmBytes),{}).exports;e.__wasm_call_ctors?.();return e}
export function engine(wasmBytes,gguf,{slots=512}={}){
 const e=boot(wasmBytes),SC=1<<22,s=e.blood_alloc(SC,16)>>>0;const U8=()=>new Uint8Array(e.memory.buffer),DV=()=>new DataView(e.memory.buffer)
 const st=e.bl_new(gguf.length);for(let o=0;o<gguf.length;o+=SC){const c=gguf.subarray(o,Math.min(o+SC,gguf.length));U8().set(c,s);if(e.bl_append(st,s,c.length))throw Error('append')}
 const rc=e.bl_open(st,slots,s,32,s+64,1);if(rc)throw Error('open '+rc);const h=DV().getBigUint64(s+64,true);const cp=(p,n)=>U8().slice(p,p+n)
 const ggufSha=cp(s,32);e.bl_config(h,s,8,s+64,32);const u=[...new Uint32Array(cp(s,32).buffer)],cfgSha=cp(s+64,32);e.bl_tok_sha(h,s,32);const tokSha=cp(s,32)
 const [d,ff,L,H,KV,hd,V,ctx]=u
 const E={e,h,s,cfg:{d,ff,L,H,KV,hd,V,ctx},ggufSha,cfgSha,tokSha,U8,DV,cp,
  begin(ids,{seed=0n,temp=0,flags=1,wasmSha=new Uint8Array(32),claim={}}={}){const b=new Uint8Array(144+ids.length*4),v=new DataView(b.buffer);b.set(wasmSha,0);b.set(claim.gguf??ggufSha,32);b.set(tokSha,64);b.set(cfgSha,96);v.setBigUint64(128,seed,true);v.setFloat32(136,temp,true);v.setUint32(140,ids.length,true);ids.forEach((x,i)=>v.setUint32(144+i*4,x,true));U8().set(b,s);e.bl_begin(h,s,b.length,flags)},
  eval(par,toks,want=2){const v=DV();toks.forEach((t,i)=>v.setUint32(s+i*4,t,true));return e.bl_eval(h,par,s,toks.length,want)},
  choose:(n,seed=0n,temp=0)=>e.bl_choose(h,n,seed,temp),
  chain(n){e.bl_chain(h,n,s,(L+2)*32);return cp(s,(L+2)*32)},
  step(n){return hex(E.chain(n).subarray((L+1)*32))},
  all(){e.bl_all(h,s,32);return hex(cp(s,32))},
  top8(n){e.bl_top8(h,n,s,8,s+64,8);const v=DV();return Array.from({length:8},(_,k)=>[v.getUint32(s+k*4,true),v.getFloat32(s+64+k*4,true)])},
  logits(){e.bl_logits(h,s,V);return new Float32Array(cp(s,V*4).buffer)},
  logprob:t=>e.bl_logprob(h,t),trim:k=>e.bl_trim(h,k),
  tensor(i){e.bl_tensor(h,i,s,5);const v=DV();return{ty:v.getUint32(s,true),rows:v.getUint32(s+4,true),cols:v.getUint32(s+8,true),at:v.getUint32(s+12,true),sc:v.getUint32(s+16,true)}},
  poke:(at,x)=>e.bl_poke(h,BigInt(at),x),
  gen(ids,n,{seed=0n,temp=0,batch=1,want=2,...o}={}){E.begin(ids,{seed,temp,...o});let node=NONE;for(let i=0;i<ids.length;i+=batch){const c=ids.slice(i,i+batch);node=E.eval(node,c,want==2?2:(i+c.length==ids.length?1:0));if(node<0)return{err:node}}const nodes=[node],out=[];for(let i=0;i<n;i++){const t=E.choose(node,seed,temp);out.push(t);node=E.eval(node,[t],want?want:1);if(node<0)return{err:node,out};nodes.push(node)}return{out,node,nodes}}}
 return E}
export const hex=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join('')
````

</details>

<details><summary><code>lib.mjs</code>, 29 lines</summary>

````js
import fs from 'fs'
export function gguf(path){const fd=fs.openSync(path,'r');const size=fs.fstatSync(fd).size;const b=Buffer.alloc(size);let o=0;while(o<size)o+=fs.readSync(fd,b,o,Math.min(1<<30,size-o),o);
 let p=8;const u32=()=>{p+=4;return b.readUInt32LE(p-4)},u64=()=>{p+=8;return Number(b.readBigUInt64LE(p-8))},str=()=>{const n=u64();p+=n;return b.toString('utf8',p-n,p)}
 const nt=u64(),nk=u64();const v=t=>{switch(t){case 8:return str();case 9:{const e=u32(),n=u64(),r=[];for(let i=0;i<n;i++)r.push(v(e));return r}case 4:return u32();case 5:p+=4;return b.readInt32LE(p-4);case 6:p+=4;return b.readFloatLE(p-4);case 7:case 0:case 1:p+=1;return b[p-1];case 10:case 11:return u64();case 2:case 3:p+=2;return b.readUInt16LE(p-2);case 12:p+=8;return b.readDoubleLE(p-8)}}
 const kv={};for(let i=0;i<nk;i++){const k=str();kv[k]=v(u32())}
 const T={};for(let i=0;i<nt;i++){const n=str(),nd=u32(),d=[];for(let j=0;j<nd;j++)d.push(u64());const ty=u32(),off=u64();T[n]={d,ty,off}}
 const base=Math.ceil(p/32)*32;return{b,kv,T,base}}
const f16=h=>{const s=h>>15?-1:1,e=(h>>10)&31,m=h&1023;return e?s*2**(e-15)*(1+m/1024):s*2**-14*(m/1024)}
export function engine(wasm,g,{cap=1024,L=30}={}){
 const e=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(wasm)),{}).exports;e.__wasm_call_ctors()
 const al=n=>{const p=e.blood_alloc(n,16)>>>0;if(!p)throw Error('oom '+n);return p}
 const Q=49152*576+L*(576*1536*3+192*576*2+576*576*2)
 const M={cap,L,Q,q:al(Q),sw:al(Q/8),nm:al((2*L+1)*576*4),cs:al(cap*64*4),kk:al(cap*L*192*4),vv:al(cap*L*192*4),path:al(cap*4),f:al(4096*4),sm:al(cap*4),xq:al(1536),xs:al(48*4),lo:al(49152*4)}
 const mem=e.memory.buffer,I=new Int8Array(mem),F=new Float32Array(mem),U=new Uint32Array(mem)
 let o=0;const put=n=>{const t=g.T[n],c=t.d[0]*t.d[1];const at=g.base+t.off;for(let k=0;k<c/32;k++){const s=at+k*34;F[(M.sw>>2)+(o/32)+k]=f16(g.b.readUInt16LE(s));I.set(g.b.subarray(s+2,s+34),M.q+o+k*32)}o+=c}
 put('token_embd.weight');for(let l=0;l<L;l++)for(const n of['ffn_gate','ffn_down','ffn_up','attn_k','attn_output','attn_q','attn_v'])put(`blk.${l}.${n}.weight`)
 const nm=(n,i)=>{const a=g.base+g.T[n].off;for(let k=0;k<576;k++)F[(M.nm>>2)+i*576+k]=g.b.readFloatLE(a+k*4)}
 for(let l=0;l<L;l++){nm(`blk.${l}.attn_norm.weight`,2*l);nm(`blk.${l}.ffn_norm.weight`,2*l+1)}nm('output_norm.weight',2*L)
 e.rope_init(M.cs,cap*64,cap)
 const fwd=(tok,path,want=1)=>{U.set(path,M.path>>2);e.forward(M.q,Q,M.sw,Q/32,M.nm,(2*L+1)*576,M.cs,cap*64,M.kk,cap*L*192,M.vv,cap*L*192,M.path,path.length,M.f,4096,M.sm,cap,M.xq,1536,M.xs,48,M.lo,49152,tok,cap,L,want)}
 return{e,M,I,F,U,fwd,logits:()=>new Float32Array(mem,M.lo,49152)}}
export const argmax=a=>{let m=0;for(let i=1;i<a.length;i++)if(a[i]>a[m])m=i;return m}
export function toks(g){const bs=[];for(let i=33;i<127;i++)bs.push(i);for(let i=161;i<173;i++)bs.push(i);for(let i=174;i<256;i++)bs.push(i);const cs=bs.slice();let n=0;for(let b=0;b<256;b++)if(!bs.includes(b)){bs.push(b);cs.push(256+n++)}
 const m=new Map(cs.map((c,i)=>[String.fromCodePoint(c),bs[i]])),r=new Map(g.kv['tokenizer.ggml.merges'].map((x,i)=>[x,i])),V=new Map(g.kv['tokenizer.ggml.tokens'].map((x,i)=>[x,i])),inv=new Map([...m].map(([a,b])=>[b,a]))
 const enc1=s=>{let w=[...Buffer.from(s)].map(b=>inv.get(b));for(;;){let bi=-1,br=1e9;for(let i=0;i+1<w.length;i++){const k=r.get(w[i]+' '+w[i+1]);if(k!==undefined&&k<br){br=k;bi=i}}if(bi<0)break;w.splice(bi,2,w[bi]+w[bi+1])}return w.map(x=>V.get(x))}
 const enc=s=>s.split(/(<\|im_start\|>|<\|im_end\|>)/).filter(Boolean).flatMap(x=>V.has(x)&&x.startsWith('<|')?[V.get(x)]:(x.match(/'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+|\p{N}| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu)||[]).flatMap(enc1))
 const dec=ids=>Buffer.from(ids.flatMap(i=>[...g.kv['tokenizer.ggml.tokens'][i]].map(c=>m.get(c)??63))).toString()
 return{enc,dec}}
export const chat=(u,s='You are a helpful AI assistant named SmolLM, trained by Hugging Face')=>`<|im_start|>system\n${s}<|im_end|>\n<|im_start|>user\n${u}<|im_end|>\n<|im_start|>assistant\n`
````

</details>

<details><summary><code>spm.mjs</code>, 3 lines</summary>

````js
export function spm(g){const T=g.kv['tokenizer.ggml.tokens'],S=g.kv['tokenizer.ggml.scores'],V=new Map(T.map((x,i)=>[x,i]))
 const enc=(s,bos=true)=>{let w=[...('\u2581'+s.replaceAll(' ','\u2581'))].flatMap(c=>V.has(c)?[c]:[...Buffer.from(c)].map(b=>`<0x${b.toString(16).toUpperCase().padStart(2,'0')}>`));for(;;){let b=-1,bs=-1e30;for(let i=0;i+1<w.length;i++){const k=V.get(w[i]+w[i+1]);if(k!==undefined&&S[k]>bs){bs=S[k];b=i}}if(b<0)break;w.splice(b,2,w[b]+w[b+1])}return[...(bos?[1]:[]),...w.map(x=>V.get(x)??0)]}
 const dec=ids=>Buffer.concat(ids.filter(i=>i>2).map(i=>{const m=/^<0x(..)>$/.exec(T[i]);return m?Buffer.from([parseInt(m[1],16)]):Buffer.from(T[i].replaceAll('\u2581',' '))})).toString();return{enc,dec}}
````

</details>

<details><summary><code>mkids.mjs</code>, 3 lines</summary>

````js
import fs from 'fs';import {gguf,toks,chat} from './lib.mjs';import {spm} from './spm.mjs'
const g=gguf('models/smol135-q8.gguf'),t=toks(g);const P=['What is the capital of France?','Write a Python function that reverses a string.','Name three oceans.'];const ids=P.map(p=>t.enc(chat(p)));fs.writeFileSync('ids.json',JSON.stringify(ids));console.log(ids.map(x=>x.length))
for(const m of['260K','15M-q4_0']){const s=spm(gguf(`models/stories${m}.gguf`));const i=['Once upon a time','Lily and Tom went to the park','One day, a big dog'].map(x=>s.enc(x));fs.writeFileSync(`ids_${m}.json`,JSON.stringify(i));console.log(m,JSON.stringify(i),i.map(s.dec))}
````

</details>

<details><summary><code>ggufr.py</code>, 27 lines</summary>

````python
import struct,sys,collections
def read(path):
    f=open(path,'rb').read(80_000_000);p=8
    nt,nk=struct.unpack_from('<QQ',f,p);p+=16
    S={0:'B',1:'b',2:'H',3:'h',4:'I',5:'i',6:'f',7:'?',10:'Q',11:'q',12:'d'}
    def s():
        nonlocal p
        n,=struct.unpack_from('<Q',f,p);p+=8;r=f[p:p+n];p+=n;return r.decode('utf8','replace')
    def v(t):
        nonlocal p
        if t==8:return s()
        if t==9:
            et,n=struct.unpack_from('<IQ',f,p);p+=12;return [v(et) for _ in range(n)]
        r,=struct.unpack_from('<'+S[t],f,p);p+=struct.calcsize(S[t]);return r
    kv={}
    for _ in range(nk):
        k=s();t,=struct.unpack_from('<I',f,p);p+=4;kv[k]=v(t)
    T=[]
    for _ in range(nt):
        n=s();nd,=struct.unpack_from('<I',f,p);p+=4;d=struct.unpack_from('<%dQ'%nd,f,p);p+=8*nd;ty,off=struct.unpack_from('<IQ',f,p);p+=12;T.append((n,d,ty,off))
    al=kv.get('general.alignment',32);return kv,T,(p+al-1)//al*al
if __name__=='__main__':
    for x in sys.argv[1:]:
        kv,T,o=read(x);print(x,o,{k:(v if not isinstance(v,list) else f'[{len(v)}]') for k,v in kv.items() if 'template' not in k})
        for t in T:
            if t[0].startswith('blk.0.') or not t[0].startswith('blk'):print('  ',t)
        print(collections.Counter(t[2] for t in T))
````

</details>

<details><summary><code>hdr.py</code>, 9 lines</summary>

````python
import sys,collections
from ggufr import read
N={0:'F32',1:'F16',2:'Q4_0',3:'Q4_1',8:'Q8_0'}
for x in sys.argv[1:]:
    kv,T,o=read(x);print('\n##',x,'data_offset',o)
    print({k:(v if not isinstance(v,list) else f'[{len(v)}]') for k,v in kv.items() if 'template' not in k and k.split('.')[0] in('llama','tokenizer','general')})
    c=collections.Counter((N.get(t[2],t[2]),'norm' if 'norm' in t[0] else t[0].replace('.weight','').split('.')[-1]) for t in T);print(dict(c))
    for t in T:
        if t[0].startswith('blk.0.') or not t[0].startswith('blk'):print('  ',t[0],t[1],N.get(t[2],t[2]),t[3])
````

</details>

### Parity

<details><summary><code>det2.mjs</code>, 4 lines</summary>

````js
import fs from 'fs';import {engine} from './bl.mjs'
const [,,wasm,model,idsf,gen]=process.argv;const t0=performance.now();const E=engine(fs.readFileSync(wasm),fs.readFileSync(model),{slots:512});const load=performance.now()-t0
const P=JSON.parse(fs.readFileSync(idsf));let first=1,n=0;const S=[];for(const ids of P){const r=E.gen(ids,+gen,{flags:first?3:3});first=0;if(r.err)throw Error('err '+r.err);S.push(E.step(r.node).slice(0,16)+':'+E.all().slice(0,32));n+=ids.length+ +gen}
console.log((process.versions.bun?'bun/JSC':'node/V8'),wasm.split('/').pop(),model.split('/').pop(),JSON.stringify(E.cfg),'load ms',load.toFixed(0),'steps',n,'ms/step',((performance.now()-t0-load)/n).toFixed(2));console.log(S.join('\n'))
````

</details>

<details><summary><code>nat2.py</code>, 32 lines</summary>

````python
import ctypes as C,numpy as np,sys,json,os,time
d=C.CDLL(os.path.abspath(sys.argv[1]));P,S,U,Q=C.c_void_p,C.c_size_t,C.c_uint32,C.c_uint64;NONE=0xffffffff
def sig(f,r,*a):x=getattr(d,f);x.restype=r;x.argtypes=list(a)
I=C.c_int32
sig('bl_new',Q,U);sig('bl_append',I,Q,P,S);sig('bl_open',I,Q,U,P,S,P,S);sig('bl_config',I,Q,P,S,P,S);sig('bl_tok_sha',I,Q,P,S);sig('bl_begin',I,Q,P,S,U);sig('bl_eval',I,Q,U,P,S,U);sig('bl_choose',I,Q,U,Q,C.c_float);sig('bl_chain',I,Q,U,P,S);sig('bl_all',I,Q,P,S);sig('bl_logits',I,Q,P,S);sig('bl_logprob',C.c_double,Q,U);sig('bl_trim',I,Q,U);sig('bl_allocs',Q);sig('bl_poke',I,Q,Q,U);sig('bl_poke_scale',I,Q,U,U);sig('bl_tensor',I,Q,U,P,S);sig('bl_steer',I,Q,U,P,S);sig('bl_tap',I,Q,U,P,S);sig('bl_masked_argmax',I,Q,P,S);sig('bl_math',None,U,P,S,P,S);sig('bl_top8',I,Q,U,P,S,P,S);sig('bl_free',None,Q)
p=lambda a:a.ctypes.data_as(P)
class E:
    def __init__(s,path,slots=512):
        g=np.fromfile(path,np.uint8);st=d.bl_new(g.size);assert d.bl_append(st,p(g),g.size)==0;s.gs=np.zeros(32,np.uint8);o=np.zeros(1,np.uint64);r=d.bl_open(st,slots,p(s.gs),32,p(o),1);assert r==0,r;s.h=int(o[0]);c=np.zeros(8,np.uint32);s.cs=np.zeros(32,np.uint8);d.bl_config(s.h,p(c),8,p(s.cs),32);s.d,s.ff,s.L,s.H,s.KV,s.hd,s.V,s.ctx=map(int,c);s.ts=np.zeros(32,np.uint8);d.bl_tok_sha(s.h,p(s.ts),32)
    def begin(s,ids,seed=0,temp=0.,flags=1):
        b=np.frombuffer(bytes(32)+s.gs.tobytes()+s.ts.tobytes()+s.cs.tobytes()+np.uint64(seed).tobytes()+np.float32(temp).tobytes()+np.uint32(len(ids)).tobytes()+np.array(ids,np.uint32).tobytes(),np.uint8).copy();d.bl_begin(s.h,p(b),b.size,flags)
    def eval(s,par,toks,want=2):t=np.array(toks,np.uint32);return d.bl_eval(s.h,par,p(t),t.size,want)
    def choose(s,n,seed=0,temp=0.):return d.bl_choose(s.h,n,seed,temp)
    def chain(s,n):o=np.zeros((s.L+2)*32,np.uint8);d.bl_chain(s.h,n,p(o),o.size);return o
    def step(s,n):return s.chain(n)[-32:].tobytes().hex()
    def all(s):o=np.zeros(32,np.uint8);d.bl_all(s.h,p(o),32);return o.tobytes().hex()
    def logits(s):o=np.zeros(s.V,np.float32);d.bl_logits(s.h,p(o),s.V);return o
    def lp(s,t):return d.bl_logprob(s.h,t)
    def trim(s,k):d.bl_trim(s.h,k)
    def gen(s,ids,n,seed=0,temp=0.,flags=1,batch=1,want=2):
        s.begin(ids,seed,temp,flags);nd=NONE
        for i in range(0,len(ids),batch):
            c=ids[i:i+batch];nd=s.eval(nd,c,want if want==2 else int(i+len(c)==len(ids)))
            if nd<0:return nd,[]
        out=[]
        for _ in range(n):t=s.choose(nd,seed,temp);out.append(t);nd=s.eval(nd,[t],max(want,1))
        return nd,out
if __name__=='__main__':
    e=E(sys.argv[2]);n=0;t0=time.time()
    for ids in json.load(open(sys.argv[3])):
        nd,o=e.gen(ids,int(sys.argv[4]),flags=3);print(e.step(nd)[:16]+':'+e.all()[:32]);n+=len(ids)+int(sys.argv[4])
    print('native',sys.argv[1].split('/')[-1],sys.argv[2].split('/')[-1],'steps',n,'ms/step',round((time.time()-t0)/n*1e3,2))
````

</details>

<details><summary><code>soak.mjs</code>, 3 lines</summary>

````js
import fs from 'fs';import{engine}from'./bl.mjs';const[,,w,m,N,G]=process.argv;const E=engine(fs.readFileSync(w),fs.readFileSync(m),{slots:512});let s=20261226,n=0;const r=()=>(s=(Math.imul(s,1103515245)+12345)>>>0)>>>16;const H=[];const a=E.e.bl_allocs()
for(let k=0;k<+N;k++){const ids=[1,...Array.from({length:3+r()%6},()=>3+r()%(E.cfg.V-3))];const q=E.gen(ids,+G,{flags:3,seed:BigInt(k),temp:k%2?.8:0});if(q.err)throw Error(q.err);n+=ids.length+ +G;H.push(E.step(q.node)+E.all())}
fs.writeFileSync('par/soak_'+w.split('/').pop()+m.split('/').pop(),H.join('\n'));console.log(w,m,'runs',N,'steps',n,'floats',n*E.cfg.V,'heap allocs',Number(E.e.bl_allocs()-a))
````

</details>

<details><summary><code>soak.py</code>, 7 lines</summary>

````python
import sys,nat2 as N
_,dll,m,K,G=sys.argv;e=N.E(m,512);s=20261226;H=[]
def r():
    global s;s=(s*1103515245+12345)&0xffffffff;return s>>16
for k in range(int(K)):
    L=3+r()%6;ids=[1]+[3+r()%(e.V-3) for _ in range(L)];nd,_=e.gen(ids,int(G),seed=k,temp=.8 if k%2 else 0.,flags=3);assert nd>=0;H.append(e.step(nd)+e.all())
import os;open('par/soak_native'+os.path.basename(m),'w',newline='\n').write('\n'.join(H));print('native',m,K)
````

</details>

<details><summary><code>web/v2.html</code>, 5 lines</summary>

````html
<!doctype html><meta charset=utf8><title>v2</title><script type=module>
const src=`import {engine,NONE,hex} from '${location.origin}/bl.mjs';onmessage=async m=>{try{const t0=performance.now();const g=async f=>new Uint8Array(await(await fetch('${location.origin}/'+f)).arrayBuffer());const [w,mod,ids]=[await g(m.data.wasm),await g(m.data.model),JSON.parse(new TextDecoder().decode(await g(m.data.ids)))];const t1=performance.now();const E=engine(w,mod,{slots:256});const t2=performance.now();const S=[];let first,steps=0;for(const i of ids){const r=E.gen(i,1,{flags:1,batch:8,want:0});first??=performance.now();const q=E.gen(i,m.data.gen,{flags:3});if(q.err)throw Error(q.err);steps+=i.length+m.data.gen;S.push(E.all())}
const t3=performance.now();postMessage({hash:hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(S.join())))),first:S[0].slice(0,16),steps,fetch:t1-t0,open:t2-t1,firstTok:first-t0,msStep:(t3-first)/steps})}catch(e){postMessage({err:String(e.stack||e)})}}`
window.run=d=>new Promise(r=>{const w=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})),{type:'module'});w.onmessage=e=>r(e.data);w.onerror=e=>r({err:e.message});w.postMessage(d)})
</script>
````

</details>

<details><summary><code>br.mjs</code>, 5 lines</summary>

````js
import http from 'http';import fs from 'fs';import * as pw from 'playwright'
const srv=http.createServer((q,r)=>{const f='.'+(q.url=='/'?'/web/v2.html':q.url);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',f.endsWith('mjs')?'text/javascript':f.endsWith('html')?'text/html':'application/octet-stream');r.setHeader('access-control-allow-origin','*');fs.createReadStream(f).pipe(r)}).listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));const u=`http://127.0.0.1:${srv.address().port}/`
const [,,which,...sets]=process.argv;const T={chrome:['chromium',{channel:'chrome'}],edge:['chromium',{channel:'msedge'}],firefox:['firefox',{}],webkit:['webkit',{}]}[which];const b=await pw[T[0]].launch(T[1]);const p=await b.newPage();await p.goto(u);await p.waitForFunction('window.run')
for(const s of sets){const[model,ids,gen]=s.split(',');const r=await p.evaluate(d=>window.run(d),{wasm:'eng/out/simd.wasm',model:'models/'+model,ids,gen:+gen});console.log(which,b.version(),model,JSON.stringify(r,(k,v)=>typeof v=='number'?Math.round(v*100)/100:v))}
await b.close();srv.close()
````

</details>

<details><summary><code>web/tab.html</code>, 12 lines</summary>

````html
<!doctype html><meta charset=utf8><title>catch and fork, in a tab</title><script type=module>
// The tab replays a fork link made elsewhere, then plays liar and checker: flip one weight bit, publish, re-run, bisect.
const src=`import{engine,NONE}from'${location.origin}/bl.mjs';onmessage=async m=>{try{const O='${location.origin}/',g=async f=>new Uint8Array(await(await fetch(O+f)).arrayBuffer()),J=async f=>JSON.parse(new TextDecoder().decode(await g(f)))
const[w,mod,P,lk]=[await g('eng/out/simd.wasm'),await g('models/stories15M-q4_0.gguf'),await J('ids_15M-q4_0.json'),await J('link15.json')],E=engine(w,mod,{slots:256}),L=E.cfg.L,W=L+2,G=m.data.gen,ids=P[0]
const un=x=>Uint8Array.from(atob(x.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)),[,mid,body,hh]=lk.link.split('.'),a=[];{let x=0,k=1;for(const c of un(body)){x+=(c&127)*k;if(c<128){a.push(x);x=0;k=1}else k*=128}}const o={seed:a[0],temp:a[1],n:a[2],forks:Array.from({length:a[3]},(_,i)=>[a[4+2*i],a[5+2*i]]),ids:a.slice(4+2*a[3])},hx=b=>[...b].map(x=>x.toString(16).padStart(2,'0')).join('');if(hx(un(mid))!==hx(E.ggufSha.subarray(0,6)))throw Error('other model');const F=new Map(o.forks),T=o.temp/100,sd=BigInt(o.seed);E.begin(o.ids,{seed:sd,temp:T});let nd=NONE;for(let i=0;i<o.ids.length;i+=8)nd=E.eval(nd,o.ids.slice(i,i+8),i+8>=o.ids.length?1:0);for(let i=0;i<o.n;i++)nd=E.eval(nd,[F.has(i)?F.get(i):E.choose(nd,sd,T)],1);const link=E.step(nd).startsWith(hx(un(hh)))
const run=toks=>{E.begin(ids);let nd=NONE;const c=[],out=[];for(let i=0;i<ids.length+G;i++){const t=toks?toks[i]:i<ids.length?ids[i]:E.choose(nd);out.push(t);nd=E.eval(nd,[t],2);c.push(E.chain(nd))}return{c,out}}
const eq=(a,b,i)=>{const x=a[(i/W)|0],y=b[(i/W)|0],k=i%W*32;for(let j=0;j<32;j++)if(x[k+j]!==y[k+j])return false;return true}
const find=(a,b)=>{let lo=0,hi=a.length*W-1,q=1;if(eq(a,b,hi))return null;while(lo<hi){const m=(lo+hi)>>1;q++;if(eq(a,b,m))lo=m+1;else hi=m}return{k:lo%W,q}}
let s=5;const rnd=n=>Number((s=(Math.imul(s,1664525)+1013904223)>>>0)%n);const H=run();let caught=0,same=0,layer=0,q=0,ms=0;for(let i=0;i<m.data.trials;i++){const l=rnd(L),t=E.tensor(3+l*9+2+rnd(7)),at=t.at+rnd(t.rows*t.cols>>5)*18+2+rnd(16),bit=rnd(2)?1:16;E.poke(at,bit);const X=run();E.poke(at,bit);const a=performance.now(),d=find(X.c,run(X.out).c);ms+=performance.now()-a;if(X.out.join()==H.out.join())same++;if(d){caught++;layer+=d.k-1==l;q=Math.max(q,d.q)}}
postMessage({link,trials:m.data.trials,caught,same,layer,q,auditMs:Math.round(ms/m.data.trials)})}catch(e){postMessage({err:String(e.stack||e)})}}`
window.run=d=>new Promise(r=>{const w=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})),{type:'module'});w.onmessage=e=>r(e.data);w.onerror=e=>r({err:e.message});w.postMessage(d)})
</script>
````

</details>

<details><summary><code>tab.mjs</code>, 5 lines</summary>

````js
import http from 'http';import fs from 'fs';import * as pw from 'playwright'
const srv=http.createServer((q,r)=>{const f='.'+(q.url=='/'?'/web/tab.html':q.url);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',f.endsWith('mjs')?'text/javascript':f.endsWith('html')?'text/html':'application/octet-stream');r.setHeader('access-control-allow-origin','*');fs.createReadStream(f).pipe(r)}).listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));const u=`http://127.0.0.1:${srv.address().port}/`
const [,,which,...sets]=process.argv;const T={chrome:['chromium',{channel:'chrome'}],edge:['chromium',{channel:'msedge'}],firefox:['firefox',{}],webkit:['webkit',{}]}[which];const b=await pw[T[0]].launch(T[1]);const p=await b.newPage();await p.goto(u);await p.waitForFunction('window.run')
console.log(which,b.version(),JSON.stringify(await p.evaluate(d=>window.run(d),{gen:40,trials:+sets[0]})))
await b.close();srv.close()
````

</details>

<details><summary><code>wd.mjs</code>, 7 lines</summary>

````js
// Same page, same worker, driven over plain W3C WebDriver. Usage: node wd.mjs http://127.0.0.1:4444 safari model,ids,gen ...
import http from 'http';import fs from 'fs'
const [,,wd,name,...sets]=process.argv;const srv=http.createServer((q,r)=>{const f='.'+(q.url=='/'?'/web/v2.html':q.url);if(!fs.existsSync(f)){r.statusCode=404;return r.end()}r.setHeader('content-type',f.endsWith('mjs')?'text/javascript':f.endsWith('html')?'text/html':'application/octet-stream');r.setHeader('access-control-allow-origin','*');fs.createReadStream(f).pipe(r)}).listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r))
const go=async(m,p,b)=>{const r=await fetch(wd+p,{method:m,headers:{'content-type':'application/json'},body:b&&JSON.stringify(b)});const j=await r.json();if(!r.ok)throw Error(JSON.stringify(j.value).slice(0,300));return j.value}
const s=await go('POST','/session',{capabilities:{alwaysMatch:{browserName:name,...(name=='chrome'?{'goog:chromeOptions':{args:['--headless=new']}}:{})}}}),S='/session/'+s.sessionId;let out={}
try{await go('POST',S+'/timeouts',{script:600000});await go('POST',S+'/url',{url:`http://127.0.0.1:${srv.address().port}/`})
for(const x of sets){const[model,ids,gen]=x.split(',');const r=await go('POST',S+'/execute/async',{script:'const d=arguments[0],cb=arguments[1];(function w(){window.run?window.run(d).then(cb):setTimeout(w,50)})()',args:[{wasm:'eng/out/simd.wasm',model:'models/'+model,ids,gen:+gen}]});out[model]=r;console.log(s.capabilities.browserName,s.capabilities.browserVersion,model,r.hash??r.err,r.steps)}}finally{await go('DELETE',S).catch(()=>{});srv.close()}
````

</details>

<details><summary><code>arm2.py</code>, 64 lines</summary>

````python
# Runs the native ARM64 build in Unicorn (QEMU core) and compares step hashes with the x86-64 DLL.
import sys,json,time,struct,numpy as np
from elftools.elf.elffile import ELFFile
from unicorn import *; from unicorn.arm64_const import *
import importlib; model,idsf,gen,budget=sys.argv[1],sys.argv[2],int(sys.argv[3]),float(sys.argv[4]);sys.argv[1:]=['eng/out/native.dll'];N=importlib.import_module('nat2')
uc=Uc(UC_ARCH_ARM64,UC_MODE_ARM);uc.ctl_set_cpu_model(UC_CPU_ARM64_MAX);B=0x10000000;e=ELFFile(open('eng/out/arm.so','rb'));uc.mem_map(B,0x200000);uc.mem_map(0x20000000,0x100000);uc.mem_map(0x30000000,0x100000);STUB=0x31000000;uc.mem_map(STUB,0x100000);TLS=0x20000000
HB=0x100000000;HS=0x30000000;raw=np.zeros(HS+4096,np.uint8);off=(-raw.ctypes.data)&4095;H=raw[off:off+HS];uc.mem_map_ptr(HB,HS,UC_PROT_ALL,H.ctypes.data);top=[HB+4096];sz={}
def mal(n,al=64):p=(top[0]+al-1)//al*al;top[0]=p+max(n,1);sz[p]=n;assert top[0]<HB+HS,'heap';return p
for s in e.iter_segments():
    if s['p_type']=='PT_LOAD':uc.mem_write(B+s['p_vaddr'],s.data())
    if s['p_type']=='PT_TLS':uc.mem_write(TLS+0x100,s.data())
ds=e.get_section_by_name('.dynsym');names={};uc.mem_write(STUB,bytes.fromhex('000440f9c0035fd6'))
def stub(n):
    if n not in names:a=STUB+(len(names)+1)*16;uc.mem_write(a,bytes.fromhex('c0035fd6'));names[n]=a
    return names[n]
for sec in e.iter_sections():
    if sec['sh_type']!='SHT_RELA':continue
    for r in sec.iter_relocations():
        t,o,a=r['r_info_type'],B+r['r_offset'],r['r_addend'];sy=ds.get_symbol(r['r_info_sym']) if r['r_info_sym'] else None;w=lambda v,o=o:uc.mem_write(o,struct.pack('<Q',v&(1<<64)-1))
        if t==1027:w(B+a)
        elif t==1031:w(STUB);w(0x100+a+(sy['st_value'] if sy else 0),o+8)
        elif t in(257,1025,1026):w(B+sy['st_value']+a if sy['st_shndx']!='SHN_UNDEF' else stub(sy.name))
        else:raise SystemExit(f'reloc {t}')
inv={v:k for k,v in names.items()};called={}
def hook(u,ad,_s,_):
    k=inv.get(ad)
    if not k:return
    called[k]=called.get(k,0)+1;x=[u.reg_read(UC_ARM64_REG_X0+i) for i in range(4)];r=0
    if k=='malloc':r=mal(x[0])
    elif k=='calloc':r=mal(x[0]*x[1]);H[r-HB:r-HB+x[0]*x[1]]=0
    elif k=='realloc':r=mal(x[1]);m=min(sz.get(x[0],0),x[1]);H[r-HB:r-HB+m]=H[x[0]-HB:x[0]-HB+m].copy() if m else 0
    elif k=='posix_memalign':u.mem_write(x[0],struct.pack('<Q',mal(x[2],max(x[1],64))))
    elif k=='mmap':r=mal(x[1],4096)
    elif k=='memset':u.mem_write(x[0],bytes([x[1]&255])*x[2]);r=x[0]
    elif k in('memcpy','memmove'):u.mem_write(x[0],bytes(u.mem_read(x[1],x[2])));r=x[0]
    elif k=='strlen':
        while u.mem_read(x[0]+r,1)[0]:r+=1
    elif k=='memchr':b=bytes(u.mem_read(x[0],x[2])).find(bytes([x[1]&255]));r=x[0]+b if b>=0 else 0
    elif k=='getpagesize':r=4096
    elif k=='pthread_self':r=1
    elif k in('_exit','_longjmp'):raise SystemExit('guest '+k)
    u.reg_write(UC_ARM64_REG_X0,r)
uc.hook_add(UC_HOOK_CODE,hook,begin=STUB+16,end=STUB+0xefff);uc.reg_write(UC_ARM64_REG_CPACR_EL1,3<<20);uc.reg_write(UC_ARM64_REG_TPIDR_EL0,TLS);RET=STUB+0xff000;S0=0x300f0000
sym={s.name:B+s['st_value'] for s in ds.iter_symbols() if s['st_value']}
def go(f):
    try:uc.emu_start(sym[f],RET)
    except UcError as x:pc=uc.reg_read(UC_ARM64_REG_PC);raise SystemExit(f'{f}: {x} pc {pc-B:#x} insn {bytes(uc.mem_read(pc-4,8)).hex()}')
def call(f,*a,fl=None):
    for i in range(8):uc.reg_write(UC_ARM64_REG_X0+i,a[i]&(1<<64)-1 if i<len(a) else 0)
    if fl is not None:uc.reg_write(UC_ARM64_REG_S0,struct.unpack('<I',struct.pack('<f',fl))[0])
    uc.reg_write(UC_ARM64_REG_SP,S0);uc.reg_write(UC_ARM64_REG_X30,RET);go(f);r=uc.reg_read(UC_ARM64_REG_X0);return r
i32=lambda r:(r&0xffffffff)-(1<<32 if r&0x80000000 else 0)
g=open(model,'rb').read();S=mal(1<<20);G=mal(len(g));H[G-HB:G-HB+len(g)]=np.frombuffer(g,np.uint8);put=lambda b,p=S:uc.mem_write(p,bytes(b));get=lambda n,p=S:bytes(uc.mem_read(p,n))
t0=time.time();st=call('bl_new',len(g));assert i32(call('bl_append',st,G,len(g)))==0;rc=i32(call('bl_open',st,256,S,32,S+64,1));assert rc==0,rc
gs=get(32);h=struct.unpack('<Q',get(8,S+64))[0];call('bl_config',h,S+128,8,S,32);cs=get(32);call('bl_tok_sha',h,S,32);ts=get(32);X=N.E(model,256);assert (gs,cs,ts)==(X.gs.tobytes(),X.cs.tobytes(),X.ts.tobytes())
topen=time.time()-t0;same=tot=0;bud=time.time()+budget;W=(X.L+2)*32
for ids in json.load(open(idsf)):
    cm=bytes(32)+gs+ts+cs+bytes(12)+struct.pack('<I%dI'%len(ids),len(ids),*ids);put(cm);call('bl_begin',h,S,len(cm),3);X.begin(ids,flags=3);nd=N.NONE;nx=N.NONE
    for k in range(len(ids)+gen):
        if time.time()>bud:break
        t=ids[k] if k<len(ids) else i32(call('bl_choose',h,nd,0,fl=0.0));t2=ids[k] if k<len(ids) else X.choose(nx);assert t==t2
        put(struct.pack('<I',t));nd=i32(call('bl_eval',h,nd,S,1,2));nx=X.eval(nx,[t]);call('bl_chain',h,nd,S,W);same+=get(W)==X.chain(nx).tobytes();tot+=1
    call('bl_all',h,S,32);print(' all-logits arm64',get(32).hex()[:32],'x86',X.all()[:32],flush=True)
print('ARM64(emulated)',model.split('/')[-1],'steps',tot,'step+layer hashes identical',same,'| open s',round(topen,1),'run s',round(time.time()-t0-topen,1),'libc stubs',{k:v for k,v in called.items()})
````

</details>

<details><summary><code>comb.py</code>, 5 lines</summary>

````python
# The browsers' combined hash, computed natively: SHA-256 over the comma-joined all-logits hashes.
import sys,json,hashlib;m,f,g=sys.argv[1:4];sys.argv[1:]=['eng/out/native.dll'];import nat2 as N
e=N.E(m,512);S=[]
for ids in json.load(open(f)):e.gen(ids,int(g),flags=3);S.append(e.all())
print(m.split('/')[-1],hashlib.sha256(','.join(S).encode()).hexdigest())
````

</details>

<details><summary><code>hashes.mjs</code>, 3 lines</summary>

````js
// Positive control for the file check: the hashes Blood computes in WASM are the real ones, and an edited file fails to match.
import fs from 'fs';import crypto from 'crypto';import{engine,hex}from'./bl.mjs';const W=fs.readFileSync('eng/out/simd.wasm'),sha=b=>crypto.createHash('sha256').update(b).digest('hex')
for(const m of['stories260K','stories15M-q4_0','smol135-q4','smol135-q8']){const f=fs.readFileSync(`models/${m}.gguf`),E=engine(W,f,{slots:32}),want=sha(f);const g=Buffer.from(f);const at=g.length-1000;g[at]^=1;const E2=engine(W,g,{slots:32});console.log(m,'Blood sha256 = OpenSSL sha256',hex(E.ggufSha)===want,'| one edited bit: Blood hash changes',hex(E2.ggufSha)!==want,'and still equals OpenSSL',hex(E2.ggufSha)===sha(g))}
````

</details>

<details><summary><code>robust.py</code>, 13 lines</summary>

````python
# Bad inputs must give the same error code and leave the same state on every target. Prints one digest per block.
import sys,hashlib,numpy as np;sys.argv[1:]=['eng/out/native.dll'];import nat2 as N;p=N.p
x=np.concatenate([np.array([0,-0.,1,-1,88,88.8,89,-87.3,-87.4,-88,-103.9,-104,-150,1e-40,-1e-40,1e-45,3.4e38,-3.4e38,np.inf,-np.inf,np.nan],np.float32),np.random.default_rng(5).uniform(-110,95,200000).astype(np.float32),np.random.default_rng(6).integers(0,2**32,200000,dtype=np.uint32).view(np.float32)]);x.tofile('edge.bin')
def canon(o):o=o.copy();o[np.isnan(o)]=np.nan;return hashlib.sha256(np.where(np.isnan(o),np.uint32(0x7fc00000),o.view(np.uint32)).astype(np.uint32).tobytes()).hexdigest()[:16]
for k,n in enumerate(['f32.exp','f32.ln','f64.exp','f64.sin','f64.cos','sqrt','half']):o=np.zeros(x.size,np.float32);N.d.bl_math(k,p(x),x.size,p(o),x.size);print('math',n,canon(o))
h=np.arange(65536,dtype=np.uint32).view(np.float32).copy();o=np.zeros(65536,np.float32);N.d.bl_math(6,p(h),65536,p(o),65536);r=np.arange(65536,dtype=np.uint16).view(np.float16).astype(np.float32);ok=(o.view(np.uint32)==r.view(np.uint32))|(np.isnan(o)&np.isnan(r));print('half decode vs numpy, all 65536:',int(ok.sum()))
E_=N.E('models/stories15M-q4_0.gguf',64);ids=[1,9038,2501,263,931];nd,_=E_.gen(ids,3);good=E_.step(nd)
for nm,b in [('NaN',0x7fc00000),('-NaN payload',0xffc12345),('+Inf',0x7f800000),('-Inf',0xff800000),('1e38',0x7e967699)]:
    old=N.d.bl_poke_scale(E_.h,162000*2+1234,b);r=E_.gen(ids,3)[0];N.d.bl_poke_scale(E_.h,162000*2+1234,old&0xffffffff);r2,_=E_.gen(ids,3);print('scale',nm,'-> eval code',r,'| recovers to same chain',E_.step(r2)==good)
g=np.fromfile('models/stories260K.gguf',np.uint8)
def tr(b):st=N.d.bl_new(b.size);N.d.bl_append(st,p(b),b.size);s=np.zeros(32,np.uint8);o=np.zeros(1,np.uint64);return N.d.bl_open(st,16,p(s),32,p(o),1)
print('open codes: truncated',tr(g[:300000].copy()),'bad magic',tr(np.zeros(4096,np.uint8)),'empty',tr(g[:0].copy()));z=E_
z.begin(ids);print('eval codes: token out of range',z.eval(N.NONE,[999999]),'bad parent',z.eval(5,[1]),'9 tokens',z.eval(N.NONE,[1]*9),'bad handle',N.d.bl_eval(12345,0,p(x),1,0))
````

</details>

<details><summary><code>robust.mjs</code>, 7 lines</summary>

````js
import fs from 'fs';import crypto from 'crypto';import {engine,boot,NONE} from './bl.mjs';const w=fs.readFileSync(process.argv[2]);const e=boot(w);const b=fs.readFileSync('edge.bin'),n=b.length/4;const P=e.blood_alloc(n*8,16)>>>0;const O=P+n*4;new Uint8Array(e.memory.buffer).set(b,P)
const canon=(p,n)=>{const F=new Float32Array(e.memory.buffer.slice(p,p+n*4)),U=new Uint32Array(F.buffer.slice(0));for(let i=0;i<n;i++)if(F[i]!==F[i])U[i]=0x7fc00000;return crypto.createHash('sha256').update(new Uint8Array(U.buffer)).digest('hex').slice(0,16)}
;['f32.exp','f32.ln','f64.exp','f64.sin','f64.cos','sqrt','half'].forEach((k,i)=>{e.bl_math(i,P,n,O,n);console.log('math',k,canon(O,n))})
const E=engine(w,fs.readFileSync('models/stories15M-q4_0.gguf'),{slots:64}),ids=[1,9038,2501,263,931];let r=E.gen(ids,3);const good=E.step(r.node)
for(const[nm,b]of[['NaN',0x7fc00000],['-NaN payload',0xffc12345],['+Inf',0x7f800000],['-Inf',0xff800000],['1e38',0x7e967699]]){const old=E.e.bl_poke_scale(E.h,162000*2+1234,b);const c=E.gen(ids,3);E.e.bl_poke_scale(E.h,162000*2+1234,old);const d=E.gen(ids,3);console.log('scale',nm,'-> eval code',c.err??c.node,'| recovers to same chain',E.step(d.node)===good)}
const g=fs.readFileSync('models/stories260K.gguf');const tr=x=>{const e=E.e,s=E.s,st=e.bl_new(x.length);E.U8().set(x,s);e.bl_append(st,s,x.length);return e.bl_open(st,16,s,32,s+64,1)};console.log('open codes: truncated',tr(g.subarray(0,300000)),'bad magic',tr(new Uint8Array(4096)),'empty',tr(g.subarray(0,0)))
E.begin(ids);console.log('eval codes: token out of range',E.eval(NONE,[999999]),'bad parent',E.eval(5,[1]),'9 tokens',E.eval(NONE,Array(9).fill(1)),'bad handle',E.e.bl_eval(12345n,0,E.s,1,0))
````

</details>

<details><summary><code>pre.mjs</code>, 8 lines</summary>

````js
// Batched prefill gate: same step hashes AND same per-layer hashes for every batch size.
import fs from 'fs';import {engine,NONE,hex} from './bl.mjs';const [,,model,idsf,reps='3']=process.argv;const E=engine(fs.readFileSync('eng/out/simd.wasm'),fs.readFileSync(model),{slots:512})
let P=JSON.parse(fs.readFileSync(idsf));if(P[0].length<100&&E.cfg.ctx>1000)P.push(P.flat().concat(P.flat()).slice(0,200));const ref=[];const row={}
const med=a=>a.sort((x,y)=>x-y)[a.length>>1]
for(const want of[2,0])for(const b of[1,2,3,5,8]){let al=0,bad=0,steps=0;const t=[];for(let r=0;r<+reps;r++)P.forEach((ids,k)=>{const a0=E.e.bl_allocs();E.begin(ids,{flags:1});const t0=performance.now();let nd=NONE;for(let i=0;i<ids.length;i+=b){const c=ids.slice(i,i+b);nd=E.eval(nd,c,want?2:i+c.length==ids.length?1:0)}t.push(ids.length/(performance.now()-t0)*1e3);if(E.e.bl_allocs()!==a0)al+=Number(E.e.bl_allocs()-a0);if(r==0)for(let n=0;n<ids.length;n++){steps++;const h=hex(E.chain(n));const key=want+':'+k+':'+n;if(b==1)ref[key]=h;else if(ref[key]!==h)bad++}})
console.log(model.split('/').pop(),want?'logits every step':'logits last only','batch',b,'tok/s median',med(t).toFixed(1),'| steps',steps,'mismatches vs batch 1:',bad,'heap allocs',al)}
// receipt overhead and allocations in decode
for(const f of[0,1,0,1]){const ids=P[0];const a0=E.e.bl_allocs();E.begin(ids,{flags:f});let nd=NONE;for(let i=0;i<ids.length;i+=8)nd=E.eval(nd,ids.slice(i,i+8),1);const t=[];for(let i=0;i<60;i++){const x=E.choose(nd);const t0=performance.now();nd=E.eval(nd,[x],1);t.push(performance.now()-t0)}const m=med(t);console.log('decode, receipts',f?'on ':'off','median ms',m.toFixed(2),'tok/s',(1e3/m).toFixed(1),'heap allocs',Number(E.e.bl_allocs()-a0))}
````

</details>

<details><summary><code>spd.mjs</code>, 2 lines</summary>

````js
import fs from 'fs';import{engine,NONE}from'./bl.mjs';const[,,w,m,idf]=process.argv;const E=engine(fs.readFileSync(w),fs.readFileSync(m),{slots:512}),P=JSON.parse(fs.readFileSync(idf));const med=a=>a.sort((x,y)=>x-y)[a.length>>1],o=[]
for(const f of[0,1]){const t=[];for(const ids of P){E.begin(ids,{flags:f});let nd=NONE;for(let i=0;i<ids.length;i+=8)nd=E.eval(nd,ids.slice(i,i+8),i+8>=ids.length?1:0);for(let i=0;i<50;i++){const x=E.choose(nd);const a=performance.now();nd=E.eval(nd,[x],1);t.push(performance.now()-a)}}o.push((1e3/med(t)).toFixed(1))}console.log(w.split('/').pop(),m.split('/').pop(),'tok/s receipts off',o[0],'on',o[1])
````

</details>

### Lies, forks and links

<details><summary><code>tamper2.mjs</code>, 23 lines</summary>

````js
// Lies, detection and bisection. The liar publishes tokens + hash chain and CLAIMS the honest file hash.
import fs from 'fs';import {engine,NONE,hex} from './bl.mjs'
const [,,model,idsf,gen,trials,alt]=process.argv;const W=fs.readFileSync('eng/out/simd.wasm'),g=fs.readFileSync(model);const E=engine(W,g,{slots:256});const L=E.cfg.L,WB=(L+2)*32,ids=JSON.parse(fs.readFileSync(idsf))[0];const G=+gen
let s=99;const rnd=n=>Number((s=(Math.imul(s,1664525)+1013904223)>>>0)%n)
const stage=k=>k==0?'token':k<=L?'layer '+(k-1):'logits'
const trace=(X,toks,claim)=>{X.begin(ids,{claim});let nd=NONE;const c=[];for(const t of toks){nd=X.eval(nd,[t],2);c.push(X.chain(nd))}return c}
const answer=X=>{const r=X.gen(ids,G);return r.out}
const eq=(a,b,i)=>{const t=(i/(L+2))|0,k=i%(L+2);return Buffer.compare(a[t].subarray(k*32,k*32+32),b[t].subarray(k*32,k*32+32))==0}
function bisect(a,b){const n=a.length*(L+2);if(eq(a,b,n-1))return null;let lo=0,hi=n-1,q=1;while(lo<hi){const m=(lo+hi)>>1;q++;if(eq(a,b,m))lo=m+1;else hi=m}return{step:(lo/(L+2))|0,k:lo%(L+2),q}}
const honest=answer(E);const base=trace(E,[...ids,...honest]);let caught=0,same=0,loc=0,silentSame=0,maxq=0,wrongTok=0;const steps=[];const N=base.length*(L+2)
const bb={2:18,3:20,8:34};const ex=[]
for(let i=0;i<+trials;i++){const l=rnd(L),w=2+rnd(7),t=E.tensor(3+l*9+w);const nb=t.rows*t.cols>>5,b=rnd(nb),hd=t.ty==3?4:2;const at=t.ty==0?t.at+rnd(t.rows*t.cols)*4+rnd(3):t.at+b*bb[t.ty]+hd+rnd(bb[t.ty]-hd);const bit=t.ty==0?1<<rnd(8):t.ty==8?1:rnd(2)?1:16
 E.poke(at,bit);const lie=answer(E);const claim=trace(E,[...ids,...lie]);E.poke(at,bit);const txt=lie.join()==honest.join();if(txt)same++
 const ref=txt?base:trace(E,[...ids,...lie]);const d=bisect(claim,ref);if(d){caught++;if(txt)silentSame++;maxq=Math.max(maxq,d.q);if(d.k-1==l)loc++;steps.push(d.step);if(ex.length<2&&txt)ex.push(`flip in layer ${l} -> found step ${d.step} ${stage(d.k)} in ${d.q} comparisons, text unchanged`)}}
console.log(model.split('/').pop(),'trace',base.length,'steps x',L+2,'links =',N,'| one-bit flips',trials,'| chain caught',caught,'| text unchanged',same,'of which chain caught',silentSame,'| blamed the right layer',loc,'/',caught,'| max comparisons',maxq,'(ceil(log2 N)+1 =',Math.ceil(Math.log2(N))+1+')');console.log(' ',ex.join('\n  '))
// file commitment closes the rest: any flipped byte changes the file hash
{let c=0;const F=100;const crypto=await import('crypto');const h0=hex(E.ggufSha);const k=Buffer.from(g);for(let i=0;i<(g.length>5e7?8:F);i++){const at=rnd(g.length);k[at]^=1;if(crypto.createHash('sha256').update(k).digest('hex')!==h0)c++;k[at]^=1}console.log('  file hash caught',c,'of',g.length>5e7?8:F,'random one-bit file edits')}
// forced word: the chain is self-consistent, so the sampler check must catch it
{const at=5;E.gen(ids,at);const t2=[...honest];const nodes=E.gen(ids,at).node;t2[at]=E.top8(nodes)[1][0];E.begin(ids);let nd=NONE;ids.forEach(t=>nd=E.eval(nd,[t],2));let bad=-1;for(let i=0;i<=at;i++){if(E.choose(nd)!==t2[i]){bad=i;break}nd=E.eval(nd,[t2[i]],2)}console.log('  forced runner-up at word',at,'-> sampler check flags word',bad)}
// prompt edit
{const p=[...ids];p[p.length>>1]^=1;const c=trace(E,[...p,...honest]);const r=trace(E,[...ids,...honest]);const d=bisect(c,r);console.log('  prompt token',p.length>>1,'edited -> step',d.step,stage(d.k),d.q,'comparisons')}
if(alt){const A=engine(W,fs.readFileSync(alt),{slots:256});const lie=answer(A);const c=trace(A,[...ids,...lie],{gguf:E.ggufSha});const r=trace(E,[...ids,...lie]);const d=bisect(c,r);console.log('  model swap',alt.split('/').pop(),'sold as',model.split('/').pop(),'-> step',d.step,stage(d.k),d.q,'comparisons | text same',lie.join()==honest.join())}
{const t0=performance.now();trace(E,[...ids,...honest]);console.log('  full audit',base.length,'steps',(performance.now()-t0).toFixed(0),'ms')}
````

</details>

<details><summary><code>tamper3.mjs</code>, 10 lines</summary>

````js
// Sabotage in the middle of an answer: one weight bit flips just before word k, stays flipped, and the liar carries on. Can the search name word k AND the layer?
import fs from 'fs';import{engine,NONE}from'./bl.mjs';const[,,model,idsf,gen,trials]=process.argv;const E=engine(fs.readFileSync('eng/out/simd.wasm'),fs.readFileSync(model),{slots:256}),ids=JSON.parse(fs.readFileSync(idsf))[0],G=+gen,L=E.cfg.L,W=L+2
let s=7;const rnd=n=>Number((s=(Math.imul(s,1664525)+1013904223)>>>0)%n);const bb={2:18,3:20,8:34}
const run=(toks,k=-1,at=0,bit=0)=>{E.begin(ids);let nd=NONE;const c=[],out=[];const N=ids.length+G;for(let i=0;i<N;i++){if(i==k)E.poke(at,bit);const t=toks?toks[i]:i<ids.length?ids[i]:E.choose(nd);out.push(t);nd=E.eval(nd,[t],2);c.push(E.chain(nd))}if(k>=0)E.poke(at,bit);return{c,out}}
const eq=(a,b,i)=>{const t=(i/W)|0,k=i%W;return Buffer.compare(a[t].subarray(k*32,k*32+32),b[t].subarray(k*32,k*32+32))==0}
const find=(a,b)=>{const n=a.length*W;if(eq(a,b,n-1))return null;let lo=0,hi=n-1,q=1;while(lo<hi){const m=(lo+hi)>>1;q++;if(eq(a,b,m))lo=m+1;else hi=m}return{step:(lo/W)|0,k:lo%W,q}}
const H=run();let caught=0,silent=0,word=0,layer=0,both=0,same=0,q=0,late=[]
for(let i=0;i<+trials;i++){const l=rnd(L),w=2+rnd(7),t=E.tensor(3+l*9+w),b=rnd(t.rows*t.cols>>5),hd=t.ty==3?4:2,at=t.at+b*bb[t.ty]+hd+rnd(bb[t.ty]-hd),k=ids.length+rnd(G-1),bit=t.ty==8?1:rnd(2)?1:16
 const X=run(null,k,at,bit);const eqt=X.out.join()==H.out.join();if(eqt)same++;const d=find(X.c,run(X.out).c);if(d){caught++;if(eqt)silent++;q=Math.max(q,d.q);const a=d.step==k,z=d.k-1==l;word+=a;layer+=z;both+=a&&z;if(!a)late.push(d.step-k)}}
console.log(model.split('/').pop(),'trials',trials,'caught',caught,'text unchanged',same,'caught with text unchanged',silent,'exact word',word,'exact layer',layer,'both',both,'max comparisons',q,'found later by (steps)',JSON.stringify(late))
````

</details>

<details><summary><code>fork2.mjs</code>, 5 lines</summary>

````js
import fs from 'fs';import {engine,NONE} from './bl.mjs';const W=fs.readFileSync('eng/out/simd.wasm')
for(const[m,i]of[['stories260K.gguf','ids_260K.json'],['stories15M-q4_0.gguf','ids_15M-q4_0.json'],['smol135-q4.gguf','ids.json']]){const E=engine(W,fs.readFileSync('models/'+m),{slots:512}),F=engine(W,fs.readFileSync('models/'+m),{slots:512});const ids=JSON.parse(fs.readFileSync(i))[0];const r=E.gen(ids,20);let ok=0,n=0;const t=[],tk=[];
 for(const at of[3,9,15])for(const k of[1,4,7]){const a=performance.now();const alt=E.top8(r.nodes[at])[k][0];tk.push(performance.now()-a);const b=performance.now();let nd=E.eval(r.nodes[at],[alt],2);t.push(performance.now()-b);const toks=[...ids,...r.out.slice(0,at),alt];for(let j=0;j<4;j++){const x=E.choose(nd);toks.push(x);nd=E.eval(nd,[x],2)}
  F.begin(ids);let q=NONE;for(const x of toks)q=F.eval(q,[x],2);n++;if(F.step(q)===E.step(nd))ok++}
 const med=a=>a.sort((x,y)=>x-y)[a.length>>1];console.log(m,'forks equal to a fresh linear run',ok+'/'+n,'| read top-8 of an old word',(med(tk)*1e3).toFixed(0)+' us','| first token of the new branch',med(t).toFixed(2)+' ms','| KV bytes per token',E.cfg.L*E.cfg.KV*E.cfg.hd*8)}
````

</details>

<details><summary><code>link.mjs</code>, 16 lines</summary>

````js
// A fork link: make a sampled run, fork it twice, pack it in a URL, replay it from the URL alone in another build.
import fs from 'fs';import{engine,NONE,hex}from'./bl.mjs';import{gguf,toks,chat}from'./lib.mjs';import{spm}from'./spm.mjs'
const SM=process.argv[2]!='15M',mf=SM?'models/smol135-q4.gguf':'models/stories15M-q4_0.gguf',raw=fs.readFileSync(mf),g=gguf(mf),t=SM?toks(g):spm(g);const mk=w=>engine(fs.readFileSync(w),raw,{slots:512})
const b64=b=>Buffer.from(b).toString('base64url')
// play(): prompt, seed, temp, forks [[position in the answer, token]], n tokens -> every step hash
const play=(E,o)=>{E.begin(o.ids,{seed:o.seed,temp:o.temp/100});let nd=NONE;for(let i=0;i<o.ids.length;i+=8)nd=E.eval(nd,o.ids.slice(i,i+8),i+8>=o.ids.length?1:0);const out=[],F=new Map(o.forks),nodes=[nd];for(let i=0;i<o.n;i++){const k=F.has(i)?F.get(i):E.choose(nd,o.seed,o.temp/100);out.push(k);nd=E.eval(nd,[k],1);if(nd<0)throw Error('eval '+nd);nodes.push(nd)}return{out,h:E.step(nd),nodes}}
const varint=a=>{const o=[];for(let x of a){while(x>127){o.push(x&127|128);x=Math.floor(x/128)}o.push(x)}return o},unv=b=>{const o=[];let x=0,s=1;for(const c of b){x+=(c&127)*s;if(c<128){o.push(x);x=0;s=1}else s*=128}return o}
const pack=(o,h,ggufSha)=>'#w1.'+b64(ggufSha.subarray(0,6))+'.'+b64(varint([Number(o.seed),o.temp,o.n,o.forks.length,...o.forks.flat(),...o.ids]))+'.'+b64(Buffer.from(h,'hex').subarray(0,16))
const unpack=s=>{const[,m,p,h]=s.split('.');const a=unv(Buffer.from(p,'base64url'));const k=a[3];return{o:{seed:BigInt(a[0]),temp:a[1],n:a[2],forks:Array.from({length:k},(_,i)=>[a[4+2*i],a[5+2*i]]),ids:a.slice(4+2*k)},h:Buffer.from(h,'base64url').toString('hex'),m}}
const A=mk('eng/out/simd.wasm'),ids=SM?t.enc(chat('Write a short story about a dragon.')):t.enc('Once upon a time');const base={ids,seed:20261226n,temp:80,n:40,forks:[]};const r0=play(A,base)
const alt=(o,i)=>{const r=play(A,o);return A.top8(r.nodes[i]).map(x=>x[0]).find(k=>k!=r.out[i]&&k>16)}
const f1={...base,forks:[[6,alt(base,6)]]},f2={...f1,forks:[...f1.forks,[18,alt(f1,18)]]},r2=play(A,f2);const L=pack(f2,r2.h,A.ggufSha)
console.log('base :',JSON.stringify(t.dec(r0.out)));console.log('fork2:',JSON.stringify(t.dec(r2.out)));console.log('link',L.length,'characters:',L)
fs.writeFileSync('link.json',JSON.stringify({mf,link:L,o:{...f2,seed:Number(f2.seed)},out:r2.out,h:r2.h}))
for(const w of['simd_z','scalar']){const u=unpack(L),q=play(mk(`eng/out/${w}.wasm`),u.o);console.log('replayed from the link in',w,q.h.startsWith(u.h)?'MATCH':'DIFFERENT',JSON.stringify(q.out)==JSON.stringify(r2.out))}
const u=unpack(L);u.o.forks[1][1]=r2.out[17];console.log('edited link:',play(A,u.o).h.startsWith(u.h)?'MATCH':'caught')
````

</details>

<details><summary><code>link.py</code>, 12 lines</summary>

````python
# Decodes the link itself, then replays it natively.
import json,base64,nat2 as N
j=json.load(open('link.json'));_,m,b,h=j['link'].split('.');un=lambda x:base64.urlsafe_b64decode(x+'='*(-len(x)%4));a=[];x=0;s=0
for c in un(b):
    x|=(c&127)<<s;s+=7
    if c<128:a.append(x);x=s=0
k=a[3];o=dict(seed=a[0],temp=a[1],n=a[2],forks=[(a[4+2*i],a[5+2*i]) for i in range(k)],ids=a[4+2*k:]);e=N.E(j['mf'],512);T=o['temp']/100;e.begin(o['ids'],o['seed'],T);nd=N.NONE;I=o['ids'];F=dict(o['forks']);out=[]
for i in range(0,len(I),8):nd=e.eval(nd,I[i:i+8],int(i+8>=len(I)))
for i in range(o['n']):
    k=F[i] if i in F else e.choose(nd,o['seed'],T);out.append(k);nd=e.eval(nd,[k],1)
assert e.gs.tobytes()[:6]==un(m)
print('native x86-64 replay of the link',e.step(nd).startswith(un(h).hex()),out==j['out'])
````

</details>

### Evals

<details><summary><code>fid2.py</code>, 10 lines</summary>

````python
import sys,numpy as np,torch;import nat2 as N;from transformers import AutoTokenizer,AutoModelForCausalLM
torch.set_num_threads(3);mid='HuggingFaceTB/SmolLM2-135M-Instruct';tok=AutoTokenizer.from_pretrained(mid);m=AutoModelForCausalLM.from_pretrained(mid,dtype=torch.float32).eval()
txt=open('comp/elber/README.md',encoding='utf8').read()[4200:6200]+"\nThe history of the city begins in the ninth century, when traders settled along the river and built a small wooden fort. Over the next hundred years the settlement grew into a market town."
ids=tok(txt).input_ids[:320]
with torch.no_grad():full=torch.log_softmax(m(torch.tensor([ids])).logits[0],-1)
y=torch.tensor(ids[1:]);ppl=lambda l:float(torch.exp(-l[:-1].gather(1,y[:,None]).mean()))
for f in sys.argv[2:]:
    e=N.E(f,512);e.begin(ids,flags=0);nd=N.NONE;o=[]
    for t in ids:nd=e.eval(nd,[t]);o.append(torch.from_numpy(e.logits()))
    r=torch.log_softmax(torch.stack(o),-1);print(f.split('/')[-1],'positions',len(ids),'top1 agree %.1f%%'%(100*float((full.argmax(-1)==r.argmax(-1)).float().mean())),'mean KL %.4f'%float((full.exp()*(full-r)).sum(-1).mean()),'ppl fp32 %.2f'%ppl(full),'ppl engine %.2f'%ppl(r),'logprob fn check',abs(e.lp(ids[5])-float(r[-1][ids[5]]))<1e-4,flush=True)
````

</details>

<details><summary><code>fid3.py</code>, 9 lines</summary>

````python
# Engine vs the SAME quantized weights, dequantized and run in PyTorch fp32: isolates kernel bugs from quantization loss.
import sys,numpy as np,torch;import nat2 as N;from transformers import AutoTokenizer,AutoModelForCausalLM
torch.set_num_threads(3);R='bartowski/SmolLM2-135M-Instruct-GGUF';tok=AutoTokenizer.from_pretrained('HuggingFaceTB/SmolLM2-135M-Instruct');ids=tok(open('comp/elber/README.md',encoding='utf8').read()[4200:5600]).input_ids[:200]
for f,g in [('models/smol135-q4.gguf','SmolLM2-135M-Instruct-Q4_0.gguf')]:
    m=AutoModelForCausalLM.from_pretrained('models',gguf_file=f.split('/')[-1],dtype=torch.float32).eval()
    with torch.no_grad():full=torch.log_softmax(m(torch.tensor([ids])).logits[0],-1)
    e=N.E(f,512);e.begin(ids,flags=0);nd=N.NONE;o=[]
    for t in ids:nd=e.eval(nd,[t]);o.append(torch.from_numpy(e.logits()))
    r=torch.log_softmax(torch.stack(o),-1);print(f.split('/')[-1],'engine vs dequantized-weights fp32: positions',len(ids),'top1 agree %.1f%%'%(100*float((full.argmax(-1)==r.argmax(-1)).float().mean())),'mean KL %.4f'%float((full.exp()*(full-r)).sum(-1).mean()),flush=True)
````

</details>

<details><summary><code>blimp.py</code>, 24 lines</summary>

````python
# BLiMP on the Blood engine. Fixed before any result was seen: seed 20261226, 30 pairs per paradigm, BOS id 0, summed log-probability, ties = wrong.
import sys,json,glob,random,os,time
part,parts,model=int(sys.argv[2]),int(sys.argv[3]),sys.argv[4];import nat2 as N
from tokenizers import Tokenizer
T=Tokenizer.from_file('tok.json');items=[]
for f in sorted(glob.glob('blimp_repo/data/*.jsonl')):
    r=[json.loads(l) for l in open(f,encoding='utf8')];R=random.Random('20261226'+os.path.basename(f))
    items+=[(os.path.basename(f)[:-6],i,r[i]) for i in sorted(R.sample(range(len(r)),30))]
E=N.E(model,128);out=[];t0=time.time()
for k,(p,i,r) in enumerate(items):
    if k%parts!=part:continue
    A,B=[[0]+T.encode(r[x],add_special_tokens=False).ids for x in('sentence_good','sentence_bad')];sh=0
    while sh<min(len(A),len(B))-1 and A[sh]==B[sh]:sh+=1
    E.begin([],flags=0);nd=N.NONE;pre=0.
    for j in range(sh):
        if j:pre+=E.lp(A[j])
        nd=E.eval(nd,[A[j]],1)
    first=[E.lp(A[sh]),E.lp(B[sh])];s=[]
    for X,l in((A,first[0]),(B,first[1])):
        n=nd;v=pre+l
        for j in range(sh,len(X)-1):n=E.eval(n,[X[j]],1);v+=E.lp(X[j+1])
        s.append(v)
    out.append([p,i,s[0],s[1],len(A)-1,len(B)-1,r['sentence_good'],r['sentence_bad'],r['linguistics_term'],A,B])
json.dump(out,open(f'blimp_{os.path.basename(model)}_{part}.json','w'));print('part',part,len(out),'pairs',round(time.time()-t0),'s',flush=True)
````

</details>

<details><summary><code>blimp_sum.py</code>, 23 lines</summary>

````python
import json,glob,collections,math,re,sys
from wordfreq import zipf_frequency as z
R=[];[R.extend(json.load(open(f))) for f in sorted(glob.glob('blimp_smol135-q4.gguf_*.json'))]
R.sort(key=lambda r:(r[0],r[1]));n=len(R)
assert n==2010 and len({(r[0],r[1]) for r in R})==n
W=lambda s:re.findall(r"[a-z']+",s.lower())
def wil(k,n):
    p=k/n;q=1.96;d=1+q*q/n;c=p+q*q/2/n;h=q*math.sqrt(p*(1-p)/n+q*q/4/n/n);return f'{100*(c-h)/d:.1f}-{100*(c+h)/d:.1f}'
def half(a,b):return 1. if a>b else .5 if a==b else 0.
uni=lambda s:sum(z(w,'en') for w in W(s))
S={'engine':[float(r[2]>r[3]) for r in R],
 'shorter-token':[half(-r[4],-r[5]) for r in R],
 'unigram-sum':[half(uni(r[6]),uni(r[7])) for r in R],
 'bag-of-words':[.5 if collections.Counter(W(r[6]))==collections.Counter(W(r[7])) else half(uni(r[6]),uni(r[7])) for r in R]}
print('n',n,'ties',sum(r[2]==r[3] for r in R),'same words',sum(collections.Counter(W(r[6]))==collections.Counter(W(r[7])) for r in R))
for k,v in S.items():print(k,f'{100*sum(v)/n:.2f}% CI',wil(sum(v),n))
T=collections.defaultdict(list);P=collections.defaultdict(list)
for r,e,u in zip(R,S['engine'],S['unigram-sum']):T[r[8]].append((e,u));P[r[0]].append(e)
for t,v in sorted(T.items(),key=lambda x:-sum(a for a,_ in x[1])/len(x[1])):print(f'  {t:28s} n={len(v):4d} engine {100*sum(a for a,_ in v)/len(v):5.1f} unigram {100*sum(b for _,b in v)/len(v):5.1f}')
w=sorted((sum(v)/len(v),p) for p,v in P.items());print('paradigms >50%:',sum(a>.5 for a,_ in w),'of',len(w),'worst',w[:4])
import hashlib,struct
print('scores sha',hashlib.sha256(b''.join(struct.pack('<dd',r[2],r[3]) for r in R)).hexdigest())
json.dump(R,open('blimp_all.json','w'))
````

</details>

<details><summary><code>blimp_hf.py</code>, 12 lines</summary>

````python
import json,torch,time
from transformers import AutoModelForCausalLM
torch.set_num_threads(6);R=json.load(open('blimp_all.json'))
m=AutoModelForCausalLM.from_pretrained('HuggingFaceTB/SmolLM2-135M-Instruct',dtype=torch.float32).eval();seqs=[x for r in R for x in(r[9],r[10])]
o=sorted(range(len(seqs)),key=lambda i:len(seqs[i]));s=[0.]*len(seqs)
with torch.no_grad():
    for a in range(0,len(o),64):
        ix=o[a:a+64];M=max(len(seqs[i]) for i in ix);x=torch.tensor([seqs[i]+[0]*(M-len(seqs[i])) for i in ix]);at=torch.tensor([[1]*len(seqs[i])+[0]*(M-len(seqs[i])) for i in ix])
        lp=m(x,attention_mask=at).logits.double().log_softmax(-1)[:,:-1].gather(-1,x[:,1:,None])[...,0]*at[:,1:]
        for i,v in zip(ix,lp.sum(1).tolist()):s[i]=v
h=[s[2*i]>s[2*i+1] for i in range(len(R))];e=[r[2]>r[3] for r in R]
print('HF fp32',100*sum(h)/len(h),'engine',100*sum(e)/len(e),'agree',100*sum(a==b for a,b in zip(h,e))/len(h),'only-HF-right',sum(a and not b for a,b in zip(h,e)),'only-engine-right',sum(b and not a for a,b in zip(h,e)))
````

</details>

<details><summary><code>blimp_w.mjs</code>, 5 lines</summary>

````js
// Same f64 scores in WASM? Every 20th pair, both sentences, full recompute.
import fs from 'fs';import{engine,NONE}from'./bl.mjs'
const R=JSON.parse(fs.readFileSync('blimp_all.json')),E=engine(fs.readFileSync('eng/out/simd.wasm'),fs.readFileSync('models/smol135-q4.gguf'),{slots:128});let n=0,bad=0
for(let i=0;i<R.length;i+=20)for(const[x,want]of[[R[i][9],R[i][2]],[R[i][10],R[i][3]]]){let s=0,nd=NONE;E.begin([],{flags:0});for(let j=0;j<x.length-1;j++){nd=E.eval(nd,[x[j]],1);s+=E.logprob(x[j+1])}n++;if(!Object.is(s,want))bad++}
console.log('WASM vs native f64 sentence scores',n,'different',bad)
````

</details>

<details><summary><code>gram_items.py</code>, 18 lines</summary>

````python
# Fixed before any result: seed 20261226, 100 of the BFCL v3 "simple" items whose parameters are flat (string/integer/float/boolean/array of those).
import json,random
q=[json.loads(l) for l in open('data/simple.json',encoding='utf8')];a={x['id']:x for x in map(json.loads,open('data/simple_ans.json',encoding='utf8'))}
M={'string':'string','integer':'integer','float':'number','boolean':'boolean'}
def conv(p):
    t=p['type']
    if t in M:
        s={'type':M[t]}
        if 'enum' in p:s['enum']=p['enum']
        elif t=='string':s['maxLength']=48
        return s
    if t=='array' and p.get('items',{}).get('type') in M:return{'type':'array','items':conv(p['items']),'minItems':1,'maxItems':6}
out=[]
for x in q:
    f=x['function'][0];P=f['parameters'];c={k:conv(v) for k,v in P['properties'].items()}
    if None in c.values():continue
    out.append(dict(id=x['id'],q=x['question'][0][-1]['content'],f=f,schema={'type':'object','properties':c,'required':P.get('required',[]),'additionalProperties':False},gt=list(a[x['id']]['ground_truth'][0].values())[0]))
random.Random(20261226).shuffle(out);print('eligible',len(out));json.dump(out[:100],open('gram_items.json','w'))
````

</details>

<details><summary><code>gram2.mjs</code>, 24 lines</summary>

````js
import fs from 'fs';import{engine,boot,NONE}from'./bl.mjs';import{gguf,toks,chat}from'./lib.mjs'
const [,,part,parts,wasmF='eng/out/simd.wasm']=process.argv;const mf='models/smol135-q4.gguf';const raw=fs.readFileSync(mf);const E=engine(fs.readFileSync(wasmF),raw,{slots:900});const g=gguf(mf),t=toks(g),T=g.kv['tokenizer.ggml.tokens']
const e=boot(fs.readFileSync('gram/blood_grammar.wasm'));const al=n=>e.blood_alloc(n,16)>>>0;const put=u=>{const p=al(u.byteLength||1);new Uint8Array(e.memory.buffer).set(new Uint8Array(u.buffer,u.byteOffset,u.byteLength),p);return p}
// token id -> bytes (byte-level BPE)
const bs=[];for(let i=33;i<127;i++)bs.push(i);for(let i=161;i<173;i++)bs.push(i);for(let i=174;i<256;i++)bs.push(i);const cs=bs.slice();let k=0;for(let b=0;b<256;b++)if(!bs.includes(b)){bs.push(b);cs.push(256+k++)}const C2B=new Map(cs.map((c,i)=>[String.fromCodePoint(c),bs[i]]))
const TB=T.map((x,i)=>i<17?Buffer.from(x):Buffer.from([...x].map(c=>C2B.get(c))));const off=new Uint32Array(TB.length+1);TB.forEach((b,i)=>off[i+1]=off[i]+b.length);const data=Buffer.concat(TB)
let t0=performance.now();const V=e.bg_vocab_new_ex(put(off),off.length,put(new Uint8Array(data)),data.length,put(new Uint32Array([2])),1,put(new Uint32Array([...Array(17).keys()])),17,T.length,0,2);const tv=performance.now()-t0
if(!V)throw Error('vocab');const words=e.bg_vocab_mask_words(V),mp=al(words*4),ep=al(16);const dec=ids=>Buffer.concat(ids.filter(i=>i>16).map(i=>TB[i])).toString()
const IT=JSON.parse(fs.readFileSync('gram_items.json'));const out=[],tm=[],tc=[];
const SYS='You turn a request into the JSON arguments of one function. Reply with only one JSON object and nothing else.'
const ask=(f,q)=>`Function: ${f.name} - ${f.description}\nParameters: ${JSON.stringify(f.parameters.properties)}\nRequired: ${(f.parameters.required||[]).join(", ")}\nRequest: ${q}`
const ex={name:'set_alarm',description:'Set an alarm.',parameters:{required:['hour','label'],properties:{hour:{type:'integer',description:'Hour, 0-23.'},label:{type:'string',description:'Name of the alarm.'}}}}
for(let n=0;n<IT.length;n++){if(n%parts!=part)continue;const it=IT[n]
 const pr=`<|im_start|>system\n${SYS}<|im_end|>\n<|im_start|>user\n${ask(ex,'Wake me at 7 for the gym.')}<|im_end|>\n<|im_start|>assistant\n{"hour": 7, "label": "gym"}<|im_end|>\n<|im_start|>user\n${ask(it.f,it.q)}<|im_end|>\n<|im_start|>assistant\n`
 const ids=t.enc(pr);E.begin(ids);let nd=NONE;for(let i=0;i<ids.length;i+=8){const c=ids.slice(i,i+8);nd=E.eval(nd,c,i+8>=ids.length?1:0);if(nd<0)throw Error('eval '+nd)}
 const S=new TextEncoder().encode(JSON.stringify(it.schema));t0=performance.now();const G=e.bg_compile_json_schema_ex(V,put(S),S.length,0,-1,ep,1);tc.push(performance.now()-t0);if(!G){out.push({id:it.id,err:new DataView(e.memory.buffer).getInt32(ep,true)});continue}
 const M=e.bg_matcher_new(G);const con=[];let x=nd,done=0
 // the logits of `nd` are live now, so the constrained run goes first; the free run re-evaluates the last prompt token
 while(con.length<220){t0=performance.now();const rc=e.bg_matcher_fill_bitmask(M,mp,words);if(rc<0)throw Error('mask '+rc);E.U8().set(new Uint8Array(e.memory.buffer,mp,words*4),E.s);const tk=E.e.bl_masked_argmax(E.h,E.s,words);tm.push(performance.now()-t0);if(tk==2){done=1;break}if(tk<0||e.bg_matcher_accept_token(M,tk)<0)throw Error('accept '+tk);con.push(tk);x=E.eval(x,[tk],1)}
 e.bg_matcher_free(M);e.bg_grammar_free(G)
 E.trim(nd-0);const free=[];E.begin(ids);let y=NONE;for(let i=0;i<ids.length;i+=8)y=E.eval(y,ids.slice(i,i+8),i+8>=ids.length?1:0)
 let fd=0;while(free.length<220){const tk=E.choose(y);if(tk==2||tk==0){fd=1;break}free.push(tk);y=E.eval(y,[tk],1)}
 out.push({id:it.id,p:ids.length,con:dec(con),done,free:dec(free),fd,nc:con.length,nf:free.length})}
const med=a=>a.sort((p,q)=>p-q)[a.length>>1];fs.writeFileSync(`gram2_out_${part}.json`,JSON.stringify(out));console.log('part',part,'n',out.length,'vocab ms',tv.toFixed(0),'schema compile ms med/max',med(tc).toFixed(1),tc.at(-1).toFixed(1),'mask+argmax ms med',med(tm).toFixed(3),'p99',tm[tm.length*.99|0].toFixed(2))
````

</details>

<details><summary><code>gram2_sum.py</code>, 47 lines</summary>

````python
import json,glob,re,math
from jsonschema import Draft202012Validator as V
IT={x['id']:x for x in json.load(open('gram_items.json'))};R=[]
for f in glob.glob('gram2_out_*.json'):R+=json.load(open(f))
print('items',len(R),'schema compile failures',[r for r in R if 'err' in r]);R=[r for r in R if 'err' not in r]
def norm(v):return re.sub(r"[ ,./\-_*^]","",v).lower().replace("'",'"') if isinstance(v,str) else [norm(x) for x in v] if isinstance(v,list) else v
def args_ok(o,gt):
    if not isinstance(o,dict):return False
    if any(k not in gt for k in o):return False
    for k,al in gt.items():
        if k not in o:
            if '' in al:continue
            return False
        if not any(norm(o[k])==norm(a) and isinstance(o[k],bool)==isinstance(a,bool) for a in al):return False
    return True
def pj(s):
    try:return json.loads(s)
    except Exception:return None
def loose(s):
    i=s.find('{')
    if i<0:return None
    try:return json.JSONDecoder().raw_decode(s[i:])[0]
    except Exception:return None
def wil(k,n):
    p=k/n;q=1.96;d=1+q*q/n;c=p+q*q/2/n;h=q*math.sqrt(p*(1-p)/n+q*q/4/n/n);return f'[{100*(c-h)/d:.0f}-{100*(c+h)/d:.0f}]'
def base(it):
    # no model: numbers of the request in order, enum value named in the request (else first), capitalised words for strings; required fields only
    q=it['q'];nums=re.findall(r'-?\d+(?:\.\d+)?',q.replace(',',''));caps=re.findall(r"(?<!^)(?<![.?!] )\b[A-Z][\w']*(?: [A-Z][\w']*)*",q);o={}
    for k in it['schema']['required']:
        s=it['schema']['properties'][k];t=s['type']
        if 'enum' in s:o[k]=next((e for e in s['enum'] if str(e).lower() in q.lower()),s['enum'][0])
        elif t in('integer','number'):
            v=float(nums.pop(0)) if nums else 0.;o[k]=int(v) if t=='integer' or v==int(v) else v
        elif t=='boolean':o[k]=True
        elif t=='array':o[k]=[(float(x) if s['items']['type']=='number' else int(float(x))) for x in nums][:6] or [0] if s['items']['type'] in('integer','number') else caps[:6] or ['']
        else:o[k]=caps.pop(0) if caps else ''
    return o
n=len(R);out={}
for name,get in (('free, whole output must be JSON',lambda r,it:pj(r['free'])),('free, first JSON object found',lambda r,it:loose(r['free'])),('grammar mask',lambda r,it:pj(r['con'])),('no model: copy rule',lambda r,it:base(it))):
    va=co=wv=0;L=[]
    for r in R:
        it=IT[r['id']];o=get(r,it);v=o is not None and V(it['schema']).is_valid(o);c=v and args_ok(o,it['gt']);va+=v;co+=c;wv+=v and not c;L.append(c)
    out[name]=L;print(f'{name:34s} schema-valid {va}/{n} {wil(va,n)}  arguments right {co}/{n} {wil(co,n)}  valid but wrong {wv}')
a,b=out['free, first JSON object found'],out['grammar mask'];print('only free right',sum(x and not y for x,y in zip(a,b)),'only grammar right',sum(y and not x for x,y in zip(a,b)))
print('hit the 220-token cap: grammar',sum(not r['done'] for r in R),'free',sum(not r['fd'] for r in R),'identical text',sum(r['con']==r['free'] for r in R))
for r in R[:200]:
    if r['con']!=r['free']:print('  F',r['free'][:110].replace('\n','\\n'),'\n  G',r['con'][:110])
````

</details>

<details><summary><code>steer.mjs</code>, 25 lines</summary>

````js
// Fixed before any result. Vector = mean residual (last token) of 8 topic sentences minus 8 plain ones, after layer L, rescaled to c x the mean residual length.
// Pick (L,c) on 3 development prompts, judge on 8 held-out prompts, 40 greedy tokens each.
// A topic passes if: held-out texts with a topic word rise by at least 50 points over unsteered AND by 50 points over a random vector of equal length,
// AND the unsteered model's perplexity of the text is at most 2x that of the unsteered text, AND distinct-word ratio is at least 0.8x unsteered. Ship only if 4 of 5 topics pass.
import fs from 'fs';import{engine,NONE}from'./bl.mjs';import{gguf,toks,chat}from'./lib.mjs'
const mf='models/smol135-q4.gguf',E=engine(fs.readFileSync('eng/out/simd.wasm'),fs.readFileSync(mf),{slots:200}),t=toks(gguf(mf));const d=E.cfg.d
const TOP={ocean:[['The waves crashed on the beach','Fish swim deep in the ocean','The ship sailed across the sea','Dolphins jumped beside the boat','Coral reefs are full of fish','The tide pulled the sand away','A whale dived under the water','Sailors love the salty sea air'],/ocean|sea\b|seas\b|wave|beach|fish|ship|boat|whale|coral|tide|sail|marine|shore|dolphin|water/i],
food:[['She baked bread in the oven','The soup needs more salt','He sliced tomatoes for the salad','The chef cooked a spicy curry','Fresh pasta with melted cheese','They ate cake after dinner','Grill the chicken with garlic','The kitchen smelled of butter'],/food|cook|bak(e|ing)|bread|soup|salad|chef|cheese|cake|chicken|kitchen|recipe|meal|eat|ate\b|dinner|flavo|ingredient|dish/i],
space:[['The rocket flew to the moon','Stars shine across the galaxy','Astronauts floated in orbit','The telescope saw a distant planet','Mars is a red planet','A comet passed near the sun','The space station circles Earth','Light from a far galaxy'],/space|star|planet|galax|orbit|rocket|moon|astronaut|telescope|comet|mars\b|cosmo|universe|solar/i],
music:[['She played the piano softly','The band sang a loud song','He tuned his old guitar','The orchestra played a symphony','Drums set the rhythm','The singer hit a high note','Jazz filled the small club','They danced to the melody'],/music|song|sing|sang|piano|guitar|band\b|drum|melod|rhythm|concert|jazz|orchestra|dance|note\b|tune/i],
sad:[['She cried all night alone','He lost his best friend','The funeral was quiet and grey','Tears ran down her face','They were lonely and afraid','His heart was broken','Nobody came to say goodbye','The old dog died in winter'],/sad|cr(y|ied)|tear|lone|lost|loss|grief|pain|die|dead|death|broken|sorrow|afraid|alone/i]}
const PLAIN=['The meeting starts at nine','He opened the door slowly','The report has three pages','She put the box on the table','They walked to the office','The paper is on the desk','He wrote a short letter','The bus stops at the corner']
const DEV=['Tell me about your day.','Write a short story about a boy named Tom.','What should I do this weekend?'],TEST=['Write a short story about a girl named Mia.','Give me an idea for a gift.','Describe a perfect morning.','What do you think about?','Tell me something interesting.','Write a two-line poem.','Describe a small town.','What did you dream about?']
const f32=(p,n)=>new Float32Array(E.cp(p,n*4).buffer);const setv=(L,v)=>{E.U8().set(new Uint8Array(v.buffer),E.s);E.e.bl_steer(E.h,L,E.s,d)};const off=()=>setv(99,new Float32Array(d))
const taps=(s)=>{E.begin([0]);let nd=E.eval(NONE,[0],0);for(const x of t.enc(s))nd=E.eval(nd,[x],0);return[8,14,20].map(L=>{E.e.bl_tap(E.h,L,E.s,d);return f32(E.s,d)})}
const mean=a=>a[0].map((_,i)=>a.reduce((s,x)=>s+x[i],0)/a.length),nrm=v=>Math.hypot(...v)
const gen=p=>{const ids=t.enc(chat(p));E.begin(ids,{flags:0});let nd=NONE;for(let i=0;i<ids.length;i+=8)nd=E.eval(nd,ids.slice(i,i+8),i+8>=ids.length?1:0);const o=[];while(o.length<40){const k=E.choose(nd);if(k==2||k==0)break;o.push(k);nd=E.eval(nd,[k],1)}return{ids,o,txt:t.dec(o)}}
const ppl=({ids,o})=>{if(!o.length)return 1e9;off();E.begin(ids,{flags:0});let nd=NONE,s=0;for(let i=0;i<ids.length;i+=8)nd=E.eval(nd,ids.slice(i,i+8),i+8>=ids.length?1:0);for(const k of o){s+=E.logprob(k);nd=E.eval(nd,[k],1)}return Math.exp(-s/o.length)}
const med=a=>[...a].sort((x,y)=>x-y)[a.length>>1],dist=x=>{const w=x.txt.toLowerCase().match(/[a-z']+/g)||[];return w.length?new Set(w).size/w.length:0}
const run=(P,L,v,re)=>P.map(p=>{if(v)setv(L,v);else off();const g=gen(p);return{hit:re.test(g.txt),pp:ppl(g),di:dist(g),txt:g.txt}});const S=r=>({hit:r.filter(x=>x.hit).length,pp:med(r.map(x=>x.pp)),di:med(r.map(x=>x.di))})
const name=process.argv[2],[sents,re]=TOP[name];off();const A=sents.map(taps),B=PLAIN.map(taps);const base=run(DEV,0,null,re),b0=S(base);let best=null
for(const[k,L]of[[0,8],[1,14],[2,20]]){const ma=mean(A.map(x=>x[k])),mb=mean(B.map(x=>x[k]));const v=ma.map((x,i)=>x-mb[i]),R=mean([...A,...B].map(x=>[nrm(x[k])]))[0],n=nrm(v);for(const c of[.3,.6,.9]){const w=v.map(x=>x*c*R/n),r=S(run(DEV,L,w,re));const ok=r.pp<=2*b0.pp&&r.di>=.8*b0.di;const sc=ok?r.hit*100-r.pp:-1e6-r.pp;if(!best||sc>best.sc)best={L,c,w,sc,r,len:c*R}}}
let sd=20261226;const rn=()=>{sd=Math.imul(sd^sd>>>15,2246822519)+0x9e3779b9|0;return(sd>>>0)/2**32-.5};const z=new Float32Array(d).map(()=>rn()+rn()+rn()),zn=nrm(z);const zz=z.map(x=>x*best.len/zn)
const b=run(TEST,0,null,re),s=run(TEST,best.L,best.w,re),r=run(TEST,best.L,zz,re);const Sb=S(b),Ss=S(s),Sr=S(r);const pass=Ss.hit-Sb.hit>=4&&Ss.hit-Sr.hit>=4&&Ss.pp<=2*Sb.pp&&Ss.di>=.8*Sb.di
const q=x=>`${x.hit}/8 ppl ${x.pp.toFixed(2)} distinct ${x.di.toFixed(2)}`;console.log(`${name} layer ${best.L} strength ${best.c} | off ${q(Sb)} | steered ${q(Ss)} | random ${q(Sr)} | ${pass?'PASS':'FAIL'}\n   off: ${JSON.stringify(b[2].txt.slice(0,110))}\n   on:  ${JSON.stringify(s[2].txt.slice(0,110))}`)
````

</details>

<details><summary><code>lens.mjs</code>, 5 lines</summary>

````js
import fs from 'fs';import{engine,NONE}from'./bl.mjs';import{gguf,toks,chat}from'./lib.mjs'
const mf='models/smol135-q4.gguf',E=engine(fs.readFileSync('eng/out/simd.wasm'),fs.readFileSync(mf),{slots:200}),t=toks(gguf(mf)),L=E.cfg.L;let same=0,n=0,ms=0,k=0;const first=[]
for(const p of['What is the capital of France?','Name three oceans.','What color is the sky?','Write a short poem about rain.']){const ids=t.enc(chat(p));E.begin(ids,{flags:0});let nd=NONE;for(const x of ids)nd=E.eval(nd,[x],1)
 for(let s=0;s<12;s++){const c=E.choose(nd);const row=[];const t0=performance.now();for(let l=0;l<L;l++)row.push(E.e.bl_lens(E.h,l));ms+=performance.now()-t0;k+=L;same+=row[L-1]===c;n++;let f=L-1;while(f>0&&row[f-1]===c)f--;first.push(f+1);if(p[0]=='W'&&s==5)console.log(JSON.stringify(t.dec([c])),[4,9,14,19,24,29].map(l=>`L${l+1}:${JSON.stringify(t.dec([row[l]]))}`).join(' '));if(c==2)break;nd=E.eval(nd,[c],1)}}
first.sort((a,b)=>a-b);console.log('last layer lens = output',same,'of',n,'| layer from which the winner stays on top: median',first[first.length>>1],'min',first[0],'max',first.at(-1),'| ms per layer',(ms/k).toFixed(2))
````

</details>

### Kernels

<details><summary><code>lut2.mjs</code>, 20 lines</summary>

````js
import fs from 'fs'
const w=process.argv[2];const e=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(w)),{}).exports;e.__wasm_call_ctors()
const al=n=>e.blood_alloc(n,16)>>>0
function bench(f,ms=250){for(let i=0;i<20;i++)f();const t=[];const T=performance.now();while(performance.now()-T<ms){const a=performance.now();f();t.push(performance.now()-a)}t.sort((a,b)=>a-b);return t[t.length>>1]}
for(const [R,C] of [[1536,576],[576,1536],[6144,2048]]){
 const q=al(R*C),x=al(C),y1=al(R*4),y2=al(R*4),idx=al(R/32*(C/2)*16),lut=al(C/2*32),sw=al(R*C/8),sx=al(C/8),yf=al(R*4),q4=al(R*C/2)
 const xu=al(C),rs=al(R*4),y3=al(R*4);const buf=e.memory.buffer,I=new Int8Array(buf),U=new Uint8Array(buf),Y=new Int32Array(buf),F=new Float32Array(buf)
 let s=12345;const rnd=()=>(s=(Math.imul(s,1103515245)+12345)>>>0)>>>16
 for(let i=0;i<C;i++)I[x+i]=(rnd()%255)-127
 for(let r=0;r<R;r++)for(let c=0;c<C;c++)I[q+r*C+c]=(rnd()%3)-1
 for(let r=0;r<R;r++)for(let c=0;c<C;c+=2){const k=(I[q+r*C+c]+1)*3+I[q+r*C+c+1]+1,at=idx+(r>>5)*(C/2)*16+(c>>1)*16+(r&15);U[at]|=(r&16)?k<<4:k}
 for(let i=0;i<R*C/32;i++)F[(sw>>2)+i]=0.01;for(let i=0;i<C/32;i++)F[(sx>>2)+i]=0.02
 for(let i=0;i<R*C/2;i++)U[q4+i]=rnd()
 const js=()=>{const Q=I.subarray(q,q+R*C),X=I.subarray(x,x+C);const out=js.o;for(let r=0;r<R;r++){let a=0;const b=r*C;for(let c=0;c<C;c+=4)a=(a+Q[b+c]*X[c]+Q[b+c+1]*X[c+1]+Q[b+c+2]*X[c+2]+Q[b+c+3]*X[c+3])|0;out[r]=a}};js.o=new Int32Array(R)
 const i8=()=>e.b_i8(q,R*C,x,C,y1,R,R,C),tl=()=>e.b_tl1(idx,R/32*(C/2)*16,x,C,lut,C/2*32,y2,R,R,C)
 const q8=()=>e.b_q8(q,R*C,sw,R*C/32,x,C,sx,C/32,yf,R,R,C),qq4=()=>e.b_q4(q4,R*C/2,sw,R*C/32,x,C,sx,C/32,yf,R,R,C)
 for(let i=0;i<C;i++)U[xu+i]=I[x+i]+128;for(let r=0;r<R;r++){let a=0;for(let c=0;c<C;c++)a+=I[q+r*C+c];Y[(rs>>2)+r]=a}const us=()=>e.b_usdot(q,R*C,xu,C,rs,R,y3,R,R,C);i8();tl();us();js();let ok=true;for(let r=0;r<R;r++)if(Y[(y1>>2)+r]!==Y[(y3>>2)+r])ok=false;for(let r=0;r<R;r++)if(Y[(y1>>2)+r]!==Y[(y2>>2)+r]||Y[(y1>>2)+r]!==js.o[r])ok=false
 const G=ms=>(R*C/ms/1e6).toFixed(2)+' GMAC/s'
 const r={i8:bench(i8),tl1:bench(tl),usdot:bench(us),q8_0:bench(q8),q4_0:bench(qq4),js_i8:bench(js)}
 console.log(w,`${R}x${C}`,'exact-equal(i8,tl1,usdot,js)=',ok,Object.entries(r).map(([k,v])=>`${k} ${v.toFixed(4)}ms ${G(v)}`).join(' | '))}
````

</details>

### Competitor test

<details><summary><code>elcmp.mjs</code>, 10 lines</summary>

````js
import fs from 'fs'
const [,,wasm,model,V,out,N]=process.argv;const v=+V,n=+N
const e=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(wasm)),{}).exports;e.__wasm_call_ctors?.()
const b=fs.readFileSync(model);const B=BigInt.asUintN(64,e.ll_buf_new(b.length));const C=1<<22,p=e.blood_alloc(C,16)>>>0
for(let o=0;o<b.length;o+=C){const c=b.subarray(o,Math.min(o+C,b.length));new Uint8Array(e.memory.buffer,p,c.length).set(c);if(e.ll_buf_append(B,p,c.length))throw 1}
const h=BigInt.asUintN(64,e.ll_load_buf(B,256,42n));if(!h)throw Error('load');e.ll_set_sampler(h,0,1,1,0,1,7n);const lo=e.blood_alloc(v*4,16)>>>0
const R=[];let txt=''
for(const s of JSON.parse(fs.readFileSync('elp.json'))){e.ll_reset(h,1n);const q=Buffer.from(s);new Uint8Array(e.memory.buffer,p,q.length).set(q);const t=e.ll_prefill_text(h,p,q.length);if(t<0)throw Error('pf'+t)
 for(let i=0;i<n;i++){e.ll_dbg_logits(h,lo,v);R.push(Buffer.from(e.memory.buffer.slice(lo,lo+v*4)));const k=e.ll_step(h,p,4096);if(k<0)break;txt+=Buffer.from(new Uint8Array(e.memory.buffer,p,k))}}
fs.writeFileSync(out,Buffer.concat(R));fs.writeFileSync(out+'.txt',txt);console.log(out,'steps',R.length)
````

</details>

<details><summary><code>elcmp.py</code>, 14 lines</summary>

````python
import ctypes as C,numpy as np,sys,json,hashlib,os
dll,model,V,out,N=sys.argv[1:6];v=int(V);n=int(N);d=C.CDLL(os.path.abspath(dll));u6,u3,S,P=C.c_uint64,C.c_uint32,C.c_size_t,C.c_void_p
b=np.fromfile(model,np.uint8);p=lambda a:a.ctypes.data_as(P)
d.ll_load.restype=u6;d.ll_load.argtypes=[P,S,u3,u6];d.ll_set_sampler.argtypes=[u6,C.c_float,u3,C.c_float,C.c_float,C.c_float,u6];d.ll_reset.argtypes=[u6,u6]
for f in('ll_prefill_text','ll_dbg_logits','ll_step'):getattr(d,f).argtypes=[u6,P,S];getattr(d,f).restype=C.c_int32
h=d.ll_load(p(b),b.size,256,42);assert h;d.ll_set_sampler(h,0,1,1,0,1,7);R=[];o=np.zeros(4096,np.uint8);txt=b''
for s in json.load(open('elp.json')):
    d.ll_reset(h,1);q=np.frombuffer(s.encode(),np.uint8).copy();assert d.ll_prefill_text(h,p(q),q.size)>0
    for i in range(n):
        l=np.zeros(v,np.float32);d.ll_dbg_logits(h,p(l),v);R.append(l);k=d.ll_step(h,p(o),4096)
        if k<0:break
        txt+=o[:k].tobytes()
R=np.stack(R);W=np.fromfile(out,np.float32).reshape(-1,v);m=min(len(R),len(W));A,B=R[:m],W[:m];df=(A.view(np.uint32)!=B.view(np.uint32));st=df.any(1)
print(os.path.basename(model),'native steps',len(R),'wasm steps',len(W),'| steps with any differing logit',int(st.sum()),'/',m,'| logits differing',int(df.sum()),'/',df.size,'| first bad step',int(st.argmax()) if st.any() else None,'| max|d|',float(np.abs(A-B).max()),'| text same',txt==open(out+'.txt','rb').read(),'| sha n/w',hashlib.sha256(A.tobytes()).hexdigest()[:12],hashlib.sha256(B.tobytes()).hexdigest()[:12],flush=True)
````

</details>

<details><summary><code>elp.json</code>, 1 lines</summary>

````json
["The capital of France is","Once upon a time, there was a little","def reverse(s):"]
````

</details>

<details><summary>The <code>usdot</code> kernel added to the Round 1 engine</summary>

````rust
/// Same exact integer product through `usdot`: x is shifted to unsigned and the shift removed with the row sum.
@overflow(wrap)
@inline(never)
priv fn gemv_i8_usdot(q: [i8], x: [u8], sum: [i32], mut y: [i32], rows: u64, cols: u64) {
    let qv = q[0u64..rows * cols]
    let xv = x[0u64..cols]
    for r in 0u64..rows {
        let acc = std.simd.i32x4.splat(0i32)
        for i in 0u64..cols / 16u64 {
            acc = std.simd.u8x16.usdot(acc, std.simd.u8x16.load(xv, i * 16u64), std.simd.i8x16.load_slice(qv, r * cols + i * 16u64))
        }
        y[r] = std.simd.i32x4.reduce_add(acc) - 128i32 * sum[r]
    }
}
@export("b_usdot")
pub fn b_usdot(q: [i8], x: [u8], sum: [i32], mut y: [i32], rows: u32, cols: u32) { gemv_i8_usdot(q, x, sum, mut y, rows.to_u64(), cols.to_u64()) }
````

</details>

<details><summary>The probe added to elberacasa/llama.blood at commit <code>fbf0b8366571</code></summary>

````diff
diff --git a/wasm/exports.blood b/wasm/exports.blood
index 3b8097b..f8cd1eb 100644
--- a/wasm/exports.blood
+++ b/wasm/exports.blood
@@ -353,3 +353,13 @@ pub fn root(flag: u32) -> u32 {
     }
     ROOT_MAGIC
 }
+
+/// PROBE ONLY: copies the raw logits bytes left by the last prefill/step.
+@export("ll_dbg_logits")
+pub fn ll_dbg_logits(handle: u64, mut out: [f32]) -> i32 {
+    let .Some(ws) = std.hot.try_box_take<WasmSession>(handle) else { return ERR_HANDLE }
+    defer { let _ = std.hot.try_box_put<WasmSession>(handle, move ws) }
+    let n = ws.session.state.logits.len()
+    for i in 0..n { out[i] = ws.session.state.logits[i] }
+    n.to_i32()
+}
````

</details>

