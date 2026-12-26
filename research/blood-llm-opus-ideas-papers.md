# BLOOD-LLM: what is really unclaimed, what I measured, and what to build

Author: Subagent A2 (Claude Opus 5.6). Date: 2026-12-26.
Machine: Intel Core Ultra 7 258V (8 cores), 32 GB RAM, Windows 11, Node v24.14.0, Blood 0.0.23, LLVM in `C:\Program Files\LLVM\bin`.

Evidence labels used throughout:

- **[M]** measured by me today on this machine. The scripts are in Appendix B. File sizes, HTTP headers and disassembly were checked with standard tools (`curl`, `gzip`, `llvm-objdump`).
- **[R]** a claim from a README or paper that I read but did not reproduce.
- **[E]** an estimate or design target. Nothing has been built yet.

---

## 0. Summary

**The brief's assumed gap is already taken.** Strong browser engines, including one in Blood, appeared this month.

- `elberacasa/llama.blood` (created 2026-12-24) ships a zero-import Blood WASM engine with GGUF loading, JSON Schema and regex decoding, KV rewind and a live browser page. Its native build adds speculative decoding.
- `siaf/llm-wasm` (created 2026-12-08) ships 24–75 KB hand-written WAT modules with schema-constrained tool calls and WebGPU.
- "Small", "fast", "zero-import" and "constrained JSON" are therefore not breakthroughs. Any launch that claims them will be corrected in the first comment.

**What I found instead.** I wrote a full SmolLM2-135M forward pass in Blood and ran the unmodified public Q8_0 GGUF through it. One source file gives **the same bits everywhere I ran it**:

| Same 303 logit vectors (14,893,056 floats) | SHA-256 prefix |
|---|---|
| **Real Chrome 159 and Edge 159** (headless, in a Web Worker) | `8183e5464a0f3a25` |
| Node V8 (TurboFan and Liftoff), JavaScriptCore, SpiderMonkey, Cranelift | `8183e5464a0f3a25` |
| WASM build with SIMD128 switched off | `8183e5464a0f3a25` |
| **Native Windows DLL, AVX2 build and x86-64-v2 build** | `8183e5464a0f3a25` |
| **Native ARM64 build, in an emulator (not a real ARM chip)** | 303 of 303 logit vectors equal, step by step |

For contrast, PyTorch fp32 gave **four different hashes** for one prompt across 1, 2 and 4 threads and batch size 2. Its KV-cached run also differed from its full run. **[M]**

**Flagship: BLOOD-LLM WITNESS.** Every answer comes with a link. Open the link, and your own browser re-computes the answer from the public weights and reaches the same hash as the native server. I found no public project that does this for a real LLM (section 1.3 lists the nearest ones and how they differ).

**What I refuted.** I tested the "135M model beats 10× bigger models" idea on 200 public tool-selection items. Better decoding (mostly calibration) took SmolLM2-135M from 48.5% to 75.0%. That is a real gain, but Qwen2.5-0.5B with plain greedy decoding scored 83.5%, and a **bag-of-words script scored 90.5%**. Do not launch on that claim.

### Corrections to the brief

| Brief says | What the evidence says |
|---|---|
| T-MAC is an `i8x16.swizzle` kernel | T-MAC targets native CPU table lookups (NEON `tbl`, AVX2 `pshufb`). `i8x16.swizzle` is the WASM equivalent. The mapping is ours, not the paper's. |
| Snell et al.: small model + verifier beats 14× larger | True only "on problems where a smaller base model attains somewhat non-trivial success rates", in a FLOPs-matched comparison. It does not transfer automatically to a 135M model. |
| TTFT under 15 ms | One token step costs about 16–22 ms **[M]**. A 37-token prompt took about 460–700 ms cold. Under 15 ms is not possible without a cached prompt, and even then the first new token costs one step. |
| 20–40 KB binary | Engine core is 32.8 KB raw, 12.2 KB gzip **[M]**, without a tokenizer, GGUF parser or grammar. A full product will be larger (section 6.6). |
| Zero imports as a flex | It has a real job: JavaScript `Math.exp`, `Math.sin` and others returned different f64 bits in V8, JavaScriptCore and SpiderMonkey **[M]**. |

### Conflict with the sibling report (A1)

`blood-llm-ideas-papers.md` recommends a zero-import T-MAC engine with grammar, KV-tree search and an X-ray view. When I checked today, it mentioned neither `elberacasa/llama.blood` nor `siaf/llm-wasm`. The lead should treat its "verified gap" section as out of date. Its kernel measurements are still useful.

---

## 1. Prior art and the exact gap

### 1.1 Browser and WASM engines

I downloaded or npm-installed each binary and measured it, except where marked [R].

| Project | Main `.wasm` raw / gzip | Host imports | Speed evidence | Main limits for our purpose |
|---|---:|---:|---|---|
| **elberacasa/llama.blood** (Blood, 0 stars) | 378,268 B / 147,774 B [M] | **0** [M] | SmolLM2-135M Q8_0: **26.0–27.5 and 14.6–18.4 tok/s** here, in two sessions [M]; 34.6 on M5 Max [R] | Float kernels scalarise in WASM: 699 `f32x4.extract_lane` against 9 `f32x4.mul` [M]. No fork export. No cross-engine or native-parity claim. |
| **siaf/llm-wasm** (WAT, 3 stars) | 24.0 KB raw for Qwen3 Q8_0, up to 75.1 KB [R] | not measured | Qwen3-0.6B Q8_0: 64.4 tok/s on 4 threads, 108.1 on WebGPU [R] | Uses relaxed SIMD. Its white paper documents an x86/ARM hazard and a sign-trick workaround. No receipt or replay feature found. |
| **Traves-Theberge/llama.blood** (7 stars) | not measured | – | 178 architectures, native, NVIDIA and browser [R] | Broad port of llama.cpp. |
| **wllama 4.1.0** (llama.cpp) | 10,126,184 B / 2,993,374 B [M] | 77 [M] | 40.7 tok/s on Qwen3-0.6B, 4 threads [R, from llm-wasm] | Large. Multi-threading needs COOP/COEP headers. |
| **onnxruntime-web 1.31.1** (used by Transformers.js 4.3.2) | 14,848,852 B / 3,827,372 B plain; 29,520,971 B JSEP [M] | 102 / 129 [M] | – | Large. One study saw severe WebGPU output degradation (section 1.3). |
| **WebLLM 0.2.89** | JS bundle 6,822,309 B / 2,263,842 B [M] | n/a | WebGPU | Needs WebGPU. JSON mode is built in. |
| **web-xgrammar 0.1.27** | JS bundle 1,112,130 B / 392,821 B [M] | n/a | – | Grammar only. |
| **llguidance** | – | – | about 1.5 ms full mask for a typical JSON schema on a 128k vocabulary [R] | Grammar only. |
| **Candle WASM** | not measured | – | Official examples include llama2-c, phi and quant-qwen3 [R] | Browser examples, not a receipt system. |
| **llama2.c**, **microgpt-blood** (114 stars) | – | – | – | "Tiny port" is a crowded genre. |
| **T-MAC / bitnet.cpp** | – | – | 30 tok/s, one M2 Ultra core, BitNet-3B [R] | Native only. I found no WASM mention in the BitNet README. |

### 1.2 First-party Blood packages

- `pkg/gguf`: a zero-allocation GGUF header, metadata and tensor-table reader. It does no inference. **Reuse it.**
- `pkg/blas`: a plain f32/f64 reference BLAS. It has no int8 or low-bit kernels. **Do not use it for the hot path.**
- `pkg/grammar`: a strong constrained-decoding engine (JSON Schema, regex, EBNF, structural tags, 256-step rollback, draft verification). **Reuse it. Do not write another.**

### 1.3 Deterministic and verifiable inference: the crowded neighbourhood

This is where a serious reviewer will look first. The field is active, and most of it appeared in the last ten weeks.

| Work | What it does | What it does not do (as far as I could find) |
|---|---|---|
| He et al., *Defeating Nondeterminism* (Thinking Machines, Sep 2025) | Batch-invariant GPU kernels | Browser |
| LLM-42 (2601.17768) | Deterministic serving through verify and rollback | Browser |
| Verde / RepOps (2502.19405), opML (2401.17555) | Dispute protocols over reproducible operators | Consumer browser re-execution |
| BitExact LLM (2612.14014) | Integer-limb BF16, Merkle receipts, H100 = x86 CPU | No "wasm" or "browser" in the full text |
| tritify (2611.13730), ARC (2603.24904), samebit, exact-llm | Convert the model to an **integer program**, then match across chips | Run the released float-scaled GGUF as-is |
| Certunda (2612.12468), Unison (2612.08359) | Same bits across NVIDIA and AMD GPUs | No "wasm" or "browser" in the full text |
| FlashProve-Next (2611.33741) | Provider proves sampled parts; a **WASM verifier runs in a browser** on an 8 MiB proof | The browser checks a proof. It does not re-run the model. |
| exact-llm verifier | Weightless **JavaScript verifier in a browser** | Needs its integer model and a co-operating server |
| browser-llm-fidelity | Compares browser and native **answers** for Transformers.js and WebLLM. WASM CPU runs matched native; WebGPU did not | Small WASM check; compares outputs, not a logit hash; no receipt |
| verievals | Signed, Merkle-logged eval records that can be re-run | Not in a browser |
| reproducible-ai | Replayable traces on one H100 | Browser, second GPU |
| elberacasa/llama.blood | Has native and browser builds; I found no cross-engine or native = WASM claim | **I did not test whether its two builds already match.** They might. |

**The gap, stated so it survives checking:**

> I found no public project that re-executes a real LLM, from its unmodified released weights, inside an ordinary browser tab, and matches a native server bit for bit.

Say "we found none", never "first ever". Four targeted web searches and nine GitHub searches support the sentence. That is good evidence, not proof.

**The objection to expect:** "WASM is deterministic by spec, so this is free." That is partly right, and we should say it first. What is not free:

1. **Native equals WASM.** The WASM spec promises nothing about a native binary. Blood emitted no FMA contraction in the AVX2 build **[M]**, so the bits match. C or C++ builds using `-ffast-math`, FMA contraction or a platform `libm` can lose this.
2. **No host maths.** Any engine that imports `Math.exp` inherits per-engine differences **[M]**.
3. **No relaxed SIMD.** The WASM design document lists relaxed SIMD and shared-memory threads as nondeterministic. The fastest engines use both.
4. **Fork, order and slot invariance.** The KV layout must not change the arithmetic. Mine does not **[M]**.
5. **Nobody has packaged it** as a link that a non-expert can click.

### 1.4 Other gaps I checked

| Idea | Status |
|---|---|
| In-browser logit lens | **Taken.** LensLapse (2611.41539, AACL 2026 demo). |
| In-browser speculative trees | **Taken.** 2610.39761 on WebGPU; SpecLens as a teaching demo. |
| Constrained tree search with verifiers | **Taken natively.** TreeCoder (2511.22277). I found no browser version. |
| Exact search with an optimality certificate for typed outputs | Components are old (section 2). I found no product. |
| Lossless ternary LUT kernel in WASM | I found none. Not searched exhaustively. |

---

## 2. Papers

Sixteen papers, all from 2020–2026. Titles, authors and dates come from the arXiv API today. A venue is shown only when the arXiv record states it. I read the abstract of each one, and parts of the full text for the determinism group, the Constraint Tax paper and the WebGPU paper.

### A. Low-bit kernels

**1. T-MAC: CPU Renaissance via Table Lookup for Low-Bit LLM Deployment on Edge.** Jianyu Wei, Shijie Cao, Ting Cao, Lingxiao Ma, Lei Wang, Yanyong Zhang, Mao Yang. EuroSys 2025. <https://arxiv.org/abs/2407.00088>
- *Algorithm:* group weight bits into 4-bit indices, precompute a 16-entry table per activation group, and replace multiplication with lookups.
- *In Blood WASM:* tables and indices are flat `[u8]` slices. One `std.simd.u8x16.swizzle` looks up 16 rows.

**2. Bitnet.cpp: Efficient Edge Inference for Ternary LLMs.** Jinheng Wang, Hansong Zhou, Ting Song, Shijie Cao, Yan Xia, Ting Cao, Jianyu Wei, Shuming Ma, Hongyu Wang, Furu Wei. 2025. <https://arxiv.org/abs/2502.11880>
- *Algorithm:* a ternary lookup table (TL) that packs several ternary weights into one index, and an Int2-with-scale format (I2_S) for lossless inference.
- *In Blood WASM:* my kernel packs 2 ternary weights into one 4-bit index. It splits each 16-bit table entry into a low and a high byte, so sums stay exact.

**3. The Era of 1-bit LLMs: All Large Language Models are in 1.58 Bits.** Shuming Ma, Hongyu Wang, Lingxiao Ma, Lei Wang, Wenhui Wang, Shaohan Huang, Li Dong, Ruiping Wang, Jilong Xue, Furu Wei. 2024. <https://arxiv.org/abs/2402.17764>
- *Data structure:* weights limited to {−1, 0, 1}.
- *In Blood WASM:* the weight format for idea 4. The model must be trained this way, so SmolLM2 cannot simply be converted.

**4. LUT-GEMM: Quantized Matrix Multiplication based on LUTs for Efficient Inference in Large-Scale Generative Language Models.** Gunho Park, Baeseong Park, Minsub Kim, Sungjae Lee, Jeonghoon Kim, Beomseok Kwon, Se Jung Kwon, Byeongwook Kim, Youngjoo Lee, Dongsoo Lee. ICLR 2024. <https://arxiv.org/abs/2206.09557>
- *Algorithm:* split weights into binary planes and look up partial sums, on GPUs.
- *In Blood WASM:* the route to Q4 lookup kernels, with four planes per weight. My ternary kernel does not need it.

*GGML Q4_0 and Q8_0 are file formats, not papers.* Q8_0 stores 32 signed bytes plus one f16 scale, 34 bytes in total.

### B. Constrained decoding

**5. Efficient Guided Generation for Large Language Models (Outlines).** Brandon T. Willard, Rémi Louf. 2023. <https://arxiv.org/abs/2307.09702>
- *Data structure:* an index from automaton state to allowed tokens.
- *In Blood WASM:* for a fixed option list, this is a small token trie. `certain_score` reads only the logits on that trie.

**6. XGrammar: Flexible and Efficient Structured Generation Engine for Large Language Models.** Yixin Dong, Charlie F. Ruan, Yaxing Cai, Ruihang Lai, Ziyi Xu, Yilong Zhao, Tianqi Chen. MLSys 2025. <https://arxiv.org/abs/2411.15100>
- *Algorithm:* precompute masks for context-independent tokens and check only the rest at run time.
- *In Blood WASM:* `pkg/grammar` already accepts the XGrammar dialect and keeps 256 rollback steps, which suits KV forking.

**7. Guiding LLMs The Right Way: Fast, Non-Invasive Constrained Generation (DOMINO).** Luca Beurer-Kellner, Marc Fischer, Martin Vechev. 2024. <https://arxiv.org/abs/2403.06988>
- *Algorithm:* align constraints with subword tokens, then use precomputation and speculation.
- *In Blood WASM:* a rule for idea 2: score options with the tokenization the model would really use.

**8. Grammar-Aligned Decoding.** Kanghee Park, Jiayu Wang, Taylor Berg-Kirkpatrick, Nadia Polikarpova, Loris D'Antoni. NeurIPS 2024. <https://arxiv.org/abs/2405.21047>
- *Algorithm:* correct the distribution distortion that greedy masking causes.
- *In Blood WASM:* the reason for idea 2. With a small finite option set we can compute the full distribution instead of approximating it.

**9. The Constraint Tax: Measuring Validity-Correctness Tradeoffs in Structured Outputs for Small Language Models.** Jaideep Ray. 2026. <https://arxiv.org/abs/2605.26128>
- *Adverse evidence:* hard constraints can lower the accuracy of small models.
- *In Blood WASM:* it also reports that **SmolLM2's score changed between vLLM and SGLang**. That is the best published argument for the receipted eval in section 6.8.

### C. Search and test-time compute

**10. Best-First Beam Search.** Clara Meister, Tim Vieira, Ryan Cotterell. TACL 2020. <https://arxiv.org/abs/2007.03909>
- *Data structure:* a priority queue ordered by a score that can only fall as a path grows.
- *In Blood WASM:* the queue holds trie nodes. Each node stores a slot path of `u32` values, not a KV copy.

**11. Batch Calibration: Rethinking Calibration for In-Context Learning and Prompt Engineering.** Han Zhou, Xingchen Wan, Lev Proleev, Diana Mincu, Jilin Chen, Katherine Heller, Subhrajit Roy. ICLR 2024. <https://arxiv.org/abs/2309.17249>
- *Algorithm:* estimate each option's bias from unlabelled inputs and subtract it.
- *In Blood WASM:* one `[f32]` bias per option, stored in the receipt. Measured in section 4.

**12. Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model Parameters.** Charlie Snell, Jaehoon Lee, Kelvin Xu, Aviral Kumar. 2024. <https://arxiv.org/abs/2408.03314>
- *Algorithm:* spend compute on search against a verifier.
- *In Blood WASM:* cheap forks make the search affordable. See the scope limit in section 0.

**13. Fast Inference from Transformers via Speculative Decoding.** Yaniv Leviathan, Matan Kalman, Yossi Matias. ICML 2023. <https://arxiv.org/abs/2211.17192>
- *Algorithm:* draft tokens with a small model and verify them in one pass of the larger model.
- *In Blood WASM:* it needs batched verification, which my probe lacks. Optional, and only if batched logits stay bit-identical to single-token logits.

### D. Runtime state, steering and verification

**14. SGLang: Efficient Execution of Structured Language Model Programs.** Lianmin Zheng, Liangsheng Yin, Zhiqiang Xie, Chuyue Sun, Jeff Huang, Cody Hao Yu, Shiyi Cao, Christos Kozyrakis, Ion Stoica, Joseph E. Gonzalez, Clark Barrett, Ying Sheng. 2023. <https://arxiv.org/abs/2312.07104>
- *Data structure:* RadixAttention, a tree of shared KV prefixes.
- *In Blood WASM:* the slot arena in section 3.6 is a token-level version for one user.

**15. Steering Language Models With Activation Engineering (ActAdd).** Alexander Matt Turner, Lisa Thiergart, Gavin Leech, David Udell, Juan J. Vazquez, Ulisse Mini, Monte MacDiarmid. 2023. <https://arxiv.org/abs/2308.10248>
- *Algorithm:* add a fixed vector to the residual stream at one layer.
- *In Blood WASM:* one 576-float `[f32]` added between two `forward_layer` calls. The vector's hash goes in the receipt.

**16. Verde: Verification via Refereed Delegation for Machine Learning Programs.** Arasu Arun, Adam St. Arnaud, Alexey Titov, Brian Wilcox, Viktor Kolobaric, Marc Brinkmann, Oguzhan Ersoy, Ben Fielding, Joseph Bonneau. 2025. <https://arxiv.org/abs/2502.19405>
- *Algorithm:* two parties bisect to the first operation where they differ, and a referee re-runs only that one.
- *In Blood WASM:* the dispute mode in section 6.4, with `forward_layer` as the unit.

### Also cited

| Paper | Used for |
|---|---|
| Yu Mao. *BitExact LLM: Cross-Hardware Bit-Identical BF16 Inference with Cryptographic Execution Receipts.* 2026. <https://arxiv.org/abs/2612.14014> | Nearest research neighbour. Receipts and layer disputes. |
| Adam Karvonen, Daniel Reuter, Roy Rinberg, Luke Marks, Adrià Garriga-Alonso, Keri Warr. *DiFR: Inference Verification Despite Nondeterminism.* 2025. <https://arxiv.org/abs/2511.20621> | What verifiers must do when bits do **not** match. |
| Jack Min Ong, Matthew Di Ferrante, Aaron Pazdera, Ryan Garner, Sami Jaghouar, Manveer Basra, Max Ryabinin, Johannes Hagemann. *TOPLOC.* 2025. <https://arxiv.org/abs/2501.16007> | Same: tolerance-based checking. |
| François Pachet, Pierre Roy. *Hidden Biases in Conditioning Autoregressive Models.* 2026. <https://arxiv.org/abs/2604.07855> | Adverse: exact MAP is NP-hard in general, so idea 2 is limited to finite option sets. |
| Felix Stahlberg, Bill Byrne. *On NMT Search Errors and Model Errors: Cat Got Your Tongue?* EMNLP 2019. <https://arxiv.org/abs/1908.10090> | Adverse: the exact optimum was often an empty string. |
| Tony Z. Zhao, Eric Wallace, Shi Feng, Dan Klein, Sameer Singh. *Calibrate Before Use.* ICML 2021. <https://arxiv.org/abs/2102.09690> | Content-free calibration, measured in section 4. |
| Ari Holtzman, Peter West, Vered Shwartz, Yejin Choi, Luke Zettlemoyer. *Surface Form Competition.* 2021. <https://arxiv.org/abs/2104.08315> | Why raw option scores mislead. |
| Saibo Geng, Hudson Cooper, Michał Moskal, Samuel Jenkins, Julian Berman, Nathan Ranchin, Robert West, Eric Horvitz, Harsha Nori. *JSONSchemaBench.* 2025. <https://arxiv.org/abs/2501.10868> | Coverage test for `pkg/grammar`. It does not test whether answers are right. |
| Wei Song, Yuxin Cao, Ziqi Ding, Xiao Cheng. *GPU-Resident Speculative Decoding for In-Browser LLM Inference with WebGPU.* 2026. <https://arxiv.org/abs/2610.39761> | Adverse: naive speculation is slower than plain decoding on weak client GPUs. |

---

## 3. Hardware probe on Blood 0.0.23

### 3.1 What the compiler emits **[M]**

| Blood call | WASM result | Verdict |
|---|---|---|
| `std.simd.u8x16.swizzle` | exactly **one `i8x16.swizzle`**, no masking around it | Use it |
| `std.simd.i16x16.madd` after `widen_i8` | `i32x4.dot_i16x8_s` | **Best int8 dot. Use it.** |
| `std.simd.i8x16.sdot` | `extmul` + `extadd_pairwise` + **2 extra shuffles per vector** | Avoid in WASM |
| `std.simd.f32x4.fma` | **scalarised**: 16 `f32x4.extract_lane` | **Never use in WASM.** Write `a * b + c`. |
| `std.simd.i32x4.to_f32` | one `f32x4.convert_i32x4_s` | Fine |
| `std.f32.exp`, `sin`, `cos`, `.sqrt()` and the `std.f64` versions | compiled in; `imports: []` | Fine |
| `BLOOD_CPU=-mrelaxed-simd` | output file is **byte-identical** to the default build | No relaxed SIMD is emitted. Good for determinism. |

The `fma` trap is the likely reason `elberacasa/llama.blood` is slow in WASM. Its README lists `f32x4.fma` among its kernels, and its binary shows the matching pattern.

### 3.2 Whole-model speed **[M]**

SmolLM2-135M-Instruct Q8_0, real weights, one thread, 37-token chat prompt, 60 generated tokens (the competitor stops at end-of-text after 7, so its median covers few steps). **I measured twice and the laptop was slower the second time**, and I do not know why (CPU load read 4% at the start), so both sessions are shown. Engines were interleaved in session B. Compare within a session only.

| Engine | Decode, median | Prefill | Heap allocations |
|---|---:|---:|---:|
| **This probe, SIMD128** | **61.3 tok/s (A), 45–50 (B)** | 81 (A), 53–64 (B) | **0** |
| This probe, `--opt z` | 51.1 (A), 35–37 (B) | 40–45 (B) | 0 |
| This probe, SIMD off | 22.4 (A), 13–15 (B) | 18 (B) | 0 |
| This probe, native AVX2 DLL | 92 (A), 68–74 (B) | – | – |
| `elberacasa/llama.blood` WASM | 26.0–27.5 (A), 14.6–18.4 (B) | 47 (A), 31–32 (B) | not measured |

- Against the competitor the ratio is about 2.2× in session A and 2.8× in session B.
- Zero allocations was read from `std.perf.heap_allocs()` before and after the run.
- The competitor supports many models and formats, and mine supports one. A specialised engine should win. The gap also has a specific cause (section 3.1) that they could fix in a day. **Do not build the launch on this lead.**
- I did not run llm-wasm or wllama locally. On published numbers llm-wasm would probably beat this probe.

**Is it correct, or only consistent?** Compared with Hugging Face fp32 over 384 positions of mixed text: 95.8% top-1 agreement, mean KL 0.0051 nats, perplexity 35.69 against 35.86. That is normal Q8_0 behaviour. **[M]**

### 3.3 Matrix kernels **[M]**

Billions of multiply-accumulates per second, median. All integer kernels returned exactly equal results before timing.

| Matrix (rows × cols) | int8 dot | **Ternary LUT (`swizzle`)** | Q8_0 | Q4_0 | Fair JS int8 |
|---|---:|---:|---:|---:|---:|
| 1536 × 576 | 12.6–15.5 | **21.4–24.4** | 8.6–10.7 | 9.6–10.9 | 1.3–1.6 |
| 576 × 1536 | 12.1–15.2 | **15.6–19.9** | 8.5–11.6 | 9.6–11.9 | 1.4–1.7 |
| 6144 × 2048 | 10.2–12.3 | **19.9–27.5** | 7.5–10.6 | 7.7–11.2 | 1.3–1.7 |
| 1536 × 576, SIMD off | 3.0–3.3 | 0.21–0.23 | 2.4–2.9 | 2.6 | 1.4 |

Ranges cover two sessions. In milliseconds, 1536 × 576 took 0.066–0.070 for int8, 0.041 for the lookup kernel and 0.65–0.69 for JS (session B).

- The lossless ternary lookup kernel beats Blood's own best int8 dot by about 1.3–2.2×, using 2 bits per weight instead of 8.
- With SIMD off, the lookup kernel is about 15× slower than the int8 one. It is only useful with `swizzle`.
- The integer JS loop is a fair scalar baseline: `Int8Array`, 4× unrolled, `|0` arithmetic.
- **Not measured:** a full ternary model. No small ternary model is available that would make this matter for SmolLM2-135M.

### 3.4 Sizes **[M]**

| Build | Raw | Gzip | Imports |
|---|---:|---:|---:|
| SIMD, `--opt 3 --lto thin` | 32,818 B | 12,231 B | 0 |
| SIMD, `--opt z --lto thin` | 20,214 B | 8,894 B | 0 |
| SIMD off, `--opt 3` | 43,409 B | 16,901 B | 0 |

Gzip size varies slightly by tool: the same SIMD file gave 12,086 B with command-line `gzip -9`. I rebuilt the SIMD module from the source printed in Appendix B. The file was byte-identical, and it reproduced the 303-vector hash.

These include the forward pass, RoPE, softmax, KV arena and four benchmark kernels. They exclude the tokenizer, GGUF parser and grammar, which were in JavaScript for the probe.

### 3.5 Determinism **[M]**

Three prompts, 303 steps, all 49,152 logits hashed at every step:

| Runtime | Result |
|---|---|
| Chrome 159, headless, Web Worker, hash by WebCrypto | same as below |
| Edge 159, headless, Web Worker | same as below |
| Node V8 (default tiers) | `8183e5464a0f3a25b64c7be7090fe1c8` |
| Node V8 `--liftoff-only` | same |
| Bun 1.5.0 (JavaScriptCore) | same |
| SpiderMonkey shell, Firefox 162.0.2 | same |
| wasmtime (Cranelift) | same |
| SIMD-off WASM in V8 | same |
| Native DLL, default CPU (AVX2) | same |
| Native DLL, `x86-64-v2` | same |
| Native Linux ARM64 build in Unicorn 2.1.4 (QEMU core) | **303 of 303** logit vectors equal to the x86 DLL, compared step by step |

A 37-token prompt run also matched with the `--opt z` build.

**Limits, stated plainly:**

- Everything ran on **one Intel x86 CPU**. ARM64 was tested only as native code **in an emulator**. No real ARM chip was tested, and no browser on ARM. That is still the first gate in the build plan.
- The ARM64 binary contains **no fused multiply-add instructions at all** (`fmla`, `fmadd` and relatives: 0 in the whole file). Fusing is the usual reason ARM and x86 floats differ, so this is a good sign.
- Chrome and Edge were tested headless. Firefox and Safari were tested only as engine shells (SpiderMonkey, and JavaScriptCore inside Bun).
- Single-threaded only.

**Controls:**

| Control | Result |
|---|---|
| PyTorch fp32, same prompt: 1, 2, 4 threads, batch of 2 | four different hashes |
| PyTorch KV-cached against full pass, first 64 positions | different hash, max logit difference 5.3e-5 |
| `Math.exp/sin/cos/pow/tanh/log` over 400,000 inputs in V8, JSC, SpiderMonkey | f64 bits differ between engines in every function. After rounding to f32, all agreed on this sample. |
| Flip the lowest bit of one random weight, 16 trials, 57 steps | **13 of 16 changed the logits. 8 of 16 left the visible text unchanged.** |

The last row matters twice. A receipt over logits catches changes that a reader cannot see. It also **missed 3 of 16**, because that weight did not affect those outputs. So the receipt must hash the weights as well as the logits.

### 3.6 Forking the KV cache **[M]**

Each token owns one slot in a flat arena. A branch is a list of slot numbers, so forking copies the list and no keys or values.

| Quantity | Value |
|---|---:|
| Fork cost at depth 46 | 75 ns |
| KV data per token | 46,080 B (f32) |
| KV copy avoided per fork at that depth | 2,119,680 B |
| Branches re-expanded in another order, other slots | bit-identical |
| Branch against a fresh full recompute | bit-identical (3 of 3) |
| Step time at depth 16 / 256 / 512 | 15.9 / 18.5 / 24.6 ms |

### 3.7 Compiler traps to design around

1. `f32x4.fma` and `i8x16.sdot`, as above.
2. A `mut [T]` parameter cannot be sub-sliced mutably. `x.slice_mut(a, b)` exists on `Vec`, not on slices. Pass an output offset instead.
3. `@export` functions cannot be called from ordinary Blood code. Put logic in a `priv fn` and keep the export thin.
4. The scalar build is **larger** than the SIMD build, because LLVM unrolls. Do not present "scalar" as the small option.
5. `ffi.common.ld_flags` with `--export-memory` breaks native `blood test`. Memory is exported by default (hub note from RIS-17).
6. Refresh typed-array views after `memory.grow`. Allocate everything once at load.
7. Prefill here is one token at a time. A batched version is the largest easy speed win, but it must keep the per-row order of float additions or it will change the bits.

---

## 4. Did better decoding demolish an eval? The measured answer

I scored every option exactly, then compared four decoders on the same model outputs. The scoring rules were in the script before I saw any result. The models ran in PyTorch fp32.

- **Greedy constrained:** pick the best allowed token at each step. This is what grammar masking does.
- **Exact MAP:** the most probable complete option, found by best-first search.
- **Calibrated:** exact score minus the score under a content-free prompt ("N/A"). It uses no labels.

Accuracy in %, N = 200 per row. The p-values are exact McNemar tests against greedy, not corrected for multiple comparisons.

| Task | Model | Greedy constrained | Exact MAP | Content-free calibrated | Batch calibrated | Greedy ≠ MAP |
|---|---|---:|---:|---:|---:|---:|
| BFCL v3 `multiple` | SmolLM2-135M | 48.5 | 56.0 (p=0.024) | 75.0 (p=1.3e-08) | – | 25.0% |
| BFCL v3 `multiple` | SmolLM2-360M | 57.5 | 57.0 (p=1.00) | 70.0 (p=0.0041) | – | 9.5% |
| BFCL v3 `multiple` | Qwen2.5-0.5B | 83.5 | 84.0 (p=1.00) | 90.0 (p=0.035) | – | 1.5% |
| BFCL v3 `live_multiple` | SmolLM2-135M | 38.5 | 33.0 (p=0.14) | 47.0 (p=0.075) | – | 36.5% |
| AG News | SmolLM2-135M | 50.0 | 48.0 (p=0.29) | 43.0 (p=0.21) | 57.5 (p=0.096) | 5.5% |
| AG News | Qwen2.5-0.5B | 45.5 | 44.0 (p=0.65) | 68.0 (p=1.9e-06) | 66.5 (p=2e-06) | 16.0% |

Trivial baselines on the tool tasks (no model at all):

| Task | Random | Always first | **Word overlap** | Word overlap, idf-weighted |
|---|---:|---:|---:|---:|
| BFCL v3 `multiple` (N=200) | 38.4 | 36.5 | **90.5** | 91.0 |
| BFCL v3 `live_multiple` (all 1,052 usable items) | 30.2 | 35.9 | **67.4** | 69.0 |

- The metric is **tool-name choice only**. It is not the official BFCL score, which also checks arguments.
- `multiple` uses the first 200 items. `live_multiple` and AG News use a random 200 with a fixed seed.
- **Same decisions inside Blood WASM:** for 10 of the 135M `multiple` items, the Q8_0 Blood engine picked the same option as PyTorch fp32 in 10 of 10 cases, for both exact MAP and calibrated scoring. The largest difference in one option's log-probability was 1.22, which is the cost of 8-bit weights. Median 1.4 s per decision with the tool list already cached. **[M]**
- **Not run:** SmolLM2-1.7B, and Banking77. I started Banking77 but stopped it for time and saw no result. All tasks with a result are in the table.

**What this supports**

- Greedy constrained decoding chose a different tool from the model's own best answer in **25%** of cases for the 135M model on `multiple`.
- **Calibration does most of the work, not search.** On that task, exact search alone added 7.5 points (p = 0.024). Calibration brought the total to 26.5 points (p ≈ 1.3e-8).
- Calibration lifted SmolLM2-360M from 57.5% to 70.0% (p = 0.004). The calibrated 135M model (75.0%) scored above it, but that is one task and I did not test that gap for significance.
- Calibration also gave Qwen2.5-0.5B a large gain on AG News, 45.5% to 68.0% (p ≈ 2e-6).

**What this refutes**

- **"135M beats a 10× model" is false here.** Qwen2.5-0.5B, only 3.7× larger, beat it with plain greedy decoding.
- **The benchmark split is nearly solved by word overlap** (90.5%). A reviewer will find that in minutes.
- **It does not transfer cleanly.** For the 135M model on AG News, exact MAP was 2 points below greedy, content-free calibration was 7 points below (p = 0.21), and batch calibration's gain was not significant (p = 0.10).
- **Exact search alone changed little for Qwen2.5-0.5B**: +0.5 and −1.5 points, neither significant.
- **On the harder `live_multiple` split the 135M model stays weak.** Exact MAP was 5.5 points below greedy (p = 0.14). Calibration reached 47.0%, 8.5 points above greedy, which is not significant (p = 0.075) and far below word overlap at 67.4%.

**Decision:** decoding quality is a feature with an honest chart, not the headline.

---

## 5. Five concepts

Paper numbers refer to section 2. Build plans are ordered steps with a stop rule. None of the products exists yet.

### Idea 1: WITNESS, the answer you can re-compute (flagship)

- **Hook:** "This AI answer has a link. Click it and your browser re-computes every number behind it, then lands on the same hash as my server. 12 KB engine core. No GPU."
- **Papers:** 9, 16, BitExact LLM, DiFR, and the Thinking Machines post.
- **Public eval:** BFCL v3 `multiple` and `live_multiple`, published with a replay link on every row.
- **Honest expected lift:** no accuracy gain. The target is 100% of rows reproducing exactly on every supported machine. Anything less is a failure.
- **Why Blood:** one source gives the native server and the browser auditor, with identical bits, no imports, no allocations and no unsafe code. **[M on x86, plus emulated ARM64]**
- **Adoption:** people who publish evals; teams filing LLM bug reports ("here is the exact failure"); on-device decisions that need an audit trail.
- **Build plan:** section 6.9.

### Idea 2: CERTAIN, typed decisions with a certificate

- **Hook:** "In 25% of our tests, JSON mode returned a tool that the model itself rated lower than another one. This returns the model's true top choice, and shows that nothing else beats it."
- Two limits must sit beside that hook. It describes SmolLM2-135M on 200 BFCL `multiple` items; for Qwen2.5-0.5B the figure was 1.5%. And **the model's top choice is not always the better answer**: on `live_multiple` it scored 5.5 points below greedy.
- **Papers:** 5, 7, 8, 10, 11, with Pachet and Roy, and Stahlberg and Byrne, as warnings.
- **Method:** best-first search over the option trie. Log-probability can only fall as a path grows, so when a finished option reaches the top of the queue, no other option can beat it. The remaining queue is the certificate. Then subtract each option's content-free score.
- **Public eval:** BFCL v3 `multiple` and `live_multiple`, tool-name accuracy, always beside the word-overlap baseline.
- **Honest expected lift:** already measured in section 4. The certificate alone gave between +7.5 and −5.5 points. Calibration gave between +26.5 and −7. Word overlap still beats the 135M model on both splits.
- **Why Blood:** forks cost 75 ns and are bit-identical, so the certificate can itself be replayed.
- **Adoption:** a small function, `choose(options, prompt)`, for local tool routing and form filling. It returns the choice, a probability and the runner-up, so an app can ask the user when the two are close.
- **Build plan:** (1) option trie and queue in Blood; (2) match the PyTorch choices on all 200 items; (3) calibration; (4) add word overlap as a feature. *Stop if the combined score does not beat word overlap alone on `live_multiple`.*

### Idea 3: COUNTERFACTUAL, time travel with zero noise

- **Hook:** "Change one word, one weight or one neuron at token 12. Every difference you see was caused by your edit, because the baseline repeats to the last bit."
- **Papers:** 14, 15, and LensLapse as prior art for the lens view.
- **Method:** fork at any token, edit the text or add a steering vector at one layer, then compare the two branches number by number.
- **Public eval:** BLiMP (`nyu-mll/blimp`), a set of sentence pairs with a minimal grammatical difference. Each pair is a ready-made one-edit counterfactual.
- **Honest expected lift:** none in accuracy. The pass condition is that a null edit gives a difference of exactly zero on every pair. PyTorch's cached and full passes differed by up to 5.3e-5 in my test.
- **Why Blood:** exact zero only means something with bit-exact replay, and cheap forks make many edits practical.
- **Adoption:** interpretability teaching, prompt debugging, and a "why did it change?" view inside WITNESS.
- **Build plan:** (1) `forward_layer` with an optional vector; (2) null-edit test on BLiMP; (3) a two-branch difference view. *Stop at step 3 if steering a 135M model gives gibberish, and keep only text and weight edits.*

### Idea 4: TRIT, a 2-billion-parameter ternary model on one CPU core in a tab

- **Hook:** "A 2B-parameter LLM in a browser tab whose big matrix products are table lookups, not multiplications."
- **Papers:** 1, 2, 3, 4.
- **Model:** `microsoft/bitnet-b1.58-2B-4T-gguf`, 1,187,801,280 B, CORS open **[M]**.
- **Public eval:** ARC-Easy, against bitnet.cpp on the same file.
- **Honest expected lift:** no accuracy gain, only parity with bitnet.cpp. Speed **[E]**: about 2.1 billion MACs per token at 25 GMAC/s is 80–90 ms, or 11–12 tok/s, before attention and the output layer. That is a ceiling, not a forecast.
- **Why Blood:** the exact lookup kernel already works through `swizzle` **[M]**. Integer sums are exact in any order, so this path is also the safest for receipts.
- **Adoption:** people who want a more capable private model without WebGPU. The 1.2 GB download limits it to repeat users with a cached file.
- **Build plan:** (1) reader for the `i2_s` layout; (2) one layer against bitnet.cpp; (3) full model; (4) receipts. *Stop after step 2 if the measured layer time implies less than 5 tok/s.*

### Idea 5: AIRGAP, a local firewall that shows its reasoning

- **Hook:** "Your prompt was blocked. Here is the exact computation that blocked it, and it never left your laptop."
- **Papers:** 5, 6, 11.
- **Method:** rules first (checksums, and patterns from `pkg/regex`), then CERTAIN on a small fixed label set, then a receipt. The page's content security policy blocks all network access after load.
- **Public eval:** `gretelai/gretel-pii-masking-en-v1` (60,000 rows) for personal data and `deepset/prompt-injections` (546 train, 116 test) for injection. The second is small, so its confidence intervals will be wide.
- **Honest expected lift:** unknown. Report recall at a 1% false-positive rate, against a rules-only baseline. Section 4 suggests simple rules may win.
- **Why Blood:** the zero-import module cannot reach the network by itself, and each decision can be replayed exactly in an appeal.
- **Adoption:** browser extensions and internal tools that handle confidential text.
- **Build plan:** (1) rules only, measured; (2) add the model; (3) receipts and extension. *Stop at step 1 if the model adds less than 5 points of recall at the same false-positive rate, and ship the rules.*

### Rejected

| Idea | Reason |
|---|---|
| "Smallest" or "fastest" WASM LLM | llm-wasm is 24 KB and faster on published numbers. |
| JSONSchemaBench "demolition" | It measures schema coverage. Validity is guaranteed by construction, so 100% proves little. |
| Browser drafter for a cloud LLM | Each round needs a network trip. Cloud APIs rarely expose what verification needs. |
| Multi-model consensus arena | Several downloads, and small models share the same mistakes. |
| 135M code repair with Best-of-N | Needs a non-trivial base success rate. I have no evidence that 135M reaches one. |

---

## 6. The flagship in detail: BLOOD-LLM WITNESS

### 6.1 The 20-second demo

1. The page shows a short answer and a hash. The badge says **"Not checked yet"**.
2. The visitor clicks **Check it myself**. The model loads, and a grid fills in as each token matches.
3. The badge turns to **"Every number matches. Computed on your machine."** Show the real count, which is 49,152 per token.
4. A **Tamper** button flips one bit of one weight. The text often looks identical, but the grid turns red at the first mismatch.
5. A second panel replays the PyTorch control: one prompt, four hashes.

Step 4 is the moment people will share. Choose a flip that is known to keep the text and change the hash, and say so on the page.

### 6.2 What a receipt proves, and what it does not

| Claim | Covered? |
|---|---|
| These weights, this prompt and this binary give this output | **Yes**, by re-running it |
| The server really loaded the weights it named | **Not strictly.** It shows the output is what those weights give. 3 of my 16 weight flips left every logit unchanged. |
| The answer is true | **No** |
| The prompt is what the user really typed | **No**, unless the user signs it |
| Works for GPT-class cloud models | **No.** The provider must run this engine on a CPU. |

Never write "proof" without "re-computable". This is not a zero-knowledge proof and gives no privacy from the verifier.

### 6.3 Models (all CORS-open, sizes measured today)

| Use | File | Bytes |
|---|---|---:|
| Instant demo | `ggml-org/models/resolve/main/tinyllamas/stories260K.gguf` | 1,185,376 |
| Light demo | `ggml-org/models/resolve/main/tinyllamas/stories15M-q4_0.gguf` | 19,077,344 |
| **Main** | `bartowski/SmolLM2-135M-Instruct-GGUF/resolve/main/SmolLM2-135M-Instruct-Q8_0.gguf` | 144,811,360 |
| Smaller main | same repo, `SmolLM2-135M-Instruct-Q4_0.gguf` | 91,893,088 |
| Quality step | `Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q8_0.gguf` | 675,710,816 |
| Idea 4 | `microsoft/bitnet-b1.58-2B-4T-gguf/resolve/main/ggml-model-i2_s.gguf` | 1,187,801,280 |

Prefix each with `https://huggingface.co/`. Pin a commit hash in place of `main` before launch. Two header facts that matter: the "Q4_0" SmolLM2 file mixes Q4_0, **Q4_1** and Q8_0 tensors, and `stories15M-q4_0` has a Q8_0 output layer. A Q4_0-only loader will fail on both.

### 6.4 Architecture

```text
             one Blood source tree (no unsafe, no imports, no allocations per token)
   ┌───────────────────────────────────────────────────────────────────────────┐
   │ kernel   int8 dot · ternary LUT · norm · softmax   (fixed addition order)  │
   │ model    forward(token, path)                                              │
   │ kvtree   flat slot arena; a branch is a list of slots                      │
   │ choose   greedy · integer-seeded sampling · CERTAIN search                 │
   │ receipt  per-step and per-layer SHA-256 chain                              │
   └───────────────┬───────────────────────────────────────────┬───────────────┘
        native build (server, CLI, CI)                  wasm32 build (browser)
                   └──────────── receipt.json ─────────────────┘
                              must match bit for bit
```

**Receipt fields:** engine source commit and WASM hash, GGUF SHA-256, tokenizer hash, prompt token IDs, sampler and seed, output token IDs, and one 32-byte hash per step. Each step hash covers the previous hash, the token and the raw logit bytes. Reject any NaN, because WASM leaves NaN bits unspecified.

**Three ways to check:**

| Mode | Work | What it catches |
|---|---|---|
| **Full replay** (default) | every token; about 2.3–3 s for a 100-token answer after a 37-token prompt **[E, from 16–22 ms per step]** | any change to any logit |
| **Dispute** | two parties disagree; find the first differing step, then the first differing layer | the exact faulty operation |
| **Layer spot check** | download **one layer** (3,760,128 B in Q8_0) with an HTTP Range request, then re-run one layer step | errors in that sampled unit only |

- Hugging Face returned `206 Partial Content` with open CORS for a range request on the main file **[M]**. One layer step took 0.38 ms at depth 100 **[M]**.
- The spot check also needs that layer's input and its KV history from the prover. If a fraction *f* of units is wrong, *k* random checks catch it with probability 1 − (1 − *f*)^*k*. **One single wrong unit will usually escape.** The prover must commit before the verifier picks.
- Credit Verde and BitExact LLM for the dispute design.

### 6.5 Blood WASM ABI

Slices are passed as `(pointer, element count)`. All buffers are allocated once.

```text
// EXISTS in the probe (Appendix B). Buffer sizes are for SmolLM2-135M, in elements.
rope_init(mut cs: [f32], max_pos: u32)                 // cs: max_pos * 64
forward(
  q: [i8],            // all int8 weights: 134,479,872
  sw: [f32],          // one scale per 32 weights: 4,202,496
  norms: [f32],       // 61 * 576
  cs: [f32],          // rope table: max_pos * 64
  mut kk: [f32],      // keys:   cap * 30 * 192
  mut vv: [f32],      // values: cap * 30 * 192
  path: [u32],        // ancestor slots, root to self; forking = another path
  mut f: [f32],       // residual stream scratch: 4,096
  mut sm: [f32],      // softmax scratch: cap
  mut xq: [i8],       // quantised activations: 1,536
  mut xs: [f32],      // activation scales: 48
  mut logits: [f32],  // 49,152
  token: u32, cap: u32, layers: u32, want: u32) -> u32
allocs() -> u64
// automatic exports: memory, blood_alloc(size, align), blood_free, __wasm_call_ctors, __blood_last_trap_ptr

// PLANNED
witness_abi_version() -> u32
model_open(gguf: [u8]) -> i32                         // uses pkg/gguf; negative = error
forward_layer(<the buffers above>, layer: u32, x_in: [f32], mut x_out: [f32]) -> i32
step_hash(prev: [u8], token: u32, logits: [f32], mut out32: [u8]) -> i32
choose_greedy(logits: [f32]) -> u32
choose_seeded(logits: [f32], seed: u64, step: u32) -> u32
certain_score(logits: [f32], tokens: [u32], mut out: [f32]) -> i32
```

In WASM each slice is two `i32` values, so `forward` takes 28 parameters. `std.crypto` is documented as unaudited, so the browser should also check hashes with WebCrypto.

### 6.6 Size budget

| Part | Gzip |
|---|---:|
| Engine core | 12.2 KB **[M]** |
| Tokenizer, `pkg/gguf`, SHA-256, sampler | 10–20 KB **[E]** |
| `pkg/grammar`, separate lazy module | unknown; build it before quoting a number |

Launch gate: core module at or below 40 KB gzip. Publish whatever the real number is. Always show llm-wasm's 24 KB raw beside it.

### 6.7 Comparison methodology

- **Same file, same prompt IDs, same thread count.** Separate worker for each engine. Warm up, then interleave runs and report the median and p95.
- **Engines:** WITNESS SIMD, WITNESS SIMD-off, JS, `elberacasa/llama.blood`, llm-wasm and wllama. Show rows we lose.
- **Fair JS:** `Int8Array` weights, `Float32Array` state, 4× unrolled loops, same algorithm, own worker.
- **Fidelity:** KL and top-1 agreement against llama.cpp on the same GGUF, not only against fp32.

### 6.8 Automated evaluation suite

| ID | Test | Pass condition |
|---|---|---|
| E1 | Bit identity: Chrome, Firefox and Safari on x86-64 and ARM64; native on Linux x86-64, Linux ARM64, macOS ARM64 and Windows | **100% equal, 10,000+ steps** |
| E2 | Tamper: change a weight, prompt token, seed or output token | 100% caught once the weight hash is checked |
| E3 | Fidelity against llama.cpp | top-1 ≥ 95%, mean KL ≤ 0.02 |
| E4 | Allocations per token | 0 |
| E5 | Imports | `[]` |
| E6 | Speed table from 6.7 | published in full, wins and losses |
| E7 | **Receipted eval:** BFCL multiple and live-multiple, every item with a link that re-runs it | published score = re-run score, with bag-of-words and random baselines beside it |
| E8 | Fork: any order, any slots | identical to linear recompute |

**E7 is the honest version of "demolish the benchmarks".** We do not claim the best score. We publish the only table where a stranger can click a row and re-compute it in a browser. The Constraint Tax result, one model scoring differently on two servers, shows why that matters.

### 6.9 Build order, with stop rules

1. **ARM64 gate.** The emulated run already passes. Now run the existing probe on a hosted ARM64 Linux runner, an Apple Silicon Mac and a phone browser. *If any bit differs, find the operation and fix it. If it cannot be fixed, drop the native claim and ship browser-to-browser only.*
2. **Engine package.** Move the probe into the repo with tests: kernels against scalar loops, prefill against decode, fork against linear.
3. **Receipts and native CLI.** `witness run`, `witness check`.
4. **Batched prefill** that keeps the bits. *Stop if the hash changes. Correct bits beat speed.*
5. **Web page** with Check and Tamper.
6. **Receipted eval table** (E7).
7. **CERTAIN** as a feature, with section 4's chart, losses included.

---

## 7. How a hostile reviewer will attack this

| Attack | Answer |
|---|---|
| "WASM is deterministic anyway." | Yes, and we say so. The new part is native = browser, on unmodified weights, packaged as a link. |
| "BitExact, tritify and samebit did this." | They did cross-chip determinism, mostly by converting the model to integers. I found no browser re-execution in them. We cite them. |
| "FlashProve and exact-llm verify in a browser." | They check a proof or a trace without the weights, which scales to much larger models. We re-run the model, with no proof system and no co-operating prover. Different trade-off. |
| "135M is a toy." | True. The method works for any model a CPU can run. The Qwen 0.5B step is planned, not tested. |
| "You only tested x86." | Native ARM64 code matches in an emulator, and the binary has no fused operations. **No real ARM chip has been tested.** It is gate 1. Do not launch before it passes. |
| "Your engine is not the fastest." | Correct. We publish the table. |
| "Who needs it?" | Eval authors, bug reporters, on-device audit trails. It is not for GPU cloud serving. |
| "EU AI Act?" | Do not use it as a selling point. Article 12 asks for logs, not replay, and commentary says the high-risk date moved to December 2027. I read secondary sources only. |

### Launch readiness

- **Ready:** the core result is measured, and the source to reproduce it is in this file.
- **Missing:** a real ARM chip, real Safari and Firefox, receipts, and the web page. Do not submit it for the 9.0 review before gates 1, 2, 3, 5 and 6 pass.
- **What would sink it:** an ARM64 mismatch that cannot be fixed, or someone shipping the same link-based demo first. A zero-import Blood LLM engine appeared only two days ago, so the second risk is real.

---

## 8. Sources

Papers are linked in section 2. Every link in sections 0–8 returned HTTP 200 on 2026-12-26. Projects:

- <https://github.com/elberacasa/llama.blood>
- <https://github.com/Traves-Theberge/llama.blood>
- <https://github.com/Heman10x-NGU/llama.blood>
- <https://github.com/bruce3401/llm.blood>
- <https://github.com/vixhal-baraiya/microgpt-blood>
- <https://github.com/siaf/llm-wasm> and its `docs/white-paper.md`
- <https://github.com/ngxson/wllama>, <https://github.com/mlc-ai/web-llm>, <https://github.com/huggingface/transformers.js>, <https://github.com/huggingface/candle>
- <https://github.com/mlc-ai/xgrammar>, <https://github.com/guidance-ai/llguidance>, <https://github.com/microsoft/T-MAC>, <https://github.com/microsoft/BitNet>
- <https://github.com/anomalyco/blood> (`pkg/gguf`, `pkg/blas`, `pkg/grammar`)
- <https://github.com/s-JoL/FlashProve-Next>, <https://github.com/novain-shibu/exact-llm>, <https://github.com/Shakhtar-Sankur/samebit>
- <https://github.com/imsudip45/browser-llm-fidelity>, <https://github.com/tokenspectra/reproducible-ai>, <https://pypi.org/project/verievals/>
- Certunda <https://arxiv.org/abs/2612.12468>, Unison <https://arxiv.org/abs/2612.08359>, tritify <https://arxiv.org/abs/2611.13730>, ARC <https://arxiv.org/abs/2603.24904>, FlashProve-Next <https://arxiv.org/abs/2611.33741>, LLM-42 <https://arxiv.org/abs/2601.17768>, opML <https://arxiv.org/abs/2401.17555>, LensLapse <https://arxiv.org/abs/2611.41539>, TreeCoder <https://arxiv.org/abs/2511.22277>
- <https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/>
- WASM nondeterminism list: <https://github.com/WebAssembly/design/blob/main/Nondeterminism.md>
- BFCL data: <https://huggingface.co/datasets/gorilla-llm/Berkeley-Function-Calling-Leaderboard>

---

## Appendix A. How to reproduce

```text
PATH: ~/.blood/bin and C:\Program Files\LLVM\bin
cd engine      # package.blood: name "llmengine", ffi.symbols ["*"]; src/main.blood below
blood build llmengine --target wasm32-unknown-unknown --emit cdylib --release --opt 3 --lto thin -o simd.wasm
BLOOD_CPU=-mno-simd128 <same command> -o scalar.wasm
blood build llmengine --emit cdylib --release --opt 3 --lto thin -o native.dll          # AVX2 host CPU
BLOOD_CPU=x86-64-v2 <same command> -o native_v2.dll
blood build llmengine --target aarch64-unknown-linux-musl --emit staticlib --release --opt 3 -o arm.a
ld.lld -shared --gc-sections -u forward -u rope_init --export-dynamic-symbol=forward \
  --export-dynamic-symbol=rope_init -z undefs -o arm/eng.so --whole-archive arm.a
llvm-objdump -d eng.so | grep -cE 'fmla|fmls|fmadd|fmsub'                                # 0
```

Raw output from the last session (B):

```text
simd.wasm    prefill 64.2 / 53.2 / 57.3 tok/s   decode median 20.11 / 22.10 / 21.47 ms   allocs 0   logits 7e587505b574c446
simd_z.wasm  prefill 44.8 / 40.4 / 42.1 tok/s   decode median 27.34 / 28.78 / 28.30 ms   allocs 0   logits 7e587505b574c446
scalar.wasm  prefill 18.3 / 18.4 / 18.5 tok/s   decode median 79.03 / 68.48 / 68.07 ms   allocs 0   logits 7e587505b574c446
elberacasa   prefill 31.4 / 32.3 / 31.5 tok/s   decode median 68.67 / 59.74 / 54.33 ms
native.dll     vectors 303 sha256 8183e5464a0f3a25b64c7be7090fe1c8 median 13.43 / 14.72 ms
native_v2.dll  vectors 303 sha256 8183e5464a0f3a25b64c7be7090fe1c8 median 21.06 ms
chrome 159     vectors 303 sha256 8183e5464a0f3a25b64c7be7090fe1c8 median 21.2 ms
edge 159       vectors 303 sha256 8183e5464a0f3a25b64c7be7090fe1c8 median 20.8 ms
tamper: rerun identical true; one-bit flips caught 13/16; visible text unchanged 8/16; one layer-step at depth 100: 0.387 ms
relocs {1027: 2, 1031: 28, 1025: 35, 1026: 3} rope table identical True
first step s 2.6 same True
prompt 0 len 37 steps 101 bit-identical 101 arm64 53db65fdaf9ccb68 x86 53db65fdaf9ccb68 libc stubs called {'_setjmp': 102, 'memset': 6565} s 305.2
relocs {1027: 2, 1031: 28, 1025: 35, 1026: 3} rope table identical True
first step s 2.7 same True
prompt 1 len 40 steps 104 bit-identical 104 arm64 f83175dfebf048d7 x86 f83175dfebf048d7 libc stubs called {'_setjmp': 105, 'memset': 6760} s 313.1
relocs {1027: 2, 1031: 28, 1025: 35, 1026: 3} rope table identical True
first step s 2.6 same True
prompt 2 len 34 steps 98 bit-identical 98 arm64 fbb593fbf22ec220 x86 fbb593fbf22ec220 libc stubs called {'_setjmp': 99, 'memset': 6370} s 298.3
```

`rope_init` builds its table with Blood's own `exp`, `sin` and `cos`. The ARM64 test calls two C functions (`_setjmp`, `memset`), which the harness supplies. I deleted the scratch folder after writing this file. Model weights and BFCL data can be downloaded again from the links above.

## Appendix B. Probe source

<details><summary>Engine: `engine/src/main.blood`</summary>

```blood
// int8 dot of 32-wide blocks with per-block scales: sum_b sw[b]*sx[b]*<w_b,x_b>
@inline(always)
@overflow(wrap)
priv fn dot32(q: [i8], at: u64, x: [i8], xat: u64) -> simd<i32, 4> {
    let a0 = std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(q, at))
    let b0 = std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(x, xat))
    let a1 = std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(q, at + 16u64))
    let b1 = std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(x, xat + 16u64))
    let s = std.simd.i16x16.madd(a0, b0) + std.simd.i16x16.madd(a1, b1)
    let arr = std.simd.i32x8.to_array(s)
    std.simd.i32x4.from_array([arr[0], arr[1], arr[2], arr[3]]) + std.simd.i32x4.from_array([arr[4], arr[5], arr[6], arr[7]])
}

@overflow(wrap)
@inline(never)
priv fn gemv_q8(q: [i8], sw: [f32], x: [i8], sx: [f32], mut y: [f32], yo: u64, rows: u64, cols: u64) {
    let nb = cols / 32u64
    let qv = q[0u64..rows * cols]
    let xv = x[0u64..cols]
    let swv = sw[0u64..rows * nb]
    let sxv = sx[0u64..nb]
    for r in 0u64..rows {
        let acc = std.simd.f32x4.splat(0.0)
        for b in 0u64..nb {
            let i = dot32(qv, r * cols + b * 32u64, xv, b * 32u64)
            acc = acc + std.simd.i32x4.to_f32(i) * std.simd.f32x4.splat(swv[r * nb + b] * sxv[b])
        }
        y[yo + r] = std.simd.f32x4.reduce_add(acc)
    }
}

// Q4_0 blocks: 16 packed bytes (low nibble = first 16 weights), value = nibble - 8.
@overflow(wrap)
@inline(never)
priv fn gemv_q4(q: [u8], sw: [f32], x: [i8], sx: [f32], mut y: [f32], rows: u64, cols: u64) {
    let nb = cols / 32u64
    let qv = q[0u64..rows * nb * 16u64]
    let xv = x[0u64..cols]
    let swv = sw[0u64..rows * nb]
    let sxv = sx[0u64..nb]
    let m = std.simd.u8x16.splat(15u8)
    let four = std.simd.u8x16.splat(4u8)
    let eight = std.simd.i16x16.splat(8i16)
    for r in 0u64..rows {
        let acc = std.simd.f32x4.splat(0.0)
        for b in 0u64..nb {
            let raw = std.simd.u8x16.load_slice(qv, (r * nb + b) * 16u64)
            let a0 = std.simd.i16x16.widen_u8(raw & m) - eight
            let a1 = std.simd.i16x16.widen_u8(raw >> four) - eight
            let b0 = std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(xv, b * 32u64))
            let b1 = std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(xv, b * 32u64 + 16u64))
            let s = std.simd.i16x16.madd(a0, b0) + std.simd.i16x16.madd(a1, b1)
            let arr = std.simd.i32x8.to_array(s)
            let i = std.simd.i32x4.from_array([arr[0], arr[1], arr[2], arr[3]]) + std.simd.i32x4.from_array([arr[4], arr[5], arr[6], arr[7]])
            acc = acc + std.simd.i32x4.to_f32(i) * std.simd.f32x4.splat(swv[r * nb + b] * sxv[b])
        }
        y[r] = std.simd.f32x4.reduce_add(acc)
    }
}

// Ternary T-MAC/TL1-style LUT GEMV, lossless. 2 weights -> 4-bit index (0..8).
// idx layout: tile of 32 rows, per column pair 16 bytes: low nibbles rows 0..15, high rows 16..31.
// lut: per column pair 32 bytes: 16 low bytes, 16 high bytes of the i16 pair sum.
@overflow(wrap)
@inline(never)
priv fn gemv_tl1(idx: [u8], x: [i8], mut lut: [u8], mut y: [i32], rows: u64, cols: u64) {
    let pairs = cols / 2u64
    for p in 0u64..pairs {
        let a = x[p * 2u64].to_i32()
        let b = x[p * 2u64 + 1u64].to_i32()
        for k in 0u64..16u64 {
            let v: i32 = 0
            if k < 9u64 {
                let ka = (k / 3u64).to_i32() - 1i32
                let kb = (k % 3u64).to_i32() - 1i32
                v = ka * a + kb * b
            }
            lut[p * 32u64 + k] = (v & 255i32).to_u8()
            lut[p * 32u64 + 16u64 + k] = ((v >> 8i32) & 255i32).to_u8()
        }
    }
    let lv = lut[0u64..pairs * 32u64]
    let iv = idx[0u64..rows / 32u64 * pairs * 16u64]
    let m = std.simd.u8x16.splat(15u8)
    let four = std.simd.u8x16.splat(4u8)
    for t in 0u64..rows / 32u64 {
        let base = t * pairs * 16u64
        let tot: [i32; 32] = [0i32; 32]
        let p: u64 = 0
        while p < pairs {
            let end = if p + 64u64 < pairs { p + 64u64 } else { pairs }
            let lo0 = std.simd.i16x16.splat(0i16)
            let lo1 = std.simd.i16x16.splat(0i16)
            let hi0 = std.simd.u8x16.splat(0u8)
            let hi1 = std.simd.u8x16.splat(0u8)
            for g in p..end {
                let raw = std.simd.u8x16.load_slice(iv, base + g * 16u64)
                let i0 = raw & m
                let i1 = raw >> four
                let tl = std.simd.u8x16.load_slice(lv, g * 32u64)
                let th = std.simd.u8x16.load_slice(lv, g * 32u64 + 16u64)
                lo0 = std.simd.i16x16.wrapping_add(lo0, std.simd.i16x16.widen_u8(std.simd.u8x16.swizzle(tl, i0)))
                lo1 = std.simd.i16x16.wrapping_add(lo1, std.simd.i16x16.widen_u8(std.simd.u8x16.swizzle(tl, i1)))
                hi0 = std.simd.u8x16.wrapping_add(hi0, std.simd.u8x16.swizzle(th, i0))
                hi1 = std.simd.u8x16.wrapping_add(hi1, std.simd.u8x16.swizzle(th, i1))
            }
            let l0 = std.simd.i16x16.to_array(lo0)
            let l1 = std.simd.i16x16.to_array(lo1)
            let h0 = std.simd.u8x16.to_array(hi0)
            let h1 = std.simd.u8x16.to_array(hi1)
            for k in 0u64..16u64 {
                // 64 pairs * 255 = 16320 fits i16; hi bytes are 0 or -1, so |sum| <= 64 fits i8.
                let a = h0[k].to_i32()
                let b = h1[k].to_i32()
                let sa = if a > 127i32 { a - 256i32 } else { a }
                let sb = if b > 127i32 { b - 256i32 } else { b }
                tot[k] = tot[k] + l0[k].to_i32() + sa * 256i32
                tot[k + 16u64] = tot[k + 16u64] + l1[k].to_i32() + sb * 256i32
            }
            p = end
        }
        for k in 0u64..32u64 {
            y[t * 32u64 + k] = tot[k]
        }
    }
}

@inline(never)
@overflow(wrap)
priv fn gemv_i8_int(q: [i8], x: [i8], mut y: [i32], rows: u64, cols: u64) {
    let qv = q[0u64..rows * cols]
    let xv = x[0u64..cols]
    for r in 0u64..rows {
        let acc = std.simd.i32x4.splat(0i32)
        for b in 0u64..cols / 32u64 {
            acc = acc + dot32(qv, r * cols + b * 32u64, xv, b * 32u64)
        }
        y[r] = std.simd.i32x4.reduce_add(acc)
    }
}

@inline(never)
@overflow(wrap)
priv fn quant(x: [f32], mut q: [i8], mut sx: [f32], n: u64) {
    let xv = x[0u64..n]
    for b in 0u64..n / 32u64 {
        let m = std.simd.f32x4.splat(0.0)
        for i in 0u64..8u64 {
            m = std.simd.f32x4.max(m, std.simd.f32x4.abs(std.simd.f32x4.load_slice(xv, b * 32u64 + i * 4u64)))
        }
        let mx = std.simd.f32x4.reduce_max(m)
        let s = mx / 127.0
        let inv: f32 = if s > 0.0 { 1.0 / s } else { 0.0 }
        sx[b] = s
        for i in 0u64..32u64 {
            let v = xv[b * 32u64 + i] * inv
            let w = if v < 0.0 { v - 0.5 } else { v + 0.5 }
            q[b * 32u64 + i] = w.to_i8()
        }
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
priv fn rmsnorm(x: [f32], w: [f32], wo: u64, mut out: [f32], n: u64) {
    let ss = fdot(x, 0u64, x, 0u64, n)
    let k = std.simd.f32x4.splat(1.0 / (ss / n.to_f32() + 0.00001).sqrt())
    for i in 0u64..n / 4u64 {
        std.simd.f32x4.store_slice(std.simd.f32x4.load_slice(x, i * 4u64) * k * std.simd.f32x4.load_slice(w, wo + i * 4u64), mut out, i * 4u64)
    }
}

@inline(always)
@overflow(wrap)
priv fn rope(mut v: [f32], off: u64, cs: [f32], pos: u64) {
    for i in 0u64..32u64 {
        let c = cs[pos * 64u64 + i * 2u64]
        let s = cs[pos * 64u64 + i * 2u64 + 1u64]
        let a = v[off + i * 2u64]
        let b = v[off + i * 2u64 + 1u64]
        v[off + i * 2u64] = a * c - b * s
        v[off + i * 2u64 + 1u64] = a * s + b * c
    }
}

// Fills the (cos, sin) table with pure-Blood trig: no host Math.*.
@overflow(wrap)
@export("rope_init")
pub fn rope_init(mut cs: [f32], max_pos: u32) {
    for p in 0u64..max_pos.to_u64() {
        for i in 0u64..32u64 {
            let f = std.f64.exp(0.0 - 11.512925464970229 * i.to_f64() / 32.0)
            let a = p.to_f64() * f
            cs[p * 64u64 + i * 2u64] = std.f64.cos(a).to_f32()
            cs[p * 64u64 + i * 2u64 + 1u64] = std.f64.sin(a).to_f32()
        }
    }
}

/// One SmolLM2-135M token. KV is an arena of `cap` slots; `path` lists the ancestor slots
/// (root..self), so forking is appending to a different path: no KV is copied.
/// Tensor order per layer in q: gate, down, up, k, out, q, v.
@overflow(wrap)
@export("forward")
pub fn forward(
    q: [i8],
    sw: [f32],
    norms: [f32],
    cs: [f32],
    mut kk: [f32],
    mut vv: [f32],
    path: [u32],
    mut f: [f32],
    mut sm: [f32],
    mut xq: [i8],
    mut xs: [f32],
    mut logits: [f32],
    token: u32,
    cap: u32,
    layers: u32,
    want: u32,
) -> u32 {
    let d: u64 = 576
    let h: u64 = 1536
    let np = path.len()
    let slot = path[np - 1u64].to_u64()
    let c = cap.to_u64()
    for i in 0u64..d {
        f[i] = q[token.to_u64() * d + i].to_f32() * sw[token.to_u64() * 18u64 + i / 32u64]
    }
    let emb: u64 = 49152 * 576
    let lsz: u64 = 576 * 1536 * 3 + 192 * 576 * 2 + 576 * 576 * 2
    fwd_layers(q, sw, norms, cs, mut kk, mut vv, path, mut f, mut sm, mut xq, mut xs, slot, c, layers.to_u64(), emb, lsz)
    if want != 0u32 {
        final_logits(q, sw, norms, mut f, mut xq, mut xs, mut logits, layers.to_u64())
    }
    layers
}

@inline(never)
@overflow(wrap)
priv fn final_logits(q: [i8], sw: [f32], norms: [f32], mut f: [f32], mut xq: [i8], mut xs: [f32], mut logits: [f32], layers: u64) {
    let d: u64 = 576
    let x = f[0u64..d]
    norm_quant(x, norms, layers * 2u64 * d, mut xq, mut xs)
    gemv_q8(q, sw, xq, xs, mut logits, 0u64, 49152u64, d)
}

// Normalise and quantise x (576 wide) without a separate float buffer.
@inline(never)
@overflow(wrap)
priv fn norm_quant(x: [f32], w: [f32], wo: u64, mut xq: [i8], mut xs: [f32]) {
    let t: [f32; 576] = [0.0; 576]
    rmsnorm(x, w, wo, mut t, 576u64)
    quant(t, mut xq, mut xs, 576u64)
}
@inline(never)
@overflow(wrap)
priv fn fwd_layers(q: [i8], sw: [f32], norms: [f32], cs: [f32], mut kk: [f32], mut vv: [f32], path: [u32], mut f: [f32], mut sm: [f32], mut xq: [i8], mut xs: [f32], slot: u64, cap: u64, layers: u64, emb: u64, lsz: u64) {
    let d: u64 = 576
    let h: u64 = 1536
    let np = path.len()
    let pos = np - 1u64
    let att: [f32; 576] = [0.0; 576]
    let qq: [f32; 576] = [0.0; 576]
    let g: [f32; 1536] = [0.0; 1536]
    let u: [f32; 1536] = [0.0; 1536]
    for l in 0u64..layers {
        let b = emb + l * lsz
        let g_o = b
        let d_o = g_o + h * d
        let u_o = d_o + h * d
        let k_o = u_o + h * d
        let o_o = k_o + 192u64 * d
        let q_o = o_o + d * d
        let v_o = q_o + d * d
        let kb = (l * cap + slot) * 192u64
        norm_quant(f[0u64..d], norms, l * 2u64 * d, mut xq, mut xs)
        gemv_q8(q[q_o..q_o + d * d], sw[q_o / 32u64..(q_o + d * d) / 32u64], xq, xs, mut qq, 0u64, d, d)
        gemv_q8(q[k_o..k_o + 192u64 * d], sw[k_o / 32u64..(k_o + 192u64 * d) / 32u64], xq, xs, mut kk, kb, 192u64, d)
        gemv_q8(q[v_o..v_o + 192u64 * d], sw[v_o / 32u64..(v_o + 192u64 * d) / 32u64], xq, xs, mut vv, kb, 192u64, d)
        for i in 0u64..9u64 { rope(mut qq, i * 64u64, cs, pos) }
        for i in 0u64..3u64 { rope(mut kk, kb + i * 64u64, cs, pos) }
        attend(qq, kk, vv, path, l * cap, mut att, mut sm)
        quant(att, mut xq, mut xs, d)
        gemv_q8(q[o_o..o_o + d * d], sw[o_o / 32u64..(o_o + d * d) / 32u64], xq, xs, mut qq, 0u64, d, d)
        for i in 0u64..d { f[i] = f[i] + qq[i] }
        norm_quant(f[0u64..d], norms, (l * 2u64 + 1u64) * d, mut xq, mut xs)
        gemv_q8(q[g_o..g_o + h * d], sw[g_o / 32u64..(g_o + h * d) / 32u64], xq, xs, mut g, 0u64, h, d)
        gemv_q8(q[u_o..u_o + h * d], sw[u_o / 32u64..(u_o + h * d) / 32u64], xq, xs, mut u, 0u64, h, d)
        for i in 0u64..h { g[i] = g[i] / (1.0 + std.f32.exp(0.0 - g[i])) * u[i] }
        quant(g, mut xq, mut xs, h)
        gemv_q8(q[d_o..d_o + h * d], sw[d_o / 32u64..(d_o + h * d) / 32u64], xq, xs, mut qq, 0u64, d, h)
        for i in 0u64..d { f[i] = f[i] + qq[i] }
    }
}

@inline(never)
@overflow(wrap)
priv fn attend(qq: [f32], kk: [f32], vv: [f32], path: [u32], base: u64, mut att: [f32], mut p: [f32]) {
    let np = path.len()
    for hd in 0u64..9u64 {
        let kh = hd / 3u64 * 64u64
        let mx: f32 = -1.0e30
        for i in 0u64..np {
            let s = fdot(qq, hd * 64u64, kk, (base + path[i].to_u64()) * 192u64 + kh, 64u64) * 0.125
            p[i] = s
            if s > mx { mx = s }
        }
        let sum: f32 = 0.0
        for i in 0u64..np {
            let e = std.f32.exp(p[i] - mx)
            p[i] = e
            sum += e
        }
        for i in 0u64..64u64 { att[hd * 64u64 + i] = 0.0 }
        for i in 0u64..np {
            let w = std.simd.f32x4.splat(p[i] / sum)
            let o = (base + path[i].to_u64()) * 192u64 + kh
            for j in 0u64..16u64 {
                let at = hd * 64u64 + j * 4u64
                std.simd.f32x4.store_slice(std.simd.f32x4.load_slice(att, at) + w * std.simd.f32x4.load_slice(vv, o + j * 4u64), mut att, at)
            }
        }
    }
}

@export("b_q8")
pub fn b_q8(q: [i8], sw: [f32], x: [i8], sx: [f32], mut y: [f32], rows: u32, cols: u32) { gemv_q8(q, sw, x, sx, mut y, 0u64, rows.to_u64(), cols.to_u64()) }
@export("b_q4")
pub fn b_q4(q: [u8], sw: [f32], x: [i8], sx: [f32], mut y: [f32], rows: u32, cols: u32) { gemv_q4(q, sw, x, sx, mut y, rows.to_u64(), cols.to_u64()) }
@export("b_tl1")
pub fn b_tl1(idx: [u8], x: [i8], mut lut: [u8], mut y: [i32], rows: u32, cols: u32) { gemv_tl1(idx, x, mut lut, mut y, rows.to_u64(), cols.to_u64()) }
@export("b_i8")
pub fn b_i8(q: [i8], x: [i8], mut y: [i32], rows: u32, cols: u32) { gemv_i8_int(q, x, mut y, rows.to_u64(), cols.to_u64()) }
@export("allocs")
pub fn allocs() -> u64 { std.perf.heap_allocs() }
```

</details>

<details><summary>Loader, tokenizer and wrapper: `lib.mjs`</summary>

```js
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
```

</details>

<details><summary>Speed run: `run1.mjs`</summary>

```js
import {gguf,engine,argmax,toks,chat} from './lib.mjs';import crypto from 'crypto'
const w=process.argv[2];const g=gguf('models/smol135-q8.gguf');const t=toks(g);const m=engine(w,g)
const ids=t.enc(chat('What is the capital of France?'));const path=[];const h=crypto.createHash('sha256')
const a0=m.e.allocs();let t0=performance.now();ids.forEach((x,i)=>{path.push(i);m.fwd(x,path,i==ids.length-1?1:0)});const pre=performance.now()-t0
const out=[];const lat=[];for(let n=0;n<60;n++){const L=m.logits();h.update(Buffer.from(L.buffer,L.byteOffset,L.byteLength));const k=argmax(L);out.push(k);path.push(path.length);t0=performance.now();m.fwd(k,path);lat.push(performance.now()-t0)}
lat.sort((a,b)=>a-b);const med=lat[lat.length>>1]
console.log(w,'prompt',ids.length,'prefill tok/s',(ids.length/pre*1e3).toFixed(1),'decode med ms',med.toFixed(2),'tok/s',(1e3/med).toFixed(1),'allocs',Number(m.e.allocs()-a0),'logits sha256',h.digest('hex').slice(0,16));console.log(JSON.stringify(t.dec(out)))
```

</details>

<details><summary>Bit identity in Node or Bun: `det.mjs`</summary>

```js
import {gguf,engine,argmax,toks,chat} from './lib.mjs';import crypto from 'crypto'
const w=process.argv[2];const g=gguf('models/smol135-q8.gguf');const t=toks(g);const m=engine(w,g)
const H=crypto.createHash('sha256');let n=0;const add=()=>{const L=m.logits();H.update(Buffer.from(L.buffer,L.byteOffset,L.byteLength));n++}
const P=['What is the capital of France?','Write a Python function that reverses a string.','Name three oceans.'];const t0=performance.now();let out=''
for(const p of P){const path=[];const ids=t.enc(chat(p));ids.forEach((x,i)=>{path.push(i);m.fwd(x,path,1);add()});const o=[];for(let k=0;k<64;k++){const y=argmax(m.logits());o.push(y);path.push(path.length);m.fwd(y,path,1);add()}out+=t.dec(o)}
console.log(process.versions.bun?'bun/JSC '+process.versions.webkit?.slice(0,8):'node/V8 '+process.versions.v8+' '+process.execArgv.join(' '),w,'vectors',n,'floats',n*49152,'sha256',H.digest('hex').slice(0,32),'ms',(performance.now()-t0).toFixed(0),crypto.createHash('sha256').update(out).digest('hex').slice(0,12))
```

</details>

<details><summary>Dump the weights for the other harnesses: `dumpw.mjs`</summary>

```js
import {gguf,engine} from './lib.mjs';import fs from 'fs'
const g=gguf('models/smol135-q8.gguf');const m=engine('engine/simd.wasm',g,{cap:8});const b=m.e.memory.buffer,M=m.M
fs.writeFileSync('q.bin',new Uint8Array(b,M.q,M.Q));fs.writeFileSync('sw.bin',new Uint8Array(b,M.sw,M.Q/8));fs.writeFileSync('nm.bin',new Uint8Array(b,M.nm,61*2304))
```

</details>

<details><summary>Bit identity, native DLL: `det_native.py`</summary>

```python
import ctypes as C,numpy as np,json,hashlib,time,sys,os
d=C.CDLL(os.path.abspath(sys.argv[1]));L=30;cap=1024;Q=49152*576+L*(576*1536*3+192*576*2+576*576*2)
q=np.fromfile('q.bin',np.int8);sw=np.fromfile('sw.bin',np.float32);nm=np.fromfile('nm.bin',np.float32)
z=lambda n,t=np.float32:np.zeros(n,t);cs=z(cap*64);kk=z(cap*L*192);vv=z(cap*L*192);path=np.arange(cap,dtype=np.uint32);f=z(4096);sm=z(cap);xq=z(1536,np.int8);xs=z(48);lo=z(49152)
s=lambda a,n=None:(a.ctypes.data_as(C.c_void_p),C.c_size_t(a.size if n is None else n));u=C.c_uint32
d.rope_init(*s(cs),u(cap));H=hashlib.sha256();k=0;t0=time.time();lat=[]
def fw(t,n):
    global k;a=time.perf_counter();d.forward(*s(q),*s(sw),*s(nm),*s(cs),*s(kk),*s(vv),*s(path,n),*s(f),*s(sm),*s(xq),*s(xs),*s(lo),u(t),u(cap),u(L),u(1));lat.append(time.perf_counter()-a);H.update(lo.tobytes());k+=1;return int(lo.argmax())
for ids in json.load(open('ids.json')):
    p=0
    for x in ids:p+=1;y=fw(x,p)
    for _ in range(64):p+=1;y=fw(y,p)
print('native',sys.argv[1],'vectors',k,'sha256',H.hexdigest()[:32],'med ms',round(np.median(lat)*1e3,2))
```

</details>

<details><summary>Bit identity, real browser page: `web/index.html`</summary>

```html
<!doctype html><title>w</title><pre id=o>running</pre><script>
const src=`onmessage=async()=>{const rd=async f=>new Uint8Array(await(await fetch(new URL(f,'http://127.0.0.1:8791/'))).arrayBuffer());
const L=30,cap=1024,Q=49152*576+L*(576*1536*3+192*576*2+576*576*2);
const e=(await WebAssembly.instantiate(await rd('engine/simd.wasm'),{})).instance.exports;e.__wasm_call_ctors();const al=n=>e.blood_alloc(n,16)>>>0;
const q=al(Q),sw=al(Q/8),nm=al(61*2304),cs=al(cap*256),kk=al(cap*L*768),vv=al(cap*L*768),path=al(cap*4),f=al(16384),sm=al(cap*4),xq=al(1536),xs=al(192),lo=al(196608);
const a=await rd('q.bin'),b=await rd('sw.bin'),c=await rd('nm.bin'),ids=JSON.parse(new TextDecoder().decode(await rd('ids.json')));const U=new Uint8Array(e.memory.buffer);U.set(a,q);U.set(b,sw);U.set(c,nm);e.rope_init(cs,cap*64,cap);
const P=new Uint32Array(e.memory.buffer,path,cap);for(let i=0;i<cap;i++)P[i]=i;const Lo=new Float32Array(e.memory.buffer,lo,49152);const all=new Uint8Array(303*196608);let k=0;const lat=[];
const fw=(t,n)=>{const t0=performance.now();e.forward(q,Q,sw,Q/32,nm,61*576,cs,cap*64,kk,cap*L*192,vv,cap*L*192,path,n,f,4096,sm,cap,xq,1536,xs,48,lo,49152,t,cap,L,1);lat.push(performance.now()-t0);all.set(new Uint8Array(e.memory.buffer,lo,196608),k*196608);k++;let m=0;for(let i=1;i<49152;i++)if(Lo[i]>Lo[m])m=i;return m};
for(const id of ids){let p=0,y;for(const x of id)y=fw(x,++p);for(let i=0;i<64;i++)y=fw(y,++p)}
const d=new Uint8Array(await crypto.subtle.digest('SHA-256',all.subarray(0,k*196608)));lat.sort((x,y)=>x-y);postMessage('vectors '+k+' sha256 '+[...d].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,32)+' med ms '+lat[lat.length>>1].toFixed(1))}`;
const w=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})));const done=s=>{o.textContent=s;fetch('/done',{method:'POST',body:s+' | '+navigator.userAgent})};w.onmessage=e=>done(e.data);w.onerror=e=>done('ERR '+e.message);w.postMessage(0)
</script>
```

</details>

<details><summary>Bit identity, native ARM64 in Unicorn: `arm.py`</summary>

```python
# Runs the native ARM64 build of forward() under Unicorn (QEMU core), compares each logit vector with the x86 native DLL.
import sys,os,json,hashlib,time,ctypes as C,struct,numpy as np
from elftools.elf.elffile import ELFFile
from unicorn import *; from unicorn.arm64_const import *
budget=float(sys.argv[1]);which=int(sys.argv[2]);cap=256
L=30;Q=49152*576+L*(576*1536*3+192*576*2+576*576*2)
uc=Uc(UC_ARCH_ARM64,UC_MODE_ARM);B=0x10000000;f=open('arm/eng.so','rb');e=ELFFile(f)
uc.mem_map(B,0x200000);uc.mem_map(0x20000000,0x100000);uc.mem_map(0x30000000,0x100000);STUB=0x31000000;uc.mem_map(STUB,0x100000);TLS=0x20000000
for s in e.iter_segments():
    if s['p_type']=='PT_LOAD':uc.mem_write(B+s['p_vaddr'],s.data())
    if s['p_type']=='PT_TLS':uc.mem_write(TLS+0x100,s.data())
ds=e.get_section_by_name('.dynsym');names={};n=[0]
uc.mem_write(STUB,bytes.fromhex('000440f9c0035fd6')) # ldr x0,[x0,#8]; ret
def stub(name):
    if name not in names:
        n[0]+=1;a=STUB+n[0]*16;uc.mem_write(a,bytes.fromhex('000080d2c0035fd6'));names[name]=a # mov x0,#0; ret
    return names[name]
cnt={}
for sec in e.iter_sections():
    if sec['sh_type']!='SHT_RELA':continue
    for r in sec.iter_relocations():
        t,o,a=r['r_info_type'],B+r['r_offset'],r['r_addend'];sy=ds.get_symbol(r['r_info_sym']) if r['r_info_sym'] else None;cnt[t]=cnt.get(t,0)+1
        w=lambda v,o=o:uc.mem_write(o,struct.pack('<Q',v&(1<<64)-1))
        if t==1027:w(B+a)
        elif t==1031:w(STUB);w(0x100+a+(sy['st_value'] if sy else 0),o+8)
        elif t in(257,1025,1026):w(B+sy['st_value']+a if sy['st_shndx']!='SHN_UNDEF' else stub(sy.name))
        else:raise SystemExit(f'reloc {t}')
called={}
def hook(u,ad,sz,_):
    for k,v in names.items():
        if v==ad:
            called[k]=called.get(k,0)+1;x=[u.reg_read(UC_ARM64_REG_X0+i) for i in range(3)]
            if k=='memset':u.mem_write(x[0],bytes([x[1]&255])*x[2])
            if k in('memcpy','memmove'):u.mem_write(x[0],bytes(u.mem_read(x[1],x[2])))
uc.hook_add(UC_HOOK_CODE,hook,begin=STUB+16,end=STUB+0xfffff)
uc.reg_write(UC_ARM64_REG_CPACR_EL1,3<<20);uc.reg_write(UC_ARM64_REG_TPIDR_EL0,TLS)
RET=STUB+0xff000;S0=0x300f0000
q=np.fromfile('q.bin',np.int8);sw=np.fromfile('sw.bin',np.float32);nm=np.fromfile('nm.bin',np.float32)
z=lambda n,t=np.float32:np.zeros(n,t);A=dict(q=q,sw=sw,nm=nm,cs=z(cap*64),kk=z(cap*L*192),vv=z(cap*L*192),path=np.arange(cap,dtype=np.uint32),f=z(4096),sm=z(cap),xq=z(1536,np.int8),xs=z(48),lo=z(49152))
ad={};p=0x100000000;keep=[]
for k,a in A.items():
    ln=(a.nbytes+0xffff)&~0xffff;b=np.zeros(ln+0x1000,np.uint8);off=(-b.ctypes.data)&0xfff;v=b[off:off+ln];v[:a.nbytes]=a.view(np.uint8);keep.append(b)
    uc.mem_map_ptr(p,ln,UC_PROT_ALL,v.ctypes.data);ad[k]=(p,a.size,v);p+=ln+0x10000
sym={s.name:B+s['st_value'] for s in ds.iter_symbols() if s['st_value']}
def call(fn,slices,ints):
    a=[x for s in slices for x in s]+ints
    for i in range(8):uc.reg_write(UC_ARM64_REG_X0+i,a[i] if i<len(a) else 0)
    st=a[8:];sp=S0-(len(st)*8+15&~15)
    for i,x in enumerate(st):uc.mem_write(sp+i*8,struct.pack('<Q',x))
    uc.reg_write(UC_ARM64_REG_SP,sp);uc.reg_write(UC_ARM64_REG_X30,RET);uc.emu_start(sym[fn],RET)
sl=lambda k,n=None:(ad[k][0],ad[k][1] if n is None else n)
call('rope_init',[sl('cs')],[cap])
d=C.CDLL(os.path.abspath('engine/native.dll'));s=lambda a,n=None:(a.ctypes.data_as(C.c_void_p),C.c_size_t(a.size if n is None else n));u=C.c_uint32;d.rope_init(*s(A['cs']),u(cap))
csa=ad['cs'][2][:cap*256];print('relocs',cnt,'rope table identical',csa.tobytes()==A['cs'].tobytes(),flush=True)
order=['q','sw','nm','cs','kk','vv','path','f','sm','xq','xs','lo'];H1,H2=hashlib.sha256(),hashlib.sha256();ids=json.load(open('ids.json'))[which];t0=time.time();k=0;same=0;gen=0;y=0;out=[]
while time.time()-t0<budget and k<len(ids)+64:
    tk=ids[k] if k<len(ids) else y;k+=1
    call('forward',[sl(o,k if o=='path' else None) for o in order],[tk,cap,L,1])
    d.forward(*sum((s(A[o],k if o=='path' else None) for o in order),()),u(tk),u(cap),u(L),u(1))
    a=ad['lo'][2][:196608].tobytes();b=A['lo'].tobytes();H1.update(a);H2.update(b);same+=a==b;y=int(A['lo'].argmax())
    if k==1:print('first step s',round(time.time()-t0,1),'same',a==b,flush=True)
print('prompt',which,'len',len(ids),'steps',k,'bit-identical',same,'arm64',H1.hexdigest()[:16],'x86',H2.hexdigest()[:16],'libc stubs called',called,'s',round(time.time()-t0,1))
```

</details>

<details><summary>GGUF reader for the Python harnesses: `gguf.py`</summary>

```python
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
```

</details>

<details><summary>Bit identity, wasmtime: `det_wt.py`</summary>

```python
import sys,json,struct,hashlib,time,ctypes
import numpy as np, wasmtime as W
sys.path.insert(0,'.')
from gguf import read
raw=np.fromfile('models/smol135-q8.gguf',dtype=np.uint8);kv,T,base=read('models/smol135-q8.gguf');T={t[0]:t for t in T}
en=W.Engine();st=W.Store(en);mod=W.Module.from_file(en,'engine/simd.wasm');print('imports',len(mod.imports));e=W.Instance(st,mod,[]).exports(st);e['__wasm_call_ctors'](st)
al=lambda n:e['blood_alloc'](st,n,16)&0xffffffff
L=30;cap=1024;Q=49152*576+L*(576*1536*3+192*576*2+576*576*2)
P=dict(q=al(Q),sw=al(Q//8),nm=al((2*L+1)*2304),cs=al(cap*256),kk=al(cap*L*768),vv=al(cap*L*768),path=al(cap*4),f=al(16384),sm=al(cap*4),xq=al(1536),xs=al(192),lo=al(196608))
mem=e['memory'];n=mem.data_len(st);buf=np.ctypeslib.as_array(ctypes.cast(mem.data_ptr(st),ctypes.POINTER(ctypes.c_ubyte)),shape=(n,))
names=['token_embd.weight']+[f'blk.{l}.{x}.weight' for l in range(L) for x in('ffn_gate','ffn_down','ffn_up','attn_k','attn_output','attn_q','attn_v')]
o=0
for nme in names:
    _,d,ty,off=T[nme];c=d[0]*d[1];a=raw[base+off:base+off+c//32*34].reshape(-1,34)
    buf[P['q']+o:P['q']+o+c]=a[:,2:].reshape(-1);s=a[:,:2].copy().view(np.float16).astype(np.float32).reshape(-1);buf[P['sw']+o//8:P['sw']+o//8+c//8]=s.view(np.uint8);o+=c
nn=[x for l in range(L) for x in(f'blk.{l}.attn_norm.weight',f'blk.{l}.ffn_norm.weight')]+['output_norm.weight']
for i,x in enumerate(nn): buf[P['nm']+i*2304:P['nm']+(i+1)*2304]=raw[base+T[x][3]:base+T[x][3]+2304]
e['rope_init'](st,P['cs'],cap*64,cap)
H=hashlib.sha256();fw=e['forward'];t0=time.time();k=0
def f(tok,np_):
    global k
    buf[P['path']:P['path']+np_*4]=np.arange(np_,dtype=np.uint32).view(np.uint8)
    fw(st,P['q'],Q,P['sw'],Q//32,P['nm'],(2*L+1)*576,P['cs'],cap*64,P['kk'],cap*L*192,P['vv'],cap*L*192,P['path'],np_,P['f'],4096,P['sm'],cap,P['xq'],1536,P['xs'],48,P['lo'],49152,tok,cap,L,1)
    v=buf[P['lo']:P['lo']+196608];H.update(v.tobytes());k+=1;return int(np.argmax(v.view(np.float32)))
for ids in json.load(open('ids.json')):
    p=0
    for x in ids:p+=1;y=f(x,p)
    for _ in range(64):p+=1;y=f(y,p)
print('wasmtime/Cranelift','vectors',k,'sha256',H.hexdigest()[:32],'s',round(time.time()-t0,1))
```

</details>

<details><summary>Bit identity, SpiderMonkey shell: `det_sm.js`</summary>

```js
const K=new Uint32Array(64);{let n=0;const fr=x=>((x-Math.floor(x))*4294967296)>>>0;for(let c=2;n<64;c++){let p=true;for(let i=2;i*i<=c;i++)if(c%i==0){p=false;break}if(p)K[n++]=fr(Math.cbrt(c))}}
const S={h:new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]),n:0};const W=new Int32Array(64)
function blk(b,o){for(let i=0;i<16;i++)W[i]=b[o+i*4]<<24|b[o+i*4+1]<<16|b[o+i*4+2]<<8|b[o+i*4+3];for(let i=16;i<64;i++){const x=W[i-15],y=W[i-2];W[i]=W[i-16]+W[i-7]+((x>>>7|x<<25)^(x>>>18|x<<14)^x>>>3)+((y>>>17|y<<15)^(y>>>19|y<<13)^y>>>10)|0}
let[a,c,d,e,f,g,h,i]=S.h;let A=a|0,B=c|0,Cc=d|0,D=e|0,E=f|0,F=g|0,G=h|0,H=i|0;for(let j=0;j<64;j++){const t=H+((E>>>6|E<<26)^(E>>>11|E<<21)^(E>>>25|E<<7))+(E&F^~E&G)+K[j]+W[j]|0,u=((A>>>2|A<<30)^(A>>>13|A<<19)^(A>>>22|A<<10))+(A&B^A&Cc^B&Cc)|0;H=G;G=F;F=E;E=D+t|0;D=Cc;Cc=B;B=A;A=t+u|0}
S.h[0]+=A;S.h[1]+=B;S.h[2]+=Cc;S.h[3]+=D;S.h[4]+=E;S.h[5]+=F;S.h[6]+=G;S.h[7]+=H}
const upd=b=>{for(let o=0;o<b.length;o+=64)blk(b,o);S.n+=b.length}
const fin=()=>{const b=new Uint8Array(64);b[0]=128;const n=S.n*8;b[63]=n;b[62]=n>>>8;b[61]=n>>>16;b[60]=n>>>24;b[59]=Math.floor(n/4294967296);blk(b,0);return[...S.h].map(x=>x.toString(16).padStart(8,'0')).join('')}
const rd=f=>os.file.readFile(f,'binary');const L=30,cap=1024,Q=49152*576+L*(576*1536*3+192*576*2+576*576*2)
const e=new WebAssembly.Instance(new WebAssembly.Module(rd('engine/simd.wasm')),{}).exports;e.__wasm_call_ctors();const al=n=>e.blood_alloc(n,16)>>>0
const q=al(Q),sw=al(Q/8),nm=al(61*2304),cs=al(cap*256),kk=al(cap*L*768),vv=al(cap*L*768),path=al(cap*4),f=al(16384),sm=al(cap*4),xq=al(1536),xs=al(192),lo=al(196608);const U8=new Uint8Array(e.memory.buffer)
U8.set(rd('q.bin'),q);U8.set(rd('sw.bin'),sw);U8.set(rd('nm.bin'),nm);e.rope_init(cs,cap*64,cap);const P=new Uint32Array(e.memory.buffer,path,cap);for(let i=0;i<cap;i++)P[i]=i;const Lo=new Float32Array(e.memory.buffer,lo,49152),LB=new Uint8Array(e.memory.buffer,lo,196608);let k=0;const t0=Date.now()
const fw=(t,n)=>{e.forward(q,Q,sw,Q/32,nm,61*576,cs,cap*64,kk,cap*L*192,vv,cap*L*192,path,n,f,4096,sm,cap,xq,1536,xs,48,lo,49152,t,cap,L,1);upd(LB);k++;let m=0;for(let i=1;i<49152;i++)if(Lo[i]>Lo[m])m=i;return m}
for(const ids of JSON.parse(os.file.readFile('ids.json'))){let p=0,y;for(const x of ids)y=fw(x,++p);for(let i=0;i<64;i++)y=fw(y,++p)}
print('SpiderMonkey '+(typeof version==='function'?version():''),'vectors',k,'sha256',fin().slice(0,32),'ms',Date.now()-t0)
```

</details>

<details><summary>Browser launcher: `websrv.mjs`</summary>

```js
import http from 'http';import fs from 'fs';import {spawn} from 'child_process';import path from 'path'
const B={chrome:'C:/Program Files/Google/Chrome/Application/chrome.exe',edge:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}
let fin;const s=http.createServer((q,r)=>{if(q.url=='/done'){let b='';q.on('data',d=>b+=d).on('end',()=>{r.end();fin(b)});return}
 const ok={'/':'web/index.html','/engine/simd.wasm':'engine/simd.wasm','/q.bin':'q.bin','/sw.bin':'sw.bin','/nm.bin':'nm.bin','/ids.json':'ids.json'}[q.url];if(!ok){r.statusCode=404;return r.end()}
 r.setHeader('access-control-allow-origin','*');r.setHeader('content-type',ok.endsWith('html')?'text/html':'application/octet-stream');fs.createReadStream(ok).pipe(r)}).listen(8791,'127.0.0.1')
for(const[n,p]of Object.entries(B)){const res=new Promise(r=>fin=r);const c=spawn(p,['--headless=new','--no-first-run','--user-data-dir='+path.resolve('web/prof-'+n),'http://127.0.0.1:8791/'],{stdio:'ignore'});const t=setTimeout(()=>fin('TIMEOUT'),70000);console.log(n,await res);clearTimeout(t);spawn('taskkill',['/PID',String(c.pid),'/T','/F'],{stdio:'ignore'});await new Promise(r=>setTimeout(r,1500))}
s.close();process.exit()
```

</details>

<details><summary>JavaScript maths across engines: `mexp.js`</summary>

```js
const out=typeof print==='function'&&typeof console==='undefined'?print:(globalThis.console?console.log:print);const F=new Float64Array(1),U=new Uint32Array(F.buffer);const r={};for(const fn of['exp','sin','cos','pow','tanh','log']){let h=2166136261,hf=2166136261;for(let i=0;i<400000;i++){const x=fn==='log'?i*1e-3+1e-3:(i-200000)*1e-4;F[0]=fn==='pow'?Math.pow(1.0001,x*50):Math[fn](x);h=Math.imul(h^U[0],16777619);h=Math.imul(h^U[1],16777619);F[0]=Math.fround(F[0]);hf=Math.imul(hf^U[1],16777619);hf=Math.imul(hf^U[0],16777619)}r[fn]=(h>>>0).toString(16)+'/'+(hf>>>0).toString(16)}out(JSON.stringify(r))
```

</details>

<details><summary>Competitor speed run: `elber.mjs`</summary>

```js
import fs from 'fs';import {toks,gguf,chat} from './lib.mjs'
const e=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('comp/elber.wasm')),{}).exports;e.__wasm_call_ctors?.()
const b=fs.readFileSync('models/smol135-q8.gguf');const B=BigInt.asUintN(64,e.ll_buf_new(b.length));const C=1<<22,p=e.blood_alloc(C,16)>>>0
for(let o=0;o<b.length;o+=C){const c=b.subarray(o,Math.min(o+C,b.length));new Uint8Array(e.memory.buffer,p,c.length).set(c);if(e.ll_buf_append(B,p,c.length))throw 1}
const h=BigInt.asUintN(64,e.ll_load_buf(B,512,42n));e.ll_set_sampler(h,0,1,1,0,1,7n)
const s=Buffer.from(chat('What is the capital of France?'));new Uint8Array(e.memory.buffer,p,s.length).set(s);let t=performance.now();const n=e.ll_prefill_text(h,p,s.length);const pre=performance.now()-t
const lat=[];let out='';for(let i=0;i<60;i++){t=performance.now();const k=e.ll_step(h,p,4096);lat.push(performance.now()-t);if(k<0)break;out+=Buffer.from(new Uint8Array(e.memory.buffer,p,k)).toString()}
lat.sort((a,b)=>a-b);const m=lat[lat.length>>1];console.log('elberacasa prompt',n,'prefill tok/s',(n/pre*1e3).toFixed(1),'decode med ms',m.toFixed(2),'tok/s',(1e3/m).toFixed(1),JSON.stringify(out))
```

</details>

<details><summary>Codegen micro-probe: `probe/src/main.blood`</summary>

```blood
// ---------- micro kernels ----------
@overflow(wrap)
@export("swz")
pub fn swz(tbl: [u8], idx: [u8], mut out: [u8]) {
    let t = std.simd.u8x16.load_slice(tbl, 0)
    let i = std.simd.u8x16.load_slice(idx, 0)
    std.simd.u8x16.store_slice(std.simd.u8x16.swizzle(t, i), mut out, 0)
}

@overflow(wrap)
@export("k_sdot")
pub fn k_sdot(a: [i8], b: [i8]) -> i32 {
    let acc = std.simd.i32x4.splat(0)
    let n = a.len() / 16u64
    let bb = b[0u64..n * 16u64]
    let aa = a[0u64..n * 16u64]
    for i in 0u64..n {
        acc = std.simd.i8x16.sdot(acc, std.simd.i8x16.load_slice(aa, i * 16u64), std.simd.i8x16.load_slice(bb, i * 16u64))
    }
    std.simd.i32x4.reduce_add(acc)
}

@overflow(wrap)
@export("k_madd")
pub fn k_madd(a: [i8], b: [i8]) -> i32 {
    let acc = std.simd.i32x8.splat(0)
    let n = a.len() / 16u64
    let bb = b[0u64..n * 16u64]
    let aa = a[0u64..n * 16u64]
    for i in 0u64..n {
        let x = std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(aa, i * 16u64))
        let y = std.simd.i16x16.widen_i8(std.simd.i8x16.load_slice(bb, i * 16u64))
        acc = acc + std.simd.i16x16.madd(x, y)
    }
    std.simd.i32x8.reduce_add(acc)
}

@overflow(wrap)
@export("k_fma")
pub fn k_fma(a: [f32], b: [f32]) -> f32 {
    let acc = std.simd.f32x4.splat(0.0)
    for i in 0u64..a.len() / 4u64 {
        acc = std.simd.f32x4.fma(std.simd.f32x4.load_slice(a, i * 4u64), std.simd.f32x4.load_slice(b, i * 4u64), acc)
    }
    std.simd.f32x4.reduce_add(acc)
}

@overflow(wrap)
@export("k_conv")
pub fn k_conv(a: [i32], mut b: [f32]) {
    std.simd.f32x4.store_slice(std.simd.i32x4.to_f32(std.simd.i32x4.load_slice(a, 0)), mut b, 0)
}

@export("m_exp")
pub fn m_exp(x: f32) -> f32 { std.f32.exp(x) }
@export("m_sin")
pub fn m_sin(x: f32) -> f32 { std.f32.sin(x) }
@export("m_cos")
pub fn m_cos(x: f32) -> f32 { std.f32.cos(x) }
@export("m_sqrt")
pub fn m_sqrt(x: f32) -> f32 { x.sqrt() }

@export("allocs")
pub fn allocs() -> u64 { std.perf.heap_allocs() }
```

</details>

<details><summary>Matrix kernels: `lut.mjs`</summary>

```js
import fs from 'fs'
const w=process.argv[2];const e=new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(w)),{}).exports;e.__wasm_call_ctors()
const al=n=>e.blood_alloc(n,16)>>>0
function bench(f,ms=250){for(let i=0;i<20;i++)f();const t=[];const T=performance.now();while(performance.now()-T<ms){const a=performance.now();f();t.push(performance.now()-a)}t.sort((a,b)=>a-b);return t[t.length>>1]}
for(const [R,C] of [[1536,576],[576,1536],[6144,2048]]){
 const q=al(R*C),x=al(C),y1=al(R*4),y2=al(R*4),idx=al(R/32*(C/2)*16),lut=al(C/2*32),sw=al(R*C/8),sx=al(C/8),yf=al(R*4),q4=al(R*C/2)
 const buf=e.memory.buffer,I=new Int8Array(buf),U=new Uint8Array(buf),Y=new Int32Array(buf),F=new Float32Array(buf)
 let s=12345;const rnd=()=>(s=(Math.imul(s,1103515245)+12345)>>>0)>>>16
 for(let i=0;i<C;i++)I[x+i]=(rnd()%255)-127
 for(let r=0;r<R;r++)for(let c=0;c<C;c++)I[q+r*C+c]=(rnd()%3)-1
 for(let r=0;r<R;r++)for(let c=0;c<C;c+=2){const k=(I[q+r*C+c]+1)*3+I[q+r*C+c+1]+1,at=idx+(r>>5)*(C/2)*16+(c>>1)*16+(r&15);U[at]|=(r&16)?k<<4:k}
 for(let i=0;i<R*C/32;i++)F[(sw>>2)+i]=0.01;for(let i=0;i<C/32;i++)F[(sx>>2)+i]=0.02
 for(let i=0;i<R*C/2;i++)U[q4+i]=rnd()
 const js=()=>{const Q=I.subarray(q,q+R*C),X=I.subarray(x,x+C);const out=js.o;for(let r=0;r<R;r++){let a=0;const b=r*C;for(let c=0;c<C;c+=4)a=(a+Q[b+c]*X[c]+Q[b+c+1]*X[c+1]+Q[b+c+2]*X[c+2]+Q[b+c+3]*X[c+3])|0;out[r]=a}};js.o=new Int32Array(R)
 const i8=()=>e.b_i8(q,R*C,x,C,y1,R,R,C),tl=()=>e.b_tl1(idx,R/32*(C/2)*16,x,C,lut,C/2*32,y2,R,R,C)
 const q8=()=>e.b_q8(q,R*C,sw,R*C/32,x,C,sx,C/32,yf,R,R,C),qq4=()=>e.b_q4(q4,R*C/2,sw,R*C/32,x,C,sx,C/32,yf,R,R,C)
 i8();tl();js();let ok=true;for(let r=0;r<R;r++)if(Y[(y1>>2)+r]!==Y[(y2>>2)+r]||Y[(y1>>2)+r]!==js.o[r])ok=false
 const G=ms=>(R*C/ms/1e6).toFixed(2)+' GMAC/s'
 const r={i8:bench(i8),tl1:bench(tl),q8_0:bench(q8),q4_0:bench(qq4),js_i8:bench(js)}
 console.log(w,`${R}x${C}`,'exact-equal(i8,tl1,js)=',ok,Object.entries(r).map(([k,v])=>`${k} ${v.toFixed(4)}ms ${G(v)}`).join(' | '))}
```

</details>

<details><summary>Fork test: `fork.mjs`</summary>

```js
import {gguf,engine,toks,chat,argmax} from './lib.mjs'
const g=gguf('models/smol135-q8.gguf');const t=toks(g);const m=engine('engine/simd.wasm',g,{cap:1024})
const ids=t.enc(chat('Which city is the capital of France? Answer with one word.')+'The answer is');const base=ids.map((_,i)=>i);const b=[];ids.forEach((x,i)=>{b.push(i);m.fwd(x,b,1)})
let next=ids.length;const words=[' Paris',' London',' Rome'];const res={}
for(let round=0;round<2;round++)for(const w of round?words.slice().reverse():words){let path=base.slice();for(const x of t.enc(w)){path=[...path,next++];m.fwd(x,path,1)}const L=m.logits().slice();if(res[w]){let same=true;for(let i=0;i<L.length;i++)if(L[i]!==res[w][i])same=false;console.log('branch',JSON.stringify(w),'re-expanded in different order/slots, bit-identical:',same)}else res[w]=L}
{// recompute from scratch linear path
 const m2=engine('engine/simd.wasm',g,{cap:128});for(const w of words){const all=[...ids,...t.enc(w)],p=[];all.forEach((x,i)=>{p.push(i);m2.fwd(x,p,1)});const L=m2.logits();let same=true;for(let i=0;i<L.length;i++)if(L[i]!==res[w][i])same=false;console.log('forked == fresh full recompute',JSON.stringify(w),same)}}
let N=2e5,t0=performance.now(),z=0;for(let i=0;i<N;i++){const p=base.slice();p.push(next);z+=p.length}console.log('fork = copy path of',base.length,'u32:',((performance.now()-t0)/N*1e6).toFixed(0),'ns; KV bytes per node',30*192*2*4,'; naive clone of KV at this depth',base.length*30*192*2*4,'bytes')
{const p=[];const row=[];for(let i=0;i<513;i++){p.push(i);const a=performance.now();m.fwd(100,p,1);const d=performance.now()-a;if([16,64,128,256,512].includes(i))row.push(i+':'+d.toFixed(1)+'ms')}console.log('step cost vs depth',row.join(' '))}
```

</details>

<details><summary>Tamper test: `tamper.mjs`</summary>

```js
import {gguf,engine,toks,chat,argmax} from './lib.mjs';import crypto from 'crypto'
const g=gguf('models/smol135-q8.gguf');const t=toks(g);const m=engine('engine/simd.wasm',g,{cap:128});const ids=t.enc(chat('What is the capital of France?'))
const run=()=>{const p=[],h=[],o=[];const st=()=>h.push(crypto.createHash('sha256').update(Buffer.from(m.e.memory.buffer,m.M.lo,196608)).digest('hex'));let y;ids.forEach((x,i)=>{p.push(i);m.fwd(x,p);st()});for(let i=0;i<20;i++){y=argmax(m.logits());o.push(y);p.push(p.length);m.fwd(y,p);st()}return{h,txt:t.dec(o)}}
const A=run(),B=run();console.log('rerun identical',A.h.join()===B.h.join());let s=99;const rnd=n=>(s=(Math.imul(s,1664525)+1013904223)>>>0)%n;const N0=49152*576;let caught=0,first=[],textsame=0;const TR=16
for(let k=0;k<TR;k++){const at=m.M.q+N0+rnd(m.M.Q-N0);const v=m.I[at];m.I[at]=v^1;const C=run();m.I[at]=v;const f=C.h.findIndex((x,i)=>x!==A.h[i]);if(f>=0)caught++;first.push(f);if(C.txt===A.txt)textsame++}
console.log(`flip ONE bit (LSB) of one int8 weight: caught ${caught}/${TR}, first divergent step`,first.join(','),`; visible text unchanged in ${textsame}/${TR}`)
{const e=m.e,M=m.M,b=[];const U=m.U;for(let i=0;i<120;i++){U[(M.path>>2)+i]=i;}const f=(L,w,n)=>e.forward(M.q,M.Q,M.sw,M.Q/32,M.nm,61*576,M.cs,128*64,M.kk,128*30*192,M.vv,128*30*192,M.path,n,M.f,4096,M.sm,128,M.xq,1536,M.xs,48,M.lo,49152,5,128,L,w)
const med=(fn)=>{const a=[];for(let i=0;i<60;i++){const t=performance.now();fn();a.push(performance.now()-t)}return a.sort((x,y)=>x-y)[30].toFixed(3)};console.log('one layer-step at depth 100 (ms)',med(()=>f(1,0,100)),'; full step no head',med(()=>f(30,0,100)),'; with head',med(()=>f(30,1,100)))
console.log('one layer weight bytes Q8_0 (on wire)',(576*1536*3+192*576*2+576*576*2)/32*34)}
```

</details>

<details><summary>Fidelity and PyTorch control: `fid.py`</summary>

```python
import ctypes as C,numpy as np,torch,hashlib,os,time
from transformers import AutoTokenizer,AutoModelForCausalLM
torch.set_num_threads(2);mid='HuggingFaceTB/SmolLM2-135M-Instruct';tok=AutoTokenizer.from_pretrained(mid);m=AutoModelForCausalLM.from_pretrained(mid,dtype=torch.float32).eval()
txt=open('comp/siaf_evals.md',encoding='utf8').read()[:2600]+"\nThe history of the city begins in the ninth century, when traders settled along the river and built a small wooden fort. Over the next hundred years the settlement grew into a market town."
ids=tok(txt).input_ids[:384]
with torch.no_grad():
    full=m(torch.tensor([ids])).logits[0]
    pk=None;inc=[]
    for t in ids[:64]:
        r=m(torch.tensor([[t]]),past_key_values=pk,use_cache=True);pk=r.past_key_values;inc.append(r.logits[0,-1])
    inc=torch.stack(inc);torch.set_num_threads(1);f1=m(torch.tensor([ids])).logits[0];torch.set_num_threads(4);f4=m(torch.tensor([ids])).logits[0];b2=m(torch.tensor([ids,ids])).logits[0]
h=lambda x:hashlib.sha256(x.contiguous().numpy().tobytes()).hexdigest()[:12]
print('torch fp32: full(2thr)',h(full),'1thr',h(f1),'4thr',h(f4),'batch2',h(b2),'| first64 full',h(full[:64]),'incremental',h(inc),'max|d|',float((full[:64]-inc).abs().max()))
d=C.CDLL(os.path.abspath('engine/native.dll'));L=30;cap=1024;Q=49152*576+L*(576*1536*3+192*576*2+576*576*2)
q=np.fromfile('q.bin',np.int8);sw=np.fromfile('sw.bin',np.float32);nm=np.fromfile('nm.bin',np.float32);z=lambda n,t=np.float32:np.zeros(n,t);cs=z(cap*64);kk=z(cap*L*192);vv=z(cap*L*192);path=np.arange(cap,dtype=np.uint32);f=z(4096);sm=z(cap);xq=z(1536,np.int8);xs=z(48);lo=z(49152)
s=lambda a,n=None:(a.ctypes.data_as(C.c_void_p),C.c_size_t(a.size if n is None else n));u=C.c_uint32;d.rope_init(*s(cs),u(cap));out=[]
for i,t in enumerate(ids):
    d.forward(*s(q),*s(sw),*s(nm),*s(cs),*s(kk),*s(vv),*s(path,i+1),*s(f),*s(sm),*s(xq),*s(xs),*s(lo),u(t),u(cap),u(L),u(1));out.append(torch.from_numpy(lo.copy()))
o=torch.stack(out);p=torch.log_softmax(full,-1);r=torch.log_softmax(o,-1);kl=(p.exp()*(p-r)).sum(-1);y=torch.tensor(ids[1:])
nll=lambda l:float(-l[:-1].gather(1,y[:,None]).mean())
print('Blood Q8_0 vs HF fp32 over',len(ids),'positions: top1 agree',float((p.argmax(-1)==r.argmax(-1)).float().mean()),'mean KL',float(kl.mean()),'max KL',float(kl.max()),'ppl fp32',np.exp(nll(p)),'ppl blood',np.exp(nll(r)))
```

</details>

<details><summary>Decoding eval: `ev.py`</summary>

```python
import sys,json,random,time,re,torch,numpy as np
from transformers import AutoTokenizer,AutoModelForCausalLM
from datasets import load_dataset
mid,threads=sys.argv[1],int(sys.argv[2]);tasks=sys.argv[3].split(',');torch.set_num_threads(threads)
NT,NC=(int(x) for x in sys.argv[4].split('/'))
tok=AutoTokenizer.from_pretrained(mid);m=AutoModelForCausalLM.from_pretrained(mid,dtype=torch.float32).eval()
END=tok.convert_tokens_to_ids('<|im_end|>');R=random.Random(7)
def pick(ds,n):
    idx=list(range(len(ds)));R.shuffle(idx);return [ds[i] for i in idx[:n]]
def data(t):
    if t=='banking77':
        d=load_dataset('mteb/banking77');f=lambda x:x.lower().replace('_',' ').replace('?','')
        labs=sorted({f(x) for x in d['train']['label_text']})
        P=lambda q:f'Classify the intent of this bank customer message.\nMessage: {q}'
        g=lambda s,n:[(P(e['text']),labs,labs.index(f(e['label_text']))) for e in pick(d[s],n)]
        return g('test',NT),g('train',NC),P('N/A')
    if t=='agnews':
        d=load_dataset('fancyzhx/ag_news');labs=['World news','Sports','Business','Science and technology']
        P=lambda q:f'What is the topic of this news article? Choose from: World news, Sports, Business, Science and technology.\nArticle: {q}'
        g=lambda s,n:[(P(e['text'][:400]),labs,e['label']) for e in pick(d[s],n)]
        return g('test',NT),g('train',NC),P('N/A')
    if t=='live':
        q=[json.loads(l) for l in open('data/BFCL_v3_live_multiple.json',encoding='utf8')];a={}
        for l in open('data/possible_answer_BFCL_v3_live_multiple.json',encoding='utf8'):
            x=json.loads(l);a[x['id']]=list(x['ground_truth'][0])[0]
        q=[x for x in q if a.get(x['id']) in [f['name'] for f in x['function']] and len({f['name'] for f in x['function']})==len(x['function']) and sum(len(f['description'])+len(f['name']) for f in x['function'])<4000]
        q=pick(q,NT);P=lambda x,u:'Tools:\n'+'\n'.join(f"- {f['name']}: {f['description']}" for f in x['function'])+f'\n\nRequest: {u}\n\nWhich tool should be called? Reply with the tool name only.'
        return [(P(x,x['question'][0][-1]['content'][:1500]),[f['name'] for f in x['function']],[f['name'] for f in x['function']].index(a[x['id']])) for x in q],None,[P(x,'N/A') for x in q]
    if t=='bfcl':
        q=[json.loads(l) for l in open('data/BFCL_v3_multiple.json',encoding='utf8')];a={}
        for l in open('data/possible_answer_BFCL_v3_multiple.json',encoding='utf8'):
            x=json.loads(l);a[x['id']]=list(x['ground_truth'][0])[0]
        out=[]
        for x in q:
            names=[f['name'] for f in x['function']];desc='\n'.join(f"- {f['name']}: {f['description']}" for f in x['function'])
            u=x['question'][0][-1]['content'];out.append((f'Tools:\n{desc}\n\nRequest: {u}\n\nWhich tool should be called? Reply with the tool name only.',names,names.index(a[x['id']])))
        return out[:NT],None,[f'Tools:\n'+'\n'.join(f"- {f['name']}: {f['description']}" for f in x['function'])+'\n\nRequest: N/A\n\nWhich tool should be called? Reply with the tool name only.' for x in q][:NT]
def ctx(u):return tok.apply_chat_template([{'role':'user','content':u}],tokenize=False,add_generation_prompt=True)
@torch.no_grad()
def score(u,opts):
    c=tok(ctx(u),return_tensors='pt',add_special_tokens=False).input_ids;O=[tok(o,add_special_tokens=False).input_ids+[END] for o in opts]
    r=m(c,use_cache=True,logits_to_keep=1);L=max(map(len,O));B=len(O)
    x=torch.full((B,L),END);
    for i,o in enumerate(O):x[i,:len(o)]=torch.tensor(o)
    pk=r.past_key_values;pk.batch_repeat_interleave(B)
    lo=m(x[:,:-1],past_key_values=pk,use_cache=True).logits if L>1 else None
    first=torch.log_softmax(r.logits[0,-1],-1);res=[]
    rest=torch.log_softmax(lo,-1) if lo is not None else None
    for i,o in enumerate(O):res.append([first[o[0]].item()]+[rest[i,j-1,o[j]].item() for j in range(1,len(o))])
    return O,res
def greedy(O,S):
    live=list(range(len(O)));d=0
    while True:
        best=max(live,key=lambda i:S[i][d]);live=[i for i in live if O[i][d]==O[best][d]];d+=1
        if len(O[live[0]])==d and len(live)==1:return live[0],d-1
def expansions(O,S):
    import heapq
    h=[(0.0,())];n=0
    while h:
        p,pre=heapq.heappop(h)
        for i,o in enumerate(O):
            if tuple(o)==pre:return i,n-1
        n+=1;seen={}
        for i,o in enumerate(O):
            if tuple(o[:len(pre)])==pre and len(o)>len(pre):seen[o[len(pre)]]=S[i][len(pre)]
        for t,s in seen.items():heapq.heappush(h,(p-s,pre+(t,)))
for t in tasks:
    t0=time.time();te,ca,cf=data(t);rows=[]
    for k,(u,labs,y) in enumerate(te):
        O,S=score(u,labs);s=np.array([sum(x) for x in S]);n=np.array([len(x) for x in S])
        g,gd=greedy(O,S);ex,ne=expansions(O,S)
        c=np.array([sum(x) for x in score(cf[k] if isinstance(cf,list) else cf,labs)[1]]) if isinstance(cf,list) or k==0 else c
        if not isinstance(cf,list) and k==0:C0=c
        rows.append(dict(y=y,g=g,map=int(s.argmax()),ex=ex,ne=ne,gd=gd,nodes=len({tuple(o[:j]) for o in O for j in range(1,len(o))}),s=s.tolist(),c=(c if isinstance(cf,list) else C0).tolist(),n=n.tolist()))
    cal=[[sum(x) for x in score(u,l)[1]] for u,l,_ in ca] if ca else None
    json.dump(dict(model=mid,task=t,rows=rows,cal=cal),open(f"ev_{mid.split('/')[-1]}_{t}.json",'w'))
    print(mid,t,len(rows),'sec',round(time.time()-t0),flush=True)
```

</details>

<details><summary>Eval statistics: `an.py`</summary>

```python
import json,glob,numpy as np,sys,math
def mc(a,b): # exact McNemar two-sided
    x=sum(1 for i,j in zip(a,b) if i and not j);y=sum(1 for i,j in zip(a,b) if j and not i);n=x+y
    return x,y,min(1,2*sum(math.comb(n,k) for k in range(min(x,y)+1))/2**n) if n else 1.0
for f in sorted(glob.glob('ev_*.json')):
    d=json.load(open(f));R=d['rows'];Y=[r['y'] for r in R];N=len(R);ok=lambda P:[p==y for p,y in zip(P,Y)]
    g=ok([r['g'] for r in R]);mp=ok([r['map'] for r in R]);cf=ok([int(np.argmax(np.array(r['s'])-np.array(r['c']))) for r in R])
    out=dict(greedy=g,exactMAP=mp,contentfree=cf)
    post=None
    if d['cal']:
        b=np.log(np.mean([np.exp(np.array(c)-np.logaddexp.reduce(c)) for c in d['cal']],0)+1e-30);b2=np.mean(np.array(d['cal']),0)
        P=[np.array(r['s'])-b2 for r in R];out['batchcal']=ok([int(p.argmax()) for p in P]);post=P
    else: post=[np.array(r['s'])-np.array(r['c']) for r in R]
    err=np.mean([r['g']!=r['map'] for r in R]);ne=np.array([r['ne'] for r in R]);nd=np.array([r['nodes'] for r in R])
    assert all(r['ex']==r['map'] or abs(r['s'][r['ex']]-r['s'][r['map']])<1e-9 for r in R)
    conf=np.array([np.exp(p-np.logaddexp.reduce(p)).max() for p in post]);best='batchcal' if d['cal'] else 'contentfree';o=np.argsort(-conf);acc=np.array(out[best])[o]
    print(f"{d['model'].split('/')[-1]:24s} {d['task']:10s} N={N}",' '.join(f"{k}={100*np.mean(v):.1f}" for k,v in out.items()),f"| greedy!=MAP {100*err:.1f}% | expansions med {np.median(ne):.0f} p95 {np.percentile(ne,95):.0f} of trie {np.median(nd):.0f} | McN greedy-vs-{best} {mc(g,out[best])} | sel acc@25/50%cov {100*acc[:N//4].mean():.0f}/{100*acc[:N//2].mean():.0f}")
```

</details>

<details><summary>Export 10 items for the WASM check: `dumpb.py`</summary>

```python
import json
from transformers import AutoTokenizer
tok=AutoTokenizer.from_pretrained('HuggingFaceTB/SmolLM2-135M-Instruct');END=tok.convert_tokens_to_ids('<|im_end|>')
c=lambda u:tok(tok.apply_chat_template([{'role':'user','content':u}],tokenize=False,add_generation_prompt=True),add_special_tokens=False).input_ids
q=[json.loads(l) for l in open('data/BFCL_v3_multiple.json',encoding='utf8')];R=json.load(open('ev_SmolLM2-135M-Instruct_bfcl.json'))['rows'];o=[]
import statistics as S
for x,r in list(zip(q,R)):
    n=[f['name'] for f in x['function']];d='Tools:\n'+'\n'.join(f"- {f['name']}: {f['description']}" for f in x['function']);t='\n\nWhich tool should be called? Reply with the tool name only.'
    o.append(dict(a=c(f"{d}\n\nRequest: {x['question'][0][-1]['content']}{t}"),b=c(f"{d}\n\nRequest: N/A{t}"),O=[tok(k,add_special_tokens=False).input_ids+[END] for k in n],y=r['y'],g=r['g'],m=r['map'],s=r['s'],c=r['c']))
json.dump(o[:200:20],open('bfcl_items.json','w'))
nf=[len(z['O']) for z in o];print('options per item',{k:nf.count(k) for k in set(nf)},'random baseline %.1f%%'%(100*S.mean(1/k for k in nf)),'always-first %.1f%%'%(100*S.mean(z['y']==0 for z in o)),'always-last %.1f%%'%(100*S.mean(z['y']==len(z['O'])-1 for z in o)),'prompt tok med',S.median(len(z['a']) for z in o))
import re
def lex(x):
    qs=set(re.findall(r'[a-z]+',x['question'][0][-1]['content'].lower()));return max(range(len(x['function'])),key=lambda i:len(qs&set(re.findall(r'[a-z]+',(x['function'][i]['name']+' '+x['function'][i]['description']).lower()))))
print('bag-of-words overlap baseline %.1f%%'%(100*S.mean(lex(x)==z['y'] for x,z in zip(q,o))))
```

</details>

<details><summary>Decisions inside Blood WASM: `bfb.mjs`</summary>

```js
import {gguf,engine} from './lib.mjs';import fs from 'fs';import crypto from 'crypto'
const g=gguf('models/smol135-q8.gguf');const m=engine(process.argv[2]||'engine/simd.wasm',g,{cap:900});const H=crypto.createHash('sha256');const IT=JSON.parse(fs.readFileSync('bfcl_items.json'))
const lse=L=>{let M=-1e9;for(const x of L)if(x>M)M=x;let s=0;for(const x of L)s+=Math.exp(x-M);return M+Math.log(s)}
let ag=0,am=0,ac=0,ok=0,dmax=0;const lat=[]
for(const it of IT){let sh=0;while(it.a[sh]===it.b[sh])sh++;let next=0;const base=[];const step=(tok,path)=>{const p=[...path,next++];m.fwd(tok,p,1);H.update(Buffer.from(m.e.memory.buffer,m.M.lo,196608));return p}
 let root=base;for(let i=0;i<sh;i++)root=step(it.a[i],root) // toolset prefix: cached once per tool list
 const scoreAll=ids=>{let p=root;for(const t of ids.slice(sh))p=step(t,p);const S=it.O.map(()=>0);const rec=(p,opts,d)=>{const L=m.logits(),Z=lse(L);const by=new Map();for(const i of opts){const t=it.O[i][d];S[i]+=L[t]-Z;(by.get(t)||by.set(t,[]).get(t)).push(i)}for(const[t,o]of by){const live=o.filter(i=>it.O[i].length>d+1);if(live.length){const q=step(t,p);rec(q,live,d+1)}}};rec(p,it.O.map((_,i)=>i),0);return S}
 const C=scoreAll(it.b);const t0=performance.now();const S=scoreAll(it.a);lat.push(performance.now()-t0);const am_=a=>a.indexOf(Math.max(...a));const c=am_(S.map((x,i)=>x-C[i])),ref=am_(it.s.map((x,i)=>x-it.c[i]));if(am_(S)===it.m)am++;if(c===ref)ac++;if(c===it.y)ok++;S.forEach((x,i)=>dmax=Math.max(dmax,Math.abs(x-it.s[i])))}
lat.sort((a,b)=>a-b);console.log(process.versions.bun?'JSC':'V8','items',IT.length,'MAP agrees with torch fp32',am,'calibrated agrees',ac,'correct',ok,'max |dlogP|',dmax.toFixed(2),'decision ms (tool prefix+prior cached) med',lat[lat.length>>1].toFixed(0),'max',lat.at(-1).toFixed(0),'receipt',H.digest('hex').slice(0,32))
```

</details>

<details><summary>Word-overlap baseline: `bow.py`</summary>

```python
import json,re,math,random,statistics as S
from collections import Counter
T=lambda s:re.findall(r'[a-z]+',re.sub(r'([a-z])([A-Z])',r'\1 \2',s).lower())
def lexers(q,docs):
    Q=set(T(q));D=[set(T(d)) for d in docs];df=Counter(w for d in D for w in d);n=len(D)
    o=[len(Q&d) for d in D];i=[sum(math.log(1+n/df[w]) for w in Q&d) for d in D];return o.index(max(o)),i.index(max(i))
for t in('multiple','live_multiple'):
    q=[json.loads(l) for l in open(f'data/BFCL_v3_{t}.json',encoding='utf8')];a={}
    for l in open(f'data/possible_answer_BFCL_v3_{t}.json',encoding='utf8'):x=json.loads(l);a[x['id']]=list(x['ground_truth'][0])[0]
    r=[];
    for x in q:
        n=[f['name'] for f in x['function']];u=x['question'][0][-1]['content']
        if a.get(x['id']) not in n or len(set(n))<len(n):continue
        y=n.index(a[x['id']]);o,i=lexers(u,[f['name']+' '+f['description'] for f in x['function']]);r.append((1/len(n),o==y,i==y,y==0,len(n),sum(len(f['description'])+len(f['name']) for f in x['function'])/4))
    print(t,'N',len(r),'random %.1f overlap %.1f idf %.1f first %.1f'%tuple(100*S.mean(z[k] for z in r) for k in(0,1,2,3)),'opts med',S.median(z[4] for z in r),'max',max(z[4] for z in r),'desc tok med',S.median(z[5] for z in r),'p90',sorted(z[5] for z in r)[int(.9*len(r))])
```

</details>

