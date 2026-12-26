// Engine verification (PLAN.md 7.1). Full mode needs `bash script/test` to have built the native program.
// --fast: the 260K part only, using nothing but files in the repo.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { MODELS } from '../script/models.mjs'
import { hex } from '../web/js/receipt.js'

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
  if (!same && !FAST) for (const m of MODELS.slice(0, 2)) wasmGoldens('committed ' + b, committed, m)
}

console.log(failed ? `${failed} check(s) FAILED` : 'engine checks passed')
process.exit(failed ? 1 : 0)
