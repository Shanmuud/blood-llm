# One Bit Liar

**Flip one bit in an AI and its story can read the same, but your browser tab re-runs it and catches the lie.**

A web page that runs a small language model in your own tab. It shows you two stories, one of them made by a model with a single flipped weight bit, and lets your tab find the difference. You can then fork a story at any word and send a friend a link that asks: *can you tell?*

No server, no account, no analytics. The plan and the frozen contracts are in [`PLAN.md`](PLAN.md).

## The page

Three tabs, under a strip that shows what the engine is doing: tokens per second, size, imports, heap allocations per token, FMAs and the build in use. The **SIMD128** switch swaps in the other build, replays your prompt and says whether the final SHA-256 is the same.

1. **X-Ray & Tamper Lab.** Opens on a recorded round, then goes live. Run a prompt and read the SHA-256 of every layer. Tap a word of the answer to see what else the model weighed, and fork the story there. **Inject 1-bit weight flip** changes one bit, re-runs the story and halves its way to the first word affected, then to the layer.
2. **Blind Guess.** Two identical stories. Tap the one you think was tampered with.
3. **Verified Evals.** Longer receipts, loaded only when you open them.

**Dare.** From the lab, send a story honest or hide one flipped bit in it. The link does not say which: your friend's tab finds out.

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
- Real iPhone, real Safari and real ARM64 results are launch gates in `PLAN.md` section 9, not claims made here.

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
