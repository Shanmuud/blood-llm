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
