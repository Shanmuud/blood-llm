// Regenerates tests/ui-fakes/demo.json: the PLAN.md 5.6 recorded round, made by the committed WASM engine
// and judged by the seeded bisector. Run from the repo root: node tests/ui-fakes/make_demo.mjs
// The page's real file, web/data/recorded-demo.json, is Ticket 2's. This is only the UI test fixture.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { compactLinks, hex, toBase64url } from '../../web/js/receipt.js'
import { drawTamper, mulberry32 } from '../../web/js/tamper.js'
import { judge, groupWords } from '../../web/js/bisector.js'

const M = JSON.parse(fs.readFileSync('web/wasm/manifest.json', 'utf8')), model = M.models[0], build = M.builds[0], NONE = 0xffffffff
const e = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync('web/wasm/' + build.file)), {}).exports
e.__wasm_call_ctors?.()

const gguf = fs.readFileSync('web/' + model.url), scratch = e.blood_alloc(gguf.length, 16) >>> 0
const bytes = () => new Uint8Array(e.memory.buffer)
const words = (at, n) => new Uint32Array(e.memory.buffer, at, n)
bytes().set(gguf, scratch)
const staging = e.bl_new(gguf.length)
assert.equal(e.bl_append(staging, scratch, gguf.length), 0)
assert.equal(e.bl_open(staging, 256, scratch, 1), 0)
const h = new DataView(e.memory.buffer).getBigUint64(scratch, true)
const put = ids => words(scratch, ids.length).set(ids)

const recipe = { text: 'Once upon a time', prompt_ids: [1, 403, 407, 261, 378], n_gen: 72, seed: 20261226, temp_centi: 80, forks: [] }
const steps = recipe.prompt_ids.length + recipe.n_gen, row = (model.layers + 2) * 32
const tensor = i => { assert.equal(e.bl_tensor(h, i, scratch, 4), 0); const [type, rows, cols, offset] = words(scratch, 4); return { type, rows, cols, offset } }
const piece = id => { put([id]); const n = e.bl_decode(h, scratch, 1, scratch + 4096, 64); assert.ok(n >= 0); return bytes().slice(scratch + 4096, scratch + 4096 + n) }

function run(tamper) {
  put(recipe.prompt_ids)
  assert.equal(e.bl_begin(h, 1, recipe.seed, recipe.temp_centi, scratch, recipe.prompt_ids.length), 0)
  const links = new Uint8Array(steps * row), gen_ids = []
  let node = NONE, poked = false
  try {
    for (let i = 0; i < steps; i++) {
      if (tamper && i === tamper.step) { assert.equal(e.bl_poke(h, tamper.at, tamper.flip), 0); poked = true }
      let id = recipe.prompt_ids[i]
      if (id === undefined) { id = e.bl_choose(h, node); assert.ok(id >= 0); gen_ids.push(id) }
      put([id])
      node = e.bl_eval(h, node, scratch, 1, 2)
      assert.ok(node >= 0, 'eval ' + node)
      assert.equal(e.bl_chain(h, node, scratch, row), 0)
      links.set(bytes().subarray(scratch, scratch + row), i * row)
    }
  } finally {
    if (poked) assert.equal(e.bl_poke(h, tamper.at, tamper.flip), 0)
  }
  return { gen_ids, links, final: hex(links.subarray(-32)) }
}

const honest = run(null)
assert.equal(honest.final.slice(0, 8), 'e34adfe7', 'the honest run is the one PLAN.md 5.6 names')
const tamper_spec = drawTamper(mulberry32(11), { layers: model.layers, promptLen: recipe.prompt_ids.length, nGen: recipe.n_gen, tensor })
const liar = run(tamper_spec)
assert.deepEqual(liar.gen_ids, honest.gen_ids, 'same words')
assert.notEqual(liar.final, honest.final, 'different numbers')

const compact = r => compactLinks(r.links, model.layers, 1)
const verdict = judge(
  { kind: 'trace', wasm_abi_version: 1, scoring_mode: 2, prompt_ids: recipe.prompt_ids, gen_ids: liar.gen_ids, forks: [], n_gen: recipe.n_gen, detail: 1, layers: model.layers, links: compact(liar), final16: liar.final.slice(0, 32) },
  { abi: 1, scoringMode: 2, model: { layers: model.layers, ctx: model.ctx, vocab: model.vocab }, modelOk: true, selftestOk: true, poked: false, engineKnown: true },
  { picks: honest.gen_ids, links: compact(honest), final: honest.final },
)
assert.equal(verdict.code, 'tamper_detected')
assert.equal(verdict.layer, 3)
assert.equal(verdict.comparisons, 10)

const side = r => ({ engine_id: build.engine_id, gen_ids: r.gen_ids, final: r.final, links: toBase64url(compact(r)) })
const demo = {
  v: 1, model_id: model.model_id, recipe,
  words: groupWords([...recipe.prompt_ids, ...honest.gen_ids].map(piece)),
  prompt_words: recipe.prompt_ids.length, layers: model.layers,
  honest: side(honest), liar: side(liar), tamper_spec, verdict,
}
assert.equal(demo.words.find(w => w.start <= verdict.step && verdict.step < w.end).text.trim(), 'park')
fs.writeFileSync('tests/ui-fakes/demo.json', JSON.stringify(demo) + '\n')
console.log('tests/ui-fakes/demo.json', demo.words.map(w => w.text).join(''))
