// Writes web/data/recorded-demo.json (PLAN.md 5.6): one honest run and one lie of the same story, from a real run.
// Usage: node script/record_demo.mjs. Deterministic: rngSeed 11 is pinned, so the file never changes unless the engine does.
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { createEngine, makeStory, checkSteps } from '../web/js/worker-engine.js'
import { encodeTrace, compactLinks, toBase64url } from '../web/js/receipt.js'

export function recordDemo() {
  const manifest = JSON.parse(fs.readFileSync('web/wasm/manifest.json', 'utf8'))
  const model = manifest.models.find(m => m.key === 'stories260K'), build = manifest.builds.find(b => b.simd)
  const engine = createEngine({ wasm: fs.readFileSync('web/wasm/' + build.file), gguf: fs.readFileSync('web/' + model.url), slots: 384 })
  const recipe = { text: 'Once upon a time', prompt_ids: [1, 403, 407, 261, 378], n_gen: 72, seed: 20261226, temp_centi: 80, forks: [] }
  assert.deepEqual(engine.encode(recipe.text), recipe.prompt_ids)

  const made = engine.makeLie(recipe, { rngSeed: 11 })
  const honest = makeStory(engine, model, recipe, made.honest), liar = makeStory(engine, model, recipe, made.lie, made.tamper_spec)
  assert.deepEqual(liar.receipt.gen_ids, honest.receipt.gen_ids)

  // The verdict is what the page would really say about the liar's link.
  const check = checkSteps(encodeTrace(liar.receipt).fragment, { engine, manifest })
  let step = check.next()
  while (!step.done) step = check.next()

  const trace = ({ receipt: r }) => ({ engine_id: r.engine_id, gen_ids: r.gen_ids, final: r.final, links: toBase64url(compactLinks(r.links, r.layers, 1)) })
  return { v: 1, model_id: model.model_id, recipe, words: honest.words, prompt_words: honest.prompt_words, layers: engine.info.layers, honest: trace(honest), liar: trace(liar), tamper_spec: made.tamper_spec, verdict: step.value.verdict }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  fs.mkdirSync('web/data', { recursive: true })
  const demo = recordDemo()
  fs.writeFileSync('web/data/recorded-demo.json', JSON.stringify(demo) + '\n')
  console.log('wrote web/data/recorded-demo.json:', demo.verdict.code, 'step', demo.verdict.step, 'layer', demo.verdict.layer, 'comparisons', demo.verdict.comparisons)
  console.log(demo.words.map(w => w.text).join(''))
}
