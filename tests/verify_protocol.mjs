// Proves PLAN.md section 7.2: the codec, the judge, the worker core and, in full mode, the worker in real Chromium.
// --fast: the 260K part, no browser. Full: also 15M, 135M and Playwright (needs `node script/fetch_models.mjs`).
import fs from 'node:fs'
import http from 'node:http'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createEngine, makeStory, checkSteps, EngineError } from '../web/js/worker-engine.js'
import { decodeFragment, encodeFork, encodeTrace, ReceiptError, crc32, toBase64url, fromBase64url, compactLinks } from '../web/js/receipt.js'
import { drawTamper, mulberry32 } from '../web/js/tamper.js'
import { recordDemo } from '../script/record_demo.mjs'
import { MODELS } from '../script/models.mjs'

const FAST = process.argv.includes('--fast')
const json = p => JSON.parse(fs.readFileSync(p, 'utf8'))
const M = json('web/wasm/manifest.json'), GOLD = json('golden/links.json'), ENG = json('golden/engine.json')
const MODEL = Object.fromEntries(M.models.map(m => [m.key, m]))
const K260 = 'stories260K', K15 = 'stories15M-q4_0', K135 = 'smollm2-135m-q4_0'
const PATH = Object.fromEntries(MODELS.map(m => [m.key, m.path]))
const wasm = simd => fs.readFileSync('web/wasm/' + M.builds.find(b => b.simd === simd).file)
const started = Date.now(), log = (...a) => console.log(`[protocol ${((Date.now() - started) / 1000).toFixed(1)}s]`, ...a)

const open = (key, simd = true) => createEngine({ wasm: wasm(simd), gguf: fs.readFileSync(PATH[key]), slots: Math.min(MODEL[key].ctx, 384) })
const engines = new Map()
const engine = (key, simd = true) => { const k = key + simd; if (!engines.has(k)) engines.set(k, open(key, simd)); return engines.get(k) }

const drain = gen => { let s; while (!(s = gen.next()).done); return s.value }
const check = (e, fragment, ctx = {}) => drain(checkSteps(fragment, { engine: e, manifest: M, ...ctx }))
const receiptOf = (e, key, recipe, run, tamper = null) => makeStory(e, MODEL[key], recipe, run, tamper).receipt
const throwsCode = (fn, code) => assert.throws(fn, x => x instanceof EngineError && x.code === code, code)

/** Re-signs a fragment after `edit` changed its bytes, so only the judge can object. */
function forge(fragment, edit) {
  const b = fromBase64url(fragment.slice(3)), body = b.slice(0, b.length - 4)
  edit(body)
  const c = crc32(body)
  return fragment.slice(0, 3) + toBase64url([...body, c & 255, c >>> 8 & 255, c >>> 16 & 255, c >>> 24])
}
/** The three link kinds: fork, trace per layer, trace per step. Per layer is left out when it cannot fit. */
function links(receipt) {
  const out = { f: encodeFork(receipt) }, long = encodeTrace(receipt)
  if (long.detail === 1) { out.r1 = long.fragment; out.r0 = encodeTrace(receipt, long.fragment.length - 1).fragment }
  else out.r0 = long.fragment
  return out
}
const recipeFor = (e, key, { text = 'Once upon a time', ...over } = {}) => ({ prompt_ids: e.encode(text, { bos: MODEL[key].bos }), n_gen: MODEL[key].story_tokens, seed: 20261226, temp_centi: 80, forks: [], ...over })

// ---------- core ----------
{
  for (const simd of [true, false]) {
    const e = engine(K260, simd), bytes = wasm(simd)
    assert.equal(e.info.engine_id, createHash('sha256').update(bytes).digest('hex').slice(0, 8), 'engine_id is the SHA-256 of the file')
    assert.ok(M.known_engines['1'].includes(e.info.engine_id))
    assert.equal(e.info.gguf_sha256, MODEL[K260].sha256); assert.equal(e.info.tokenizer_sha256, MODEL[K260].tokenizer_sha256)
    assert.equal(e.info.abi, 1); assert.equal(e.info.layers, 5); assert.equal(e.info.vocab, 512); assert.equal(e.info.ctx, 2048)
    assert.equal(e.selftest(MODEL[K260]), true)
    assert.equal(e.selftest({ selftest: { ...MODEL[K260].selftest, final: '0'.repeat(64) } }), false)
    for (const c of ENG[K260].cases) {
      const r = { prompt_ids: c.prompt_ids, forks: [] } // the greedy vectors were made with seed 0
      assert.equal(e.run({ ...r, seed: 0, n_gen: ENG[K260].n_greedy, temp_centi: 0 }).final, c.greedy_final, 'golden greedy')
      assert.equal(e.run({ ...r, seed: c.seed, n_gen: ENG[K260].n_sampled, temp_centi: ENG[K260].temp_centi }).final, c.sampled_final, 'golden sampled')
    }
  }
  const e = engine(K260)
  assert.deepEqual(e.encode('Once upon a time'), [1, 403, 407, 261, 378])
  throwsCode(() => e.encode('a'.repeat(5000)), 'too_long')
  throwsCode(() => e.run(recipeFor(e, K260, { n_gen: 300 })), 'too_long')
  throwsCode(() => createEngine({ wasm: wasm(true), gguf: new Uint8Array(64) }), 'open_failed')
  throwsCode(() => createEngine({ wasm: new Uint8Array(8), gguf: new Uint8Array(64) }), 'wasm_failed')

  // golden/links.json: decodes, replays, and re-encodes to the same characters.
  for (const [kind, frag] of Object.entries(GOLD)) {
    const l = decodeFragment(frag)
    assert.equal(check(e, frag).verdict.code, 'verified', `golden ${kind}`)
    const recipe = { prompt_ids: l.prompt_ids, n_gen: l.n_gen, seed: l.seed, temp_centi: l.temp_centi, forks: l.forks }
    const r = receiptOf(e, K260, recipe, e.run(recipe))
    assert.equal(kind === 'fork' ? encodeFork(r) : encodeTrace(r).fragment, frag, `golden ${kind} re-encodes`)
  }
  log('core: golden hashes, golden links, self-test, error codes ok')
}

// ---------- recorded demo (PLAN.md 5.6) ----------
{
  const demo = recordDemo()
  assert.deepEqual(json('web/data/recorded-demo.json'), demo, 'web/data/recorded-demo.json is stale: node script/record_demo.mjs')
  assert.deepEqual(demo.tamper_spec, { tensor: 38, layer: 3, at: 937961, flip: 64, step: 25 })
  assert.equal(demo.words.find(w => w.start <= 25 && 25 < w.end).text, ' park')
  assert.equal(demo.honest.final, 'e34adfe761d807a869f5a07501215d32aa18db092fdff5015acf41187f7fc31d')
  assert.notEqual(demo.liar.final, demo.honest.final)
  assert.deepEqual(demo.liar.gen_ids, demo.honest.gen_ids)
  assert.equal(demo.prompt_words, 5); assert.equal(demo.layers, 5)
  const v = demo.verdict
  assert.deepEqual([v.code, v.reason, v.step, v.layer, v.comparisons, v.probes.length], ['tamper_detected', 'numbers', 25, 3, 10, 10])
  log(`demo: word " park", step ${v.step}, layer ${v.layer} ("layer ${v.layer + 1} of ${demo.layers}"), ${v.comparisons} comparisons`)
}

// ---------- 0 false accusations ----------
{
  let honest = 0
  const matrix = (key, builds) => {
    const tok = w => engine(key).encode(w, { bos: false })[0]
    const variants = { plain: {}, fork1: { forks: [[5, tok('dog')]] }, fork3: { forks: [[3, tok('cat')], [11, tok('red')], [23, tok('sun')]] }, greedy: { temp_centi: 0 } }
    for (const made of builds) for (const [name, over] of Object.entries(variants)) {
      const maker = engine(key, made), recipe = recipeFor(maker, key, over), run = maker.run(recipe)
      for (const [kind, frag] of Object.entries(links(receiptOf(maker, key, recipe, run)))) for (const by of builds) {
        const out = check(engine(key, by), frag)
        assert.equal(out.verdict.code, 'verified', `false accusation: ${key} ${name} ${kind} made simd=${made} checked simd=${by}: ${out.verdict.code}/${out.verdict.reason}`)
        assert.deepEqual(out.honest.receipt.gen_ids, run.gen_ids)
        if (kind === 'f') assert.equal(out.claimed, null); else assert.deepEqual(out.claimed.words, out.honest.words)
        honest++
      }
    }
    log(`honest ${key}: ${honest} checks so far`)
  }
  matrix(K260, [true, false])
  if (!FAST) { matrix(K15, [true, false]); matrix(K135, [true]) }
  log(`0 false accusations in ${honest} honest checks`)
}

// ---------- every effective flip is caught, inert flips verify ----------
for (const key of FAST ? [K260] : [K260, K15]) {
  const e = engine(key), recipe = recipeFor(e, key), honest = e.run(recipe), rand = mulberry32(2026)
  const tensor = i => {
    const { exports: x, handle, scratch } = e.raw
    assert.equal(x.bl_tensor(handle, i, scratch, 4), 0)
    const [type, rows, cols, offset] = new Uint32Array(x.memory.buffer, scratch, 4)
    return { type, rows, cols, offset }
  }
  const want = 100
  let caught = 0, layerOk = 0, exact = 0, unchanged = 0, inert = 0, draws = 0
  while (caught < want) {
    assert.ok(++draws < want * 3, 'too many inert draws')
    const spec = drawTamper(rand, { layers: e.info.layers, promptLen: recipe.prompt_ids.length, nGen: recipe.n_gen, tensor })
    const lie = e.run(recipe, { tamper: spec })
    assert.equal(e.poked, false)
    const { fragment, detail } = encodeTrace(receiptOf(e, key, recipe, lie, spec))
    assert.equal(detail, 1)
    const v = check(e, fragment).verdict
    if (lie.final === honest.final) { inert++; assert.equal(v.code, 'verified', 'an inert flip is honest'); continue }
    assert.equal(v.code, 'tamper_detected', `missed flip ${JSON.stringify(spec)}: ${v.code}/${v.reason}`)
    caught++
    if (v.layer === spec.layer) layerOk++
    if (v.step === spec.step) exact++
    if (String(lie.gen_ids) === String(honest.gen_ids)) unchanged++
  }
  assert.equal(layerOk, caught, 'layer named correctly')
  assert.ok(inert > 0, 'the inert case must have run')
  log(`${key}: ${caught}/${caught} effective flips caught, layer correct ${layerOk}/${caught}, exact step ${exact}, text unchanged ${unchanged}, inert ${inert} of ${draws} draws (all verified honest)`)
}
assert.equal(engine(K260).run(recipeFor(engine(K260), K260)).final, engine(K260, false).run(recipeFor(engine(K260, false), K260)).final, 'weights restored after every flip')

// ---------- a fork you declare is a story, a fork you hide is a lie ----------
{
  const e = engine(K260), at = 10, tok = e.encode('dog', { bos: false })[0]
  const recipe = recipeFor(e, K260, { forks: [[at, tok]] }), run = e.run(recipe), r = receiptOf(e, K260, recipe, run)
  assert.notEqual(run.picks[at], tok, 'the fork must differ from the free choice')
  const hidden = check(e, encodeTrace({ ...r, forks: [] }).fragment)
  assert.deepEqual([hidden.verdict.code, hidden.verdict.reason, hidden.verdict.step], ['tamper_detected', 'forced_word', recipe.prompt_ids.length + at])
  assert.deepEqual(hidden.claimed.receipt.gen_ids, run.gen_ids)
  assert.deepEqual(hidden.honest.receipt.gen_ids, e.run({ ...recipe, forks: [] }).gen_ids, 'the honest story is the free run')
  assert.equal(check(e, encodeTrace(r).fragment).verdict.code, 'verified')
  log('undeclared fork: forced_word at the exact step; declared: verified')
}

// ---------- the lie used below, and the table of verdicts ----------
const e = engine(K260)
const demoRecipe = recipeFor(e, K260, { n_gen: 72 })
const made = e.makeLie(demoRecipe, { rngSeed: 11 })
assert.equal(made.draws, 1)
const liar = receiptOf(e, K260, demoRecipe, made.lie, made.tamper_spec)
const honestReceipt = receiptOf(e, K260, demoRecipe, made.honest)
{
  const lieLink = encodeTrace(liar).fragment, seen = []
  const row = (n, out, code, reason) => {
    assert.deepEqual([out.verdict.code, out.verdict.reason], [code, reason], `row ${n}`)
    if (n !== 12 && n !== 14 && n !== 15) assert.ok(!['tamper_detected', 'verified'].includes(out.verdict.code), `row ${n}`)
    seen.push(n)
  }
  const withModel = over => ({ manifest: { ...M, models: M.models.map(m => m.model_id === 1 ? { ...m, ...over } : m) } })
  row(1, check(e, lieLink.slice(0, -3)), 'malformed_receipt', 'malformed_receipt')
  row(2, check(e, forge(lieLink, b => { b[0] = 2 })), 'incompatible_engine_version', 'receipt_version')
  row(3, check(e, forge(lieLink, b => { b[2] = 2 })), 'incompatible_engine_version', 'abi')
  row(4, check(e, forge(lieLink, b => { b[3] = 1 })), 'incompatible_engine_version', 'scoring_mode')
  row(5, check(e, forge(lieLink, b => { b[4] = 99 })), 'unsupported_model', 'unknown_id')
  row(6, check(e, lieLink, withModel({ sha256: '0'.repeat(64) })), 'unsupported_model', 'file_hash')
  row(6, check(null, lieLink, { badModel: 1 }), 'unsupported_model', 'file_hash')
  row(7, check(e, lieLink, withModel({ vocab: 100 })), 'malformed_receipt', 'does_not_fit_model')
  row(8, check(e, lieLink, { selftestOk: false }), 'incompatible_engine_version', 'selftest')
  row(9, check(null, lieLink, { broken: true, loadedId: 1 }), 'inconclusive', 'poked')
  { // row 10: the engine disappears in the middle of the replay
    const dead = open(K260), gen = checkSteps(lieLink, { engine: dead, manifest: M })
    gen.next(); dead.raw.exports.bl_free(dead.raw.handle)
    row(10, { verdict: drain(gen).verdict }, 'inconclusive', 'engine_error')
  }
  row(11, check(e, forge(lieLink, b => { b[b.length - 16 - compactLinks(liar.links, liar.layers, 1).length] ^= 1 })), 'malformed_receipt', 'trace_contradiction')
  row(12, check(e, encodeTrace(honestReceipt).fragment), 'verified', 'every_step')
  row(12, check(e, encodeFork(honestReceipt)), 'verified', 'final_hash')
  row(12, check(e, forge(encodeTrace(honestReceipt).fragment, b => b.set([1, 2, 3, 4], 5))), 'verified', 'every_step') // a match beats an unknown engine
  row(13, check(e, forge(lieLink, b => b.set([1, 2, 3, 4], 5))), 'incompatible_engine_version', 'unknown_engine')
  const hidden = e.run({ ...demoRecipe, forks: [[4, e.encode('dog', { bos: false })[0]]] })
  row(14, check(e, encodeTrace(receiptOf(e, K260, demoRecipe, hidden)).fragment), 'tamper_detected', 'forced_word')
  row(15, check(e, lieLink), 'tamper_detected', 'numbers')
  row(15, check(e, encodeFork(liar)), 'tamper_detected', 'numbers')
  assert.deepEqual([...new Set(seen)], Array.from({ length: 15 }, (_, i) => i + 1))
  assert.throws(() => check(null, lieLink), x => x.code === 'not_loaded')
  assert.throws(() => check(e, lieLink, { loadedId: 2 }), x => x.code === 'not_loaded')
  assert.equal(check(e, '#nothing').verdict.code, 'malformed_receipt')

  // An honest link checked right after a lie, on the same engine.
  e.run(demoRecipe, { tamper: made.tamper_spec })
  assert.equal(check(e, encodeTrace(honestReceipt).fragment).verdict.code, 'verified')
  log('verdict table: all 15 rows ok; honest link verified right after a lie')
}

// ---------- damaged links and tamper_spec ----------
{
  const rand = mulberry32(7), good = [encodeTrace(liar).fragment, encodeFork(liar), GOLD.fork, GOLD.trace]
  const rejected = frag => { try { return decodeFragment(frag) === null } catch (x) { if (x instanceof ReceiptError) return true; throw x } }
  let cuts = 0, edits = 0
  for (const f of good) for (let n = 3; n < f.length; n++, cuts++) assert.throws(() => decodeFragment(f.slice(0, n)), ReceiptError, `cut at ${n}`)
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  while (edits < 4000) {
    const f = good[rand() % good.length], at = 3 + rand() % (f.length - 3), kind = rand() % 3, c = A[rand() % 64]
    const g = f.slice(0, at) + (kind === 2 ? '' : c) + f.slice(at + (kind === 1 ? 0 : 1))
    if (g === f) continue
    assert.ok(rejected(g), `accepted a damaged link: ${g}`); edits++
  }
  const { tamper_spec, ...bare } = liar
  assert.ok(tamper_spec)
  for (const r of [{ ...bare, tamper_spec: null }, bare]) { assert.equal(encodeFork(r), encodeFork(liar)); assert.equal(encodeTrace(r).fragment, encodeTrace(liar).fragment) }
  log(`damaged links: ${cuts} cuts and ${edits} one-character edits, 0 accepted; tamper_spec never changes a link`)
}

// ---------- fork choices ----------
{
  const recipe = recipeFor(e, K260), run = e.run(recipe), P = recipe.prompt_ids.length
  const words = makeStory(e, MODEL[K260], recipe, run).words.filter(w => w.start >= P)
  const word = words.slice(2).find(w => e.forkChoices(recipe, w.start - P).length > 1), at = word.start - P
  const choices = e.forkChoices(recipe, at)
  assert.equal(new Set(choices.map(c => c.word)).size, choices.length, 'distinct words')
  for (const c of choices) {
    assert.ok(/^\s/.test(c.word) && c.word !== word.text && c.p >= 0 && c.p <= 1, JSON.stringify(c))
    // The word shown is the word the fork really writes.
    const forked = e.run({ ...recipe, forks: [[at, c.token]] })
    const w = makeStory(e, MODEL[K260], recipe, forked).words.find(x => x.start === word.start)
    assert.ok(w.text.startsWith(c.word) && (w.text === c.word || w.end - w.start > 6), `${w.text} != ${c.word}`)
  }
  const mid = Array.from({ length: recipe.n_gen }, (_, i) => i).find(i => !/^\s/.test(new TextDecoder().decode(e.pieces([run.gen_ids[i]])[0])))
  if (mid !== undefined) assert.deepEqual(e.forkChoices(recipe, mid), [], 'never fork in the middle of a word')
  log(`forkChoices at answer position ${at} (${JSON.stringify(word.text)}): ${choices.map(c => c.word.trim()).join(', ')}`)
}

// ---------- undo: after a cancel, after no effect, and when it fails ----------
{
  const honest = e.run(demoRecipe).final
  const gen = e.lieSteps(demoRecipe, { rngSeed: 11 })
  for (let i = 0; i < 77 + 40; i++) gen.next() // past the honest run, into the flipped one, after the flip
  gen.return()
  assert.equal(e.poked, false); assert.equal(e.run(demoRecipe).final, honest, 'cancel undoes the flip')
  throwsCode(() => e.makeLie(demoRecipe, { rngSeed: 11, maxDraws: 0 }), 'no_effect')

  const Real = WebAssembly.Instance
  WebAssembly.Instance = function (m, i) {
    const real = new Real(m, i).exports; let pokes = 0
    return { exports: { ...real, bl_poke: (...a) => ++pokes % 2 === 0 ? -6 : real.bl_poke(...a) } }
  }
  const broken = open(K260)
  WebAssembly.Instance = Real
  throwsCode(() => broken.makeLie(demoRecipe, { rngSeed: 11 }), 'engine_error')
  assert.equal(broken.poked, true)
  throwsCode(() => broken.run(demoRecipe), 'engine_error')
  throwsCode(() => broken.forkChoices(demoRecipe, 5), 'engine_error')
  assert.equal(broken.selftest(MODEL[K260]), false)
  const v = check(broken, encodeTrace(liar).fragment).verdict
  assert.deepEqual([v.code, v.reason], ['inconclusive', 'poked'])
  log('undo: restored after cancel; a failed undo blocks every run and never accuses')
}

// ---------- link lengths ----------
{
  const lengths = []
  for (const key of FAST ? [K260] : [K260, K15, K135]) {
    const eng = engine(key), recipe = recipeFor(eng, key)
    // PLAN.md does not say which chat prompt the 151 bound is for. Asserted here for the chat-wrapped dragon prompt, which
    // research/blood-llm-consolidated-v2.md uses for its 135M links. Longer chat prompts pass 151: all are printed below.
    if (key === K135) recipe.prompt_ids = eng.encode('<|im_start|>system\nYou are a helpful AI assistant named SmolLM, trained by Hugging Face<|im_end|>\n<|im_start|>user\nWrite a short story about a dragon.<|im_end|>\n<|im_start|>assistant\n', { bos: false, control: true })
    const r = receiptOf(eng, key, recipe, eng.run(recipe))
    const long = encodeTrace(r).fragment.length, short = encodeFork({ ...r, seed: 0xffffffff }).length // the longest a seed can be
    assert.ok(long <= 2000, `${key} default story link is ${long}`)
    if (key === K135) assert.ok(short <= 151, `135M #f= is ${short}`)
    lengths.push(`${key} #r=${long} #f=${short}`)
  }
  log('link lengths:', lengths.join(' · '))
  if (!FAST) {
    const r = receiptOf(engine(K135), K135, recipeFor(engine(K135), K135), engine(K135).run(recipeFor(engine(K135), K135)))
    const sizes = ENG[K135].cases.map(c => `${c.prompt_ids.length} ids: ${encodeFork({ ...r, prompt_ids: c.prompt_ids, seed: 0xffffffff }).length}`)
    log('135M #f= for the golden chat prompts (not bound by a test):', sizes.join(' · '))
  }
}

// ---------- the worker and EngineClient in real Chromium, served under /blood-llm/ like Pages ----------
if (!FAST) await browserChecks()
log('ALL OK')

async function browserChecks() {
  const { chromium } = await import('playwright')
  const { serve } = await import('./serve.mjs')
  const server = await serve(), browser = await chromium.launch(), errors = []
  const plain = (key, over = {}) => engine(key).run(recipeFor(engine(key), key, { seed: 1, ...over })).final // what story() should give
  const TEXT = 'Once upon a time', SITE = `**/blood-llm/${MODEL[K260].url}`
  // Hugging Face is never reached: a second server, on another origin, hands out the pinned files from models/.
  // (route.fulfill cannot carry 92 MB.)
  const hub = http.createServer((req, res) => {
    const file = PATH[req.url.slice(1)]
    res.writeHead(200, { 'access-control-allow-origin': '*', 'content-length': fs.statSync(file).size }); fs.createReadStream(file).pipe(res)
  })
  await new Promise(ok => hub.listen(0, '127.0.0.1', ok))
  const manifest = JSON.stringify({ ...M, models: M.models.map(m => m.key === K260 ? m : { ...m, url: `http://127.0.0.1:${hub.address().port}/${m.key}` }) })

  /** A fresh profile with a client on a blank page. hook is code put in front of the worker module, to inject faults. */
  async function open_(hook = '') {
    const context = await browser.newContext()
    await context.route('**/blood-llm/wasm/manifest.json', r => r.fulfill({ contentType: 'application/json', body: manifest }))
    await context.route('**/blood-llm/__test.html', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>t</title>' }))
    if (hook) await context.route('**/js/worker-engine.js', r => r.fulfill({ contentType: 'text/javascript', body: hook + fs.readFileSync('web/js/worker-engine.js', 'utf8') }))
    const page = await context.newPage()
    page.on('pageerror', x => errors.push(String(x)))
    await page.goto(server.url + '__test.html')
    await page.evaluate(async () => {
      const { EngineClient } = await import('./js/worker-engine.js')
      window.client = new EngineClient()
      window.progress = []
      client.on('progress', p => progress.push(p))
      window.code = promise => promise.then(() => 'resolved', x => x.code)
    })
    return page
  }
  const load = (page, key) => page.evaluate(async k => { progress.length = 0; const info = await client.load(k); return { info, from: [...new Set(progress.map(p => p.from))], last: progress.at(-1) } }, key)
  const story = (page, args) => page.evaluate(async a => { const s = await client.story(a); window.last = s; return { final: s.receipt.final, ids: s.receipt.prompt_ids, gen: s.receipt.gen_ids, words: s.words, prompt_words: s.prompt_words } }, args)

  try {
    // ----- load, story, link, check, lie, fork -----
    let page = await open_()
    let got = await load(page, K260)
    assert.deepEqual(got.info, { key: K260, model_id: 1, label: MODEL[K260].label, layers: 5, ctx: 2048, engine_id: engine(K260).info.engine_id, simd: true, selftest_ok: true })
    assert.deepEqual([got.from, got.last.loaded, got.last.total], [['site'], MODEL[K260].bytes, MODEL[K260].bytes])
    assert.equal(await page.evaluate(k => client.isCached(k), K260), true)
    assert.equal(await page.evaluate(k => client.isCached(k), K15), false)
    assert.equal(await page.evaluate(async () => (await client.manifest()).models[0].url), 'models/stories260K.gguf')
    const s = await story(page, { text: TEXT })
    assert.equal(s.final, plain(K260), 'the worker and Node write the same story')
    assert.equal(s.prompt_words, 5)

    const full = await page.evaluate(async () => {
      const honest = last, long = await client.link(honest), short = await client.link(honest, { short: true })
      const lie = await client.lie(honest), forged = await client.link(lie.story)
      const lied = await client.check(forged.fragment), after = await client.check(long.fragment), fork = await client.check(short.fragment)
      const word = honest.words.filter(w => w.start >= honest.receipt.prompt_ids.length)[2]
      const position = word.start - honest.receipt.prompt_ids.length, choices = await client.forkChoices(honest, position)
      const forked = await client.story({ text: 'Once upon a time', forks: [[position + 9, choices[0].token], [position, choices[0].token]] })
      return {
        long, short, sameWords: JSON.stringify(lie.story.words) === JSON.stringify(honest.words), spec: lie.story.receipt.tamper_spec, draws: lie.draws,
        lied: [lied.verdict.code, lied.verdict.reason, lied.verdict.layer, !!lied.claimed, !!lied.honest, lied.link.kind], after: after.verdict.code, fork: [fork.verdict.code, fork.claimed],
        choices: choices.length, forks: forked.receipt.forks, position, token: choices[0].token,
      }
    })
    assert.equal(full.long.detail, 1); assert.ok(full.short.fragment.startsWith('#f=') && full.short.detail === null)
    assert.ok(full.sameWords && full.draws >= 1)
    assert.deepEqual(full.lied, ['tamper_detected', 'numbers', full.spec.layer, true, true, 'trace'])
    assert.equal(full.after, 'verified', 'honest link right after a lie, same worker')
    assert.deepEqual(full.fork, ['verified', null])
    assert.ok(full.choices > 0)
    assert.deepEqual(full.forks, [[full.position, full.token]], 'forking at a position drops the forks at or after it')

    // ----- busy, not_loaded, too_long, unknown model -----
    assert.equal(await page.evaluate(async () => { const first = client.story({ text: 'Once', n_gen: 200 }); const second = await code(client.story({ text: 'Once' })); await first; return second }), 'busy')
    const other = encodeFork({ ...(await honestReceiptFor(K15)), model_id: 2 })
    assert.equal(await page.evaluate(f => code(client.check(f)), other), 'not_loaded', 'check never loads a model')
    assert.equal(await page.evaluate(() => code(client.story({ text: 'word '.repeat(200) }))), 'too_long')
    assert.equal(await page.evaluate(() => code(client.load('gpt-9'))), 'model_fetch')
    assert.equal(await page.evaluate(async () => (await client.check('#r=AAAA')).verdict.code), 'malformed_receipt')

    // ----- second load comes from IndexedDB with the network blocked -----
    await page.context().route('**/*', r => r.abort()) // the whole network, not only the model
    got = await load(page, K260)
    assert.deepEqual([got.from, got.info.selftest_ok], [['cache'], true])
    assert.equal((await story(page, { text: TEXT })).final, plain(K260))
    await page.context().unroute('**/*')

    // ----- a damaged cache entry is deleted and fetched again -----
    for (const damage of ['garbage', 'one byte']) {
      await page.evaluate(async ({ sha, damage }) => {
        const db = await new Promise(ok => { indexedDB.open('onebitliar', 1).onsuccess = e => ok(e.target.result) })
        const done = request => new Promise(ok => { request.onsuccess = () => ok(request.result) })
        const entry = await done(db.transaction('models').objectStore('models').get(sha))
        const bytes = damage === 'garbage' ? new Uint8Array(64) : new Uint8Array(entry.bytes)
        if (damage !== 'garbage') bytes[bytes.length - 1] ^= 1
        await done(db.transaction('models', 'readwrite').objectStore('models').put({ bytes: bytes.buffer, saved: entry.saved }, sha))
        db.close()
      }, { sha: MODEL[K260].sha256, damage })
      got = await load(page, K260)
      assert.deepEqual([got.from, got.info.selftest_ok], [['site'], true], `recovered from a ${damage} cache entry`)
      assert.deepEqual((await load(page, K260)).from, ['cache'], 'and cached the good file')
    }
    await page.context().close()
    log('browser: load from site, from IndexedDB offline, damaged cache recovered; story, link, check, lie, fork ok')

    // ----- IndexedDB blocked: everything still works -----
    page = await open_("self.indexedDB && (self.indexedDB.open = () => { throw new DOMException('blocked', 'SecurityError') })\nWebAssembly.validate = () => false\n")
    got = await load(page, K260)
    assert.deepEqual([got.from, got.info.simd, got.info.engine_id, got.info.selftest_ok], [['site'], false, engine(K260, false).info.engine_id, true], 'no SIMD, no cache: the scalar build still works')
    assert.equal((await story(page, { text: TEXT })).final, plain(K260))
    assert.equal(await page.evaluate(k => client.isCached(k), K260), false)
    assert.deepEqual((await load(page, K260)).from, ['site'])
    await page.context().close()

    // ----- the wrong file is model_hash, never a judgement -----
    const real = fs.readFileSync(PATH[K260]), flipped = Buffer.from(real)
    flipped[flipped.length - 1] ^= 1
    const honestLink = encodeTrace(await honestReceiptFor(K260)).fragment
    for (const [name, body] of [['one byte flipped', flipped], ['not a model', Buffer.alloc(4096, 1)], ['too large', Buffer.concat([real, real])]]) {
      page = await open_()
      await page.context().route(SITE, r => r.fulfill({ body }))
      assert.equal(await page.evaluate(k => code(client.load(k)), K260), 'model_hash', name)
      assert.equal(await page.evaluate(k => client.isCached(k), K260), false, 'a bad file is never cached')
      assert.deepEqual(await page.evaluate(async f => { const v = (await client.check(f)).verdict; return [v.code, v.reason] }, honestLink), ['unsupported_model', 'file_hash'])
      await page.context().close()
    }
    page = await open_()
    const odd = JSON.parse(manifest)
    odd.models[0].selftest.final = '0'.repeat(64)
    await page.context().route('**/blood-llm/wasm/manifest.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(odd) }))
    assert.equal((await load(page, K260)).info.selftest_ok, false)
    await story(page, { text: TEXT })
    assert.equal(await page.evaluate(() => code(client.link(last))), 'engine_error', 'no link from an engine that fails its self-test')
    assert.deepEqual(await page.evaluate(async f => { const v = (await client.check(f)).verdict; return [v.code, v.reason] }, honestLink), ['incompatible_engine_version', 'selftest'])
    await page.context().close()
    log('browser: IndexedDB blocked still works; wrong files give model_hash; scalar fallback; failed self-test refuses')

    // ----- cancel is answered within 200 ms, mid-story and mid-lie, and the flip is undone -----
    page = await open_()
    assert.equal((await load(page, K15)).info.selftest_ok, true)
    const cancelAt = (op, after) => page.evaluate(async ({ op, after }) => {
      let seen = 0, sent = 0
      const off = client.on('token', t => { if (t.job === op && ++seen === after) { sent = performance.now(); client.cancel() } })
      const result = await code(op === 'story' ? client.story({ text: 'Once upon a time', n_gen: 120 }) : client.lie(last))
      const ms = performance.now() - sent
      const then = seen
      await new Promise(ok => setTimeout(ok, 300))
      off()
      return { result, ms, sent: sent > 0, extra: seen - then }
    }, { op, after })
    await story(page, { text: TEXT })
    const want = plain(K15), total = engine(K15).encode(TEXT).length + MODEL[K15].story_tokens
    for (const [op, after] of [['story', 3], ['lie', total + 20]]) {
      const c = await cancelAt(op, after)
      assert.ok(c.sent && c.result === 'cancelled', `${op}: ${c.result}`)
      assert.ok(c.ms < 200, `${op} cancel took ${c.ms} ms`)
      assert.equal(c.extra, 0, `${op} kept running after cancel`)
      assert.equal((await story(page, { text: TEXT })).final, want, `honest story after cancelling ${op}`)
      log(`browser: cancel during ${op} answered in ${c.ms.toFixed(0)} ms`)
    }
    assert.deepEqual(await page.evaluate(async () => {
      const first = code(client.story({ text: 'Once upon a time', n_gen: 120 }))
      client.cancel()
      const second = code(client.story({ text: 'Once upon a time', n_gen: 4 }))
      return [await first, await second]
    }), ['cancelled', 'resolved'], 'a call made right after cancel() is not busy')
    assert.equal(await page.evaluate(k => { const loading = code(client.load(k)); const off = client.on('progress', () => { off(); client.cancel() }); return loading }, K135), 'cancelled')
    assert.equal((await story(page, { text: TEXT })).final, want, 'a cancelled download keeps the model in use')
    await page.context().close()

    // ----- a trap, an engine error and a failed undo -----
    page = await open_(`
      const Real = WebAssembly.Instance
      WebAssembly.Instance = function (module, imports) {
        const real = new Real(module, imports).exports
        let pokes = 0
        return { exports: { ...real,
          bl_eval: (...a) => { if (self.__trap) { self.__trap = false; throw new WebAssembly.RuntimeError('unreachable') } return self.__error ? -5 : real.bl_eval(...a) },
          bl_poke: (...a) => self.__failUndo && ++pokes % 2 === 0 ? -6 : real.bl_poke(...a) } }
      }
    `)
    const set = (flag, value) => page.workers()[0].evaluate(([f, v]) => { self[f] = v }, [flag, value])
    await load(page, K260)
    await story(page, { text: TEXT })

    await set('__error', true)
    assert.deepEqual(await page.evaluate(async f => { const v = (await client.check(f)).verdict; return [v.code, v.reason] }, honestLink), ['inconclusive', 'engine_error'])
    await set('__error', false)

    await set('__trap', true)
    assert.equal(await page.evaluate(() => code(client.story({ text: 'Once upon a time' }))), 'engine_error')
    assert.equal(await page.evaluate(() => code(client.story({ text: 'Once upon a time' }))), 'not_loaded', 'the trapped instance was dropped')
    await load(page, K260)
    assert.equal((await story(page, { text: TEXT })).final, plain(K260), 'clean after a trap')
    await set('__trap', true)
    assert.deepEqual(await page.evaluate(async f => { const v = (await client.check(f)).verdict; return [v.code, v.reason] }, honestLink), ['inconclusive', 'engine_error'], 'a trap during check never accuses')
    await load(page, K260)
    await story(page, { text: TEXT })

    await set('__failUndo', true)
    const refused = await page.evaluate(async f => {
      const out = [await code(client.lie(last)), await code(client.story({ text: 'Once upon a time' })), await code(client.lie(last)), await code(client.forkChoices(last, 3)), await code(client.link(last)), await code(client.link(last, { short: true }))]
      const v = (await client.check(f)).verdict
      return [...out, v.code, v.reason]
    }, honestLink)
    assert.deepEqual(refused, [...Array(6).fill('engine_error'), 'inconclusive', 'poked'])
    await set('__failUndo', false)
    assert.equal((await load(page, K260)).info.selftest_ok, true)
    assert.equal((await story(page, { text: TEXT })).final, plain(K260))
    assert.equal(await page.evaluate(async () => (await client.check((await client.link(last)).fragment)).verdict.code), 'verified', 'the next load works')
    await page.context().close()
    log('browser: trap and engine error recover; a failed undo blocks story, lie, forkChoices and link')

    // ----- the 135M chat model, and dispose -----
    page = await open_()
    got = await load(page, K135)
    assert.deepEqual([got.from, got.info.selftest_ok, got.info.layers], [['network'], true, 30])
    const chat = await story(page, { text: '<|im_start|>user\nName three oceans.<|im_end|>\n<|im_start|>assistant\n', n_gen: 16 })
    assert.equal(chat.ids[0], 1, 'the chat template is read as control tokens')
    assert.equal(await page.evaluate(() => code(client.story({ text: 'caf\u00e9' }))), 'bad_text')
    await story(page, { text: '<|im_start|>user\nName three oceans.<|im_end|>\n<|im_start|>assistant\n', n_gen: 16 })
    const judged = await page.evaluate(async () => { const l = await client.link(last); const out = await client.check(l.fragment); return [l.detail, out.verdict.code, l.fragment.length] })
    assert.deepEqual(judged.slice(0, 2), [0, 'verified'])
    assert.deepEqual((await load(page, K135)).from, ['cache'])
    assert.equal(await page.evaluate(() => { const p = code(client.story({ text: 'Once' })); return new Promise(ok => setTimeout(() => { client.dispose(); ok(p) }, 20)) }), 'cancelled')
    await page.context().close()
    log(`browser: 135M loads, caches, writes ${chat.words.slice(chat.prompt_words).map(w => w.text).join('').trim().slice(0, 40)}… and verifies`)

    assert.deepEqual(errors, [], 'no page errors')
  } finally {
    await browser.close()
    server.close()
    hub.closeAllConnections(); hub.close()
  }
}

async function honestReceiptFor(key) {
  const eng = engine(key), recipe = recipeFor(eng, key, { seed: 1 })
  return receiptOf(eng, key, recipe, eng.run(recipe))
}
