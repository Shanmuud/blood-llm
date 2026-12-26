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
