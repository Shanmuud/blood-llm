# Eval receipts and the grammar module

`package.blood` builds Blood's own `grammar` package as a WASM module; we write no grammar code (`host.blood` is empty
because a package needs one source file).

```bash
cd grammar && blood pkg fetch
blood build grammar --target wasm32-unknown-unknown --emit cdylib --release --lto thin --opt 3 -o ../web/wasm/blood_grammar.wasm
```

Result with Blood 0.0.23: 1,368,393 bytes, 0 imports, SHA-256 `3a5e41652ef9004256a4ceaef835d8c6ce2606c696ad95c1060b09bc41d104f8`.

## Regenerating `web/data/eval-receipts.json`

```bash
node script/fetch_models.mjs smollm2-135m-q4_0
python -m venv .venv && .venv/bin/pip install -r grammar/requirements.txt   # Windows: .venv\Scripts\pip
PYTHON=.venv/bin/python node grammar/make_receipts.mjs                      # about 7 minutes on 8 cores
```

The data (BLiMP, BFCL v3 "simple") is downloaded at a pinned revision, checked by SHA-256, kept outside the repo and
never committed. Python is used for one number only: the BLiMP word-frequency baseline.

## The schema order matters

The receipt stores the schema as canonical JSON (keys sorted), and the module compiles exactly that string. The grammar
writes arguments in the schema's order, so they come out alphabetically: 41 of 100 right, 97 valid (3 answers reach the
220-token limit). With BFCL's own key order, the same engine and module give 46 right and 100 valid, the research's
numbers. The published numbers are the ones the stored, hashed schema produces.
