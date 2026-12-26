// Engine verification (PLAN.md 7.1). Full mode needs `bash script/test` to have built the native program.
// --fast: the 260K part only, using nothing but files in the repo.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { MODELS } from '../script/models.mjs'
import { hex } from '../web/js/receipt.js'
import { drawTamper, mulberry32 } from '../web/js/tamper.js'

const FAST = process.argv.includes('--fast')
const NONE = 0xffffffff
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'))
const GOLD = json('golden/engine.json'), M = json('web/wasm/manifest.json')
const BUILDS = { simd: 'onebitliar_simd.wasm', scalar: 'onebitliar_scalar.wasm' }
const NATIVE = process.platform === 'win32' ? 'eng/out/bl.exe' : 'eng/out/bl'
const wasmBytes = Object.fromEntries(Object.entries(BUILDS).map(([k, f]) => [k, fs.readFileSync('web/wasm/' + f)]))
const gguf = new Map()
const modelBytes = m => { if (!gguf.has(m.key)) gguf.set(m.key, fs.readFileSync(m.path)); return gguf.get(m.key) }

let failed = 0
function check(name, fn) {
  const t = Date.now()
  try { fn(); console.log(`ok    ${name} (${Date.now() - t} ms)`) }
  catch (e) { failed++; console.log(`FAIL  ${name}\n      ${e.message.replaceAll('\n', '\n      ')}`) }
}

// ---------- WASM harness ----------

const SCRATCH = 1 << 20

/** One WASM instance. Views are rebuilt on every access: memory grows inside bl_append and bl_open. */
function instantiate(bytes) {
  const mod = new WebAssembly.Module(bytes)
  const x = new WebAssembly.Instance(mod, {}).exports
  x.__wasm_call_ctors?.()
  const s = x.blood_alloc(SCRATCH, 16) >>> 0
  assert.ok(s, 'blood_alloc failed')
  const u8 = (at = s, n) => new Uint8Array(x.memory.buffer, at, n)
  const u32 = (n, at = s) => new Uint32Array(x.memory.buffer, at, n)
  return { mod, x, s, u8, u32, put: ids => u32(ids.length).set(ids) }
}

/** Copies a GGUF into a staging handle in chunks. */
function stage(w, g) {
  const st = w.x.bl_new(g.length)
  assert.ok(st, 'bl_new failed')
  for (let at = 0; at < g.length; at += SCRATCH) {
    const c = g.subarray(at, at + SCRATCH)
    w.u8().set(c)
    assert.equal(w.x.bl_append(st, w.s, c.length), 0, 'bl_append')
  }
  return st
}

/** Returns bl_open's code and, on 0, the engine handle. */
function tryOpen(w, g, slots) {
  const st = stage(w, g)
  const code = w.x.bl_open(st, slots, w.s, 1)
  return { code, staging: st, h: code === 0 ? new DataView(w.x.memory.buffer).getBigUint64(w.s, true) : null }
}

class Engine {
  constructor(wasm, model, { slots = 256, bytes = modelBytes(model) } = {}) {
    this.w = instantiate(wasm)
    this.model = model
    const r = tryOpen(this.w, bytes, slots)
    assert.equal(r.code, 0, 'bl_open ' + r.code)
    this.h = r.h
  }
  begin(flags, seed, temp_centi, ids) { this.w.put(ids); return this.w.x.bl_begin(this.h, flags, seed, temp_centi, this.w.s, ids.length) }
  eval(parent, toks, want = 2) { this.w.put(toks); return this.w.x.bl_eval(this.h, parent, this.w.s, toks.length, want) }
  choose(node) { return this.w.x.bl_choose(this.h, node) }
  step(parent, toks, want = 2) { const n = this.eval(parent, toks, want); assert.ok(n >= 0, `bl_eval ${n}`); return n }
  final(node) {
    const n = (this.model.layers + 2) * 32
    assert.equal(this.w.x.bl_chain(this.h, node, this.w.s, n), 0, 'bl_chain')
    return hex(this.w.u8(this.w.s + n - 32, 32))
  }
  allLogits() { assert.equal(this.w.x.bl_all(this.h, this.w.s, 32), 0, 'bl_all'); return hex(this.w.u8(this.w.s, 32)) }
  feed(tokens, batch, node = NONE) {
    for (let i = 0; i < tokens.length; i += batch) node = this.step(node, tokens.slice(i, i + batch))
    return node
  }
  /** The model writes n_gen tokens, one at a time. flags 3 = receipt plus the all-logits hash. */
  run({ prompt_ids, n_gen, seed, temp_centi }, { flags = 3, batch = 8 } = {}) {
    assert.equal(this.begin(flags, seed, temp_centi, prompt_ids), 0, 'bl_begin')
    let node = this.feed(prompt_ids, batch)
    const gen = []
    for (let i = 0; i < n_gen; i++) {
      const t = this.choose(node)
      assert.ok(t >= 0, `bl_choose ${t}`)
      gen.push(t)
      node = this.step(node, [t])
    }
    return { gen, node, final: this.final(node) }
  }
  free() { this.w.x.bl_free(this.h) }
}

// ---------- golden hashes ----------

const greedy = (key, c) => ({ prompt_ids: c.prompt_ids, n_gen: GOLD[key].n_greedy, seed: 0, temp_centi: 0 })
const sampled = (key, c) => ({ prompt_ids: c.prompt_ids, n_gen: GOLD[key].n_sampled, seed: c.seed, temp_centi: GOLD[key].temp_centi })
const models = FAST ? MODELS.slice(0, 1) : MODELS
const buildsFor = m => (m.key.startsWith('smollm2') ? ['simd'] : ['simd', 'scalar'])

function wasmGoldens(label, wasm, m) {
  check(`${label} ${m.key}: greedy and sampled golden hashes, all-logits prefix`, () => {
    const e = new Engine(wasm, m)
    for (const [i, c] of GOLD[m.key].cases.entries()) {
      assert.equal(e.run(greedy(m.key, c)).final, c.greedy_final, `case ${i} greedy`)
      assert.ok(e.allLogits().startsWith(c.greedy_all_logits_prefix), `case ${i} all-logits ${e.allLogits()}`)
      assert.equal(e.run(sampled(m.key, c)).final, c.sampled_final, `case ${i} sampled`)
    }
    e.free()
  })
}

function native(m, n, seed, temp, prompts) {
  assert.ok(fs.existsSync(NATIVE), `${NATIVE} is missing: run bash script/test`)
  const out = execFileSync(NATIVE, [m.path, `${n}`, `${seed}`, `${temp}`, ...prompts.map(p => p.join(','))], { encoding: 'utf8' })
  return out.trim().split('\n').map(l => { const [final, all] = l.trim().split(' '); return { final, all } })
}

for (const m of models) {
  for (const b of buildsFor(m)) wasmGoldens(b, wasmBytes[b], m)
  check(`self-test ${m.key}`, () => {
    for (const b of Object.keys(BUILDS)) {
      const e = new Engine(wasmBytes[b], m)
      const st = M.models.find(x => x.key === m.key).selftest
      assert.equal(e.run(st, { flags: 1 }).final, st.final, b)
      e.free()
    }
  })
  if (FAST) continue
  check(`native ${m.key}: greedy and sampled golden hashes`, () => {
    const g = GOLD[m.key], got = native(m, g.n_greedy, 0, 0, g.cases.map(c => c.prompt_ids))
    g.cases.forEach((c, i) => {
      assert.equal(got[i].final, c.greedy_final, `case ${i} greedy`)
      assert.ok(got[i].all.startsWith(c.greedy_all_logits_prefix), `case ${i} all-logits ${got[i].all}`)
      assert.equal(native(m, g.n_sampled, c.seed, g.temp_centi, [c.prompt_ids])[0].final, c.sampled_final, `case ${i} sampled`)
    })
  })
}

// ---------- GGUF surgery: change one tensor's declared type ----------

const F32 = 0, Q4_0 = 2, Q8_0 = 8
const BLOCK = { [Q4_0]: 18, [Q8_0]: 34 }

/** Where each tensor's type field and data start. */
function tensorTable(g) {
  const v = new DataView(g.buffer, g.byteOffset, g.byteLength)
  let p = 8
  const u32 = () => { const x = v.getUint32(p, true); p += 4; return x }
  const u64 = () => { const x = Number(v.getBigUint64(p, true)); p += 8; return x }
  const str = () => { const n = u64(), s = g.toString('utf8', p, p + n); p += n; return s }
  const size = [1, 1, 2, 2, 4, 4, 4, 1, null, null, 8, 8, 8]
  const skip = type => {
    if (type === 8) str()
    else if (type === 9) { const t = u32(), n = u64(); for (let i = 0; i < n; i++) skip(t) }
    else p += size[type]
  }
  const nTensors = u64(), nKv = u64()
  let align = 32
  for (let i = 0; i < nKv; i++) {
    const key = str(), type = u32()
    if (key === 'general.alignment') align = v.getUint32(p, true)
    skip(type)
  }
  const list = Array.from({ length: nTensors }, () => {
    const name = str(), dims = Array.from({ length: u32() }, u64), typeAt = p
    p += 4
    return { name, dims, typeAt, offset: u64() }
  })
  const data = Math.ceil(p / align) * align
  return new Map(list.map(t => [t.name, { ...t, at: data + t.offset }]))
}

/** A copy of the model that declares `name` as `type`. Block scales become 0 so that only the type itself can be refused. */
function retype(g, name, type) {
  const t = tensorTable(g).get(name), out = Buffer.from(g)
  assert.ok(t, 'no tensor ' + name)
  out.writeUInt32LE(type, t.typeAt)
  const blocks = t.dims.reduce((a, b) => a * b, 1) / 32
  for (let b = 0; b < blocks; b++) out.writeUInt16LE(0, t.at + b * BLOCK[type])
  return out
}

// ---------- engine rules ----------

const E_HANDLE = -1, E_GGUF = -2, E_TENSOR = -3, E_FULL = -4, E_NAN = -5, E_ARG = -6
const SPEC_EXPORTS = 'abi new append open free info begin eval trim choose top8 chain root logprob masked_argmax tensor poke encode decode all allocs math'.split(' ').map(n => 'bl_' + n)
const RUNTIME_EXPORTS = ['memory', '__wasm_call_ctors', 'blood_alloc', 'blood_free', '__blood_last_trap_ptr']
const TEXT = 8192, OUT = 1 << 19 // offsets inside the scratch buffer

function encode(e, text, flags, cap = 4096) {
  const b = Buffer.from(text, 'utf8')
  e.w.u8(e.w.s + TEXT, b.length).set(b)
  const n = e.w.x.bl_encode(e.h, e.w.s + TEXT, b.length, flags, e.w.s + OUT, cap)
  return n < 0 ? n : [...e.w.u32(n, e.w.s + OUT)]
}
function decode(e, ids, cap = 1 << 16) {
  e.w.put(ids)
  const n = e.w.x.bl_decode(e.h, e.w.s, ids.length, e.w.s + OUT, cap)
  return n < 0 ? n : Buffer.from(e.w.u8(e.w.s + OUT, n)).toString('utf8')
}

const simd = wasmBytes.simd
const first = m => GOLD[m.key].cases[0]

check('WASM: exact export list and no imports', () => {
  for (const [b, bytes] of Object.entries(wasmBytes)) {
    const mod = new WebAssembly.Module(bytes)
    assert.deepEqual(WebAssembly.Module.imports(mod), [], b)
    assert.deepEqual(WebAssembly.Module.exports(mod).map(x => x.name).sort(), [...SPEC_EXPORTS, ...RUNTIME_EXPORTS].sort(), b)
  }
})

for (const m of models) {
  check(`${m.key}: batches of 1 and 8 give the same hashes`, () => {
    for (const b of buildsFor(m)) {
      const e = new Engine(wasmBytes[b], m), r = sampled(m.key, first(m))
      const one = e.run(r, { batch: 1 }), oneAll = e.allLogits()
      assert.equal(one.final, first(m).sampled_final, b)
      assert.equal(e.begin(3, r.seed, r.temp_centi, r.prompt_ids), 0)
      // bl_eval refuses a wrong prompt token, so a replay of prompt plus answer proves the prompt was followed too.
      const eight = e.feed([...r.prompt_ids, ...one.gen], 8)
      assert.equal(e.final(eight), one.final, b)
      assert.equal(e.allLogits(), oneAll, b)
      e.free()
    }
  })

  check(`${m.key}: no heap allocation while decoding`, () => {
    for (const b of buildsFor(m)) {
      const w0 = instantiate(wasmBytes[b]), before = w0.x.bl_allocs()
      w0.x.bl_free(tryOpen(w0, modelBytes(m), 64).h)
      assert.ok(w0.x.bl_allocs() > before, 'control: opening a model must be counted')
      const e = new Engine(wasmBytes[b], m), c = first(m)
      assert.equal(e.begin(1, c.seed, 80, c.prompt_ids), 0)
      const start = e.w.x.bl_allocs()
      let node = e.feed(c.prompt_ids, 8)
      for (let i = 0; i < 12; i++) node = e.step(node, [e.choose(node)])
      e.final(node)
      assert.equal(e.w.x.bl_allocs() - start, 0n, b)
      e.free()
    }
  })

  check(`${m.key}: a NaN gives E_NAN, and undoing the bit restores the golden hash`, () => {
    const e = new Engine(simd, m), c = first(m), want = c.sampled_final
    assert.equal(e.run(sampled(m.key, c)).final, want)
    // Tensor 3 is layer 0's attn_norm: F32, and read by every token. Set all eight exponent bits of its first value.
    assert.equal(e.w.x.bl_tensor(e.h, 3, e.w.s, 4), 0)
    const [type, , , at] = e.w.u32(4)
    assert.equal(type, F32)
    const g = modelBytes(m), flips = [[at + 2, 0x80 & ~g[at + 2]], [at + 3, 0x7f & ~g[at + 3]]].filter(f => f[1])
    const poke = () => { for (const [i, x] of flips) assert.equal(e.w.x.bl_poke(e.h, i, x), 0, 'bl_poke') }
    poke()
    assert.equal(e.begin(1, c.seed, 80, c.prompt_ids), 0)
    assert.equal(e.eval(NONE, c.prompt_ids.slice(0, 8)), E_NAN)
    poke()
    assert.equal(e.run(sampled(m.key, c)).final, want)
    e.free()
  })
}

const tiny = MODELS[0]

check('G1: a reused slot that was not scored cannot be chosen from', () => {
  const e = new Engine(simd, tiny)
  assert.equal(e.begin(0, 1, 80, [1]), 0)
  assert.equal(e.step(NONE, [1], 1), 0)
  assert.ok(e.choose(0) >= 0)
  assert.equal(e.begin(0, 1, 80, [1]), 0)
  assert.equal(e.step(NONE, [1], 0), 0)
  assert.equal(e.choose(0), E_ARG)
  assert.equal(e.choose(5), E_ARG)
  e.free()
})

check('G2: every norm tensor must be F32', () => {
  const open = g => tryOpen(instantiate(simd), g, 8).code
  // Control: the same surgery on a weight matrix loads, so what follows is refused for being a norm.
  assert.equal(open(retype(modelBytes(tiny), 'blk.1.attn_q.weight', Q8_0)), 0)
  for (const name of ['blk.1.attn_norm.weight', 'blk.4.ffn_norm.weight', 'output_norm.weight']) assert.equal(open(retype(modelBytes(tiny), name, Q8_0)), E_TENSOR, name)
})

/** In the Q4_0 tensor at idx: the 2 scale bytes of a block are refused, its 16 payload bytes accepted. */
function g3(e, idx) {
  assert.equal(e.w.x.bl_tensor(e.h, idx, e.w.s, 4), 0)
  const [type, , , at] = e.w.u32(4)
  assert.equal(type, Q4_0)
  const block = at + 18
  for (let i = 0; i < 18; i++) {
    assert.equal(e.w.x.bl_poke(e.h, block + i, 1), i < 2 ? E_ARG : 0, 'byte ' + i)
    if (i >= 2) assert.equal(e.w.x.bl_poke(e.h, block + i, 1), 0)
  }
  for (const flip of [0, 256]) assert.equal(e.w.x.bl_poke(e.h, block + 2, flip), E_ARG, 'flip ' + flip)
}

function outsideTensors(e, g) {
  const t = [...tensorTable(g).values()], lowest = Math.min(...t.map(x => x.at))
  for (const at of [0, lowest - 1, g.length, 0xffffffff]) assert.equal(e.w.x.bl_poke(e.h, at, 1), E_ARG, 'offset ' + at)
}

check('G3: only weight payload bytes can be flipped (260K, one tensor declared Q4_0)', () => {
  const g = retype(modelBytes(tiny), 'blk.0.attn_q.weight', Q4_0), e = new Engine(simd, tiny, { bytes: g })
  g3(e, 3 + 2)
  outsideTensors(e, g)
  e.free()
})

if (!FAST) check('G3: only weight payload bytes can be flipped (15M, a real Q4_0 block)', () => {
  const m = MODELS[1], e = new Engine(simd, m)
  g3(e, 3 + 2)
  outsideTensors(e, modelBytes(m))
  e.free()
})

check('a receipt accepts only its own scoring mode and prompt', () => {
  const e = new Engine(simd, tiny), c = first(tiny)
  assert.equal(e.begin(1, 1, 80, c.prompt_ids), 0)
  for (const want of [0, 1, 3]) assert.equal(e.eval(NONE, c.prompt_ids, want), E_ARG, 'want ' + want)
  const wrong = [...c.prompt_ids]
  wrong[2]++
  assert.equal(e.eval(NONE, wrong), E_ARG)
  assert.ok(e.eval(NONE, c.prompt_ids) >= 0)
  e.free()
})

check('every error code in PLAN 3.2 is produced', () => {
  const w = instantiate(simd), x = w.x, g = modelBytes(tiny)
  // E_HANDLE: a handle that never existed, and one that bl_open has used up.
  assert.equal(x.bl_append(12345n, w.s, 1), E_HANDLE)
  assert.equal(x.bl_choose(12345n, 0), E_HANDLE)
  const bad = tryOpen(w, Buffer.alloc(64), 8)
  assert.equal(bad.code, E_GGUF)
  assert.equal(x.bl_append(bad.staging, w.s, 1), E_HANDLE, 'staging is consumed even on error')
  assert.equal(x.bl_open(bad.staging, 8, w.s, 1), E_HANDLE)
  assert.equal(tryOpen(w, retype(g, 'output_norm.weight', Q8_0), 8).code, E_TENSOR)
  assert.equal(tryOpen(w, g, 4097).code, E_ARG)

  const e = new Engine(simd, tiny, { slots: 8 })
  assert.equal(e.begin(0, 1, 80, [1]), 0)
  const node = e.step(NONE, [1, 2, 3, 4, 5, 6, 7, 8])
  assert.equal(e.eval(node, [1]), E_FULL, 'no free slot')
  assert.equal(encode(e, 'once upon a time', 1, 1), E_FULL)
  assert.equal(decode(e, encode(e, 'once upon a time', 1), 1), E_FULL)
  assert.equal(decode(e, [tiny.vocab]), E_ARG)
  assert.equal(e.begin(0, 1, 80, [1]), 0, 'frees the slots')
  assert.equal(e.eval(NONE, [tiny.vocab]), E_ARG)
  assert.equal(e.eval(NONE, [1, 2, 3, 4, 5, 6, 7, 8, 9]), E_ARG)
  assert.equal(e.begin(0, 1, 1001, [1]), E_ARG)
  e.free()
  assert.equal(e.choose(0), E_HANDLE, 'freed engine')
  // E_NAN is produced by the NaN check above.
})

// PLAN D1: with "% tot" in the sampler about 6 of 100 lies keep the text. Scaling must keep at least 90.
check('D1: 100 effective mid-story flips on 260K mostly leave the text unchanged', () => {
  const e = new Engine(simd, tiny), c = first(tiny)
  const recipe = { prompt_ids: c.prompt_ids, n_gen: tiny.story_tokens, seed: c.seed, temp_centi: 80 }
  const honest = e.run(recipe, { flags: 1, batch: 1 })
  const tensor = i => { assert.equal(e.w.x.bl_tensor(e.h, i, e.w.s, 4), 0); const [type, rows, cols, offset] = e.w.u32(4); return { type, rows, cols, offset } }
  const rand = mulberry32(1)
  let effective = 0, unchanged = 0, draws = 0
  while (effective < 100 && draws++ < 200) {
    const t = drawTamper(rand, { layers: tiny.layers, promptLen: recipe.prompt_ids.length, nGen: recipe.n_gen, tensor })
    assert.equal(e.begin(1, recipe.seed, recipe.temp_centi, recipe.prompt_ids), 0)
    let node = e.feed(recipe.prompt_ids, 1)
    const gen = []
    for (let i = 0; i < recipe.n_gen; i++) {
      gen.push(e.choose(node))
      if (recipe.prompt_ids.length + i === t.step) assert.equal(e.w.x.bl_poke(e.h, t.at, t.flip), 0, 'bl_poke')
      node = e.step(node, [gen[i]])
    }
    const differs = e.final(node) !== honest.final
    assert.equal(e.w.x.bl_poke(e.h, t.at, t.flip), 0, 'undo')
    if (!differs) continue
    effective++
    if (gen.join() === honest.gen.join()) unchanged++
  }
  console.log(`      ${unchanged} of ${effective} effective flips left the text unchanged (${draws} draws)`)
  assert.equal(effective, 100)
  assert.ok(unchanged >= 90, `only ${unchanged} unchanged`)
  assert.equal(e.run(recipe, { flags: 1, batch: 1 }).final, honest.final, 'a flip was left behind')
  e.free()
})

// ---------- tokenizer ----------

for (const m of models.filter(m => m.key.startsWith('stories'))) {
  check(`${m.key}: SentencePiece round-trips any UTF-8`, () => {
    const e = new Engine(simd, m, { slots: 8 }), text = 'café 日本語 😀'
    // SentencePiece marks the start of the text as a space.
    assert.equal(decode(e, encode(e, text, 0)), ' ' + text)
    assert.equal(decode(e, encode(e, text, 1)), ' ' + text, 'BOS prints nothing')
    e.free()
  })
}

if (!FAST) check('SmolLM2 tokenizer matches Hugging Face on every fixture text, and refuses non-ASCII', () => {
  const [texts, ids] = json('golden/tokenizer.json')
  assert.equal(texts.length, 613)
  const e = new Engine(simd, MODELS[2], { slots: 8 })
  const wrong = texts.filter((t, i) => String(encode(e, t, 2)) !== String(ids[i]))
  assert.deepEqual(wrong.slice(0, 5).map(t => JSON.stringify(t)), [], `${wrong.length} texts differ`)
  assert.equal(encode(e, 'café', 0), E_ARG)
  e.free()
})

// ---------- the machine-code gate's own exit codes ----------

if (!FAST) check('script/gate: exit 1 on a fused object, 0 on its unfused twin, 2 on a missing file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-test-'))
  const gitBash = 'C:/Program Files/Git/bin/bash.exe'
  const bash = process.platform === 'win32' && fs.existsSync(gitBash) ? gitBash : 'bash'
  const gate = f => spawnSync(bash, ['script/gate', f], { encoding: 'utf8' })
  try {
    // Big enough to pass the gate's size floor, so that only the one multiply-add can fail it.
    const object = (name, last, flags) => {
      const c = path.join(dir, name + '.c'), o = path.join(dir, name + '.o')
      const body = Array.from({ length: 400 }, (_, i) => `float f${i}(float a, float b, float c) { sink(a + ${i}.0f); return a * b + c; }`)
      fs.writeFileSync(c, ['void sink(float);', ...body, `float last(float a, float b, float c) { return ${last}; }`].join('\n') + '\n')
      execFileSync('clang', ['--target=x86_64-unknown-linux-gnu', '-O2', '-ffp-contract=off', ...flags, '-c', c, '-o', o])
      return o
    }
    const fused = gate(object('fused', '__builtin_fmaf(a, b, c)', ['-mfma'])), clean = gate(object('clean', 'a * b + c', []))
    assert.equal(fused.status, 1, fused.stdout + fused.stderr)
    assert.match(fused.stdout, /FAIL  fused\.o .* fused 1 of \d{4,}  libm \[\]/)
    assert.equal(clean.status, 0, clean.stdout + clean.stderr)
    const missing = gate(path.join(dir, 'nothing-here'))
    assert.equal(missing.status, 2, missing.stdout + missing.stderr)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

check('web/parity.html carries the golden values unchanged', () => {
  const block = fs.readFileSync('web/parity.html', 'utf8').match(/<script type="application\/json" id="golden">([\s\S]*?)<\/script>/)
  assert.deepEqual(JSON.parse(block[1]), Object.fromEntries(['stories260K', 'stories15M-q4_0'].map(k => [k, GOLD[k]])))
})

// ---------- rebuilt bytes against the committed ones ----------

for (const [b, f] of Object.entries(BUILDS)) {
  const committed = execFileSync('git', ['show', 'HEAD:web/wasm/' + f], { maxBuffer: 1 << 26 })
  const same = committed.equals(wasmBytes[b])
  console.log(`note  ${f} on ${process.platform}-${process.arch}: ${same ? 'bytes equal the committed file' : 'BYTES DIFFER from the committed file (a note, not a failure)'}`)
  // The rebuilt file has passed or failed above; the committed one is what visitors run.
  if (!same && !FAST) for (const m of MODELS.filter(m => buildsFor(m).includes(b))) wasmGoldens('committed ' + b, committed, m)
}

console.log(failed ? `${failed} check(s) FAILED` : 'engine checks passed')
process.exit(failed ? 1 : 0)
