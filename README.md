# One Bit Liar

**Flip one bit in an AI and its story can read the same, but your browser tab re-runs it and catches the lie.**

A web page that runs a small language model in your own tab. It puts an honest engine and a 1-bit flipped engine side by side: both write the same words, while a chained SHA-256 of every layer splits at the first affected word and layer, and binary search finds it in about 10 comparisons. You can fork a story at any word, flip a bit of your own, and copy a receipt URL that any other browser can re-run and check.

**Live:** [blood.rishi.boo](https://blood.rishi.boo) · mirror: [shanmuud.github.io/blood-llm](https://shanmuud.github.io/blood-llm/)

No server, no account, no analytics. The plan and the frozen contracts are in [`PLAN.md`](PLAN.md).

## The page

Three tabs, under a strip that shows what the engine is doing: tokens per second, size, imports, heap allocations per token, FMAs and the build in use. The **SIMD128** switch swaps in the other build, replays your prompt and says whether the final SHA-256 is the same.

1. **X-Ray & Tamper Lab.** A plain explainer and three steps, then the **stealth duel**: the honest engine and the 1-bit flipped engine side by side. It opens on a recorded flip; **Replay stealth corruption** writes both stories in lockstep, snaps the first diverged layer (`park`, layer 4 of 5) and plays the binary search. **Flip a new 1-bit weight** flips a bit of your own story, shows where (tensor, layer, byte, mask) and searches for it. Tap a word of the honest story to see its layer hashes on both cards and what else the model weighed, and fork the story there. Below: prompt, model and sampling, and the **verifiable receipt URL** card.
2. **Blind Guess.** Two identical stories. Tap the one you think was tampered with.
3. **Verified Evals.** Longer receipts, loaded only when you open them.

**Receipt URLs.** **Copy honest receipt (#r=)** or **Copy flipped receipt (#r=)** puts a self-contained URL on your clipboard: the prompt, the seed and 4 bytes of every layer hash. Open it in Safari, Firefox or on your phone and that browser re-runs the model and checks the bits. The box around it reads the same for both; only a check says which one it is.

**How it works.** Four cards below the lab: why AI runs normally drift, catching one flipped bit in 10 comparisons, declared forks vs hidden lies, and what this proves and does not.

## Run it

The page is plain files with no build step. Serve `web/` with any static server:

```bash
npx http-server web
```

Then open the address it prints. Opening `index.html` as a file will not work: module scripts and workers need `http://` or `https://`.

The page uses the worker in `web/js/worker-engine.js` and the recorded round in `web/data/recorded-demo.json`.

Models: the 260K model ships with the page (1 MB). The 15M (19 MB) and SmolLM2-135M (92 MB) models are downloaded from Hugging Face only after you press a button that states the size, and are then kept in your browser.

## Test it

```bash
npm ci && npx playwright install chromium
./script/test_fast                        # every test, quick form
node tests/verify_ui.mjs                  # the page, in full
node tests/verify_ui.mjs --browser=webkit # also: firefox
node tests/verify_ui.mjs --screenshots    # rewrite tests/ui-fakes/screenshots/
```

The page tests replace the model with a stand-in (`tests/ui-fakes/`). `./script/test` also builds the engine and needs the Blood toolchain (0.0.23).

## What it does not prove

- A match means this exact story came from this exact model. **It does not mean the story is true.**
- **It does not say who sent a link**, or who ran the model. There are no signatures.
- It re-runs **small** models. It does not audit ChatGPT or any hosted AI.
- "First word affected" is not "the word someone attacked": the flipped bit can come a few words earlier.
- A link that cannot be judged (damaged, another engine version, a browser that computes differently) is never shown as tampered with. Only a real difference in the numbers, or a word the model did not choose and the link did not declare, is.
- SmolLM2 accepts plain English letters, numbers and punctuation only.
- CI (13 of 13 jobs green on `main`) runs the engine and the page bit-identically on Linux x86-64, Linux ARM64 (Neoverse-V3), macOS on Apple M1, Chromium, Firefox, WebKit and real Safari 27.2. Real iPhone and Android phones are not tested yet: they stay launch gates in `PLAN.md` section 9.

## Credits

- [BitExact LLM, arXiv 2612.14014](https://arxiv.org/abs/2612.14014): receipts and layer search came first.
- [Verde, arXiv 2502.19405](https://arxiv.org/abs/2502.19405): the search idea.
- [`elberacasa/llama.blood`](https://github.com/elberacasa/llama.blood): a Blood engine that is also bit-identical in our x86 test.
- [`karpathy/tinyllamas`](https://huggingface.co/karpathy/tinyllamas): the story models.
- [SmolLM2](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct): the chat model.
- [Blood](https://github.com/anomalyco/blood): the language the engine is written in.

## Licences

Our code is MIT: see [`LICENSE`](LICENSE). The models keep their own licences:

| Model | Source of the weights | Licence | GGUF file used |
|---|---|---|---|
| stories260K | `karpathy/tinyllamas` | MIT | self-hosted copy of `ggml-org/models-moved` (that repository carries no licence tag) |
| stories15M q4_0 | `karpathy/tinyllamas` | MIT | downloaded from `ggml-org/models-moved` |
| SmolLM2-135M-Instruct q4_0 | `HuggingFaceTB` | Apache-2.0 | downloaded from `bartowski/SmolLM2-135M-Instruct-GGUF` |

Every model file is pinned by commit and SHA-256 in `web/wasm/manifest.json`.
