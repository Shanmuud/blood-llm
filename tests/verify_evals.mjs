// The eval drawer and its receipts (PLAN.md 7.4).
//   node tests/verify_evals.mjs [--fast] [--only=part of a scenario name]
// --fast: the committed JSON and the grammar module only. No browser, no model, no network.
// Full: also re-runs 20 fixed rows of each set on the real 135M model, then drives the drawer in a real browser.
import fs from 'node:fs'
import zlib from 'node:zlib'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

const FAST = process.argv.includes('--fast')
const sha = data => createHash('sha256').update(data).digest('hex')
const json = p => JSON.parse(fs.readFileSync(p, 'utf8'))
// The canonical form, written here on purpose: a test must not check the producer with the producer's own code.
const canon = v => Array.isArray(v) ? `[${v.map(canon).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`
  : JSON.stringify(v)
const keys = (object, expected, what) => assert.deepEqual(Object.keys(object).sort(), [...expected].sort(), `keys of ${what}`)
const f64 = hex => { assert.match(hex, /^[0-9a-f]{16}$/); return Buffer.from(hex, 'hex').readDoubleBE(0) }
const ids = (list, what) => assert.ok(Array.isArray(list) && list.every(t => Number.isInteger(t) && t >= 0 && t < 49152), `token ids of ${what}`)

const FILE = 'web/data/eval-receipts.json', WASM = 'web/wasm/blood_grammar.wasm'
const manifest = json('web/wasm/manifest.json'), model = manifest.models.find(m => m.model_id === 3)
const scenarios = {}
let cleanup = async () => {}

scenarios['the grammar module has no imports and exports the grammar API'] = () => {
  const module = new WebAssembly.Module(fs.readFileSync(WASM))
  assert.equal(WebAssembly.Module.imports(module).length, 0, 'WASM imports')
  const names = WebAssembly.Module.exports(module).map(e => e.name)
  for (const name of ['blood_alloc', 'bg_vocab_new_ex', 'bg_vocab_mask_words', 'bg_compile_json_schema_ex', 'bg_matcher_new', 'bg_matcher_fill_bitmask', 'bg_matcher_accept_token', 'bg_matcher_free', 'bg_grammar_free']) {
    assert.ok(names.includes(name), `export ${name}`)
  }
}

scenarios['eval-receipts.json is canonical JSON without floats, under 400 KB gzipped'] = () => {
  const text = fs.readFileSync(FILE, 'utf8'), data = JSON.parse(text)
  assert.ok(text === canon(data), 'not canonical: keys sorted, no spaces, no floats')
  const walk = v => typeof v === 'number' ? assert.ok(Number.isSafeInteger(v), `float ${v}`) : v && typeof v === 'object' && Object.values(v).forEach(walk)
  walk(data)
  const gzip = zlib.gzipSync(text, { level: 9 }).length
  assert.ok(gzip < 400 * 1000, `${gzip} bytes gzipped`)
}

scenarios['the header names the pinned model, engine ABI and both sets'] = () => {
  const data = json(FILE)
  keys(data, ['v', 'abi', 'engine_id', 'model_id', 'gguf_sha256', 'tokenizer_sha256', 'sets'], 'the file')
  assert.equal(data.v, 1)
  assert.equal(data.abi, 1)
  assert.equal(data.model_id, 3)
  assert.equal(data.gguf_sha256, model.sha256)
  assert.equal(data.tokenizer_sha256, model.tokenizer_sha256)
  assert.ok(manifest.known_engines['1'].includes(data.engine_id), 'engine_id')
  assert.deepEqual(data.sets.map(s => s.id), ['blimp', 'args'])
}

/** receipt_sha256 covers the set, the ABI, the model, the grammar module and the row. Not the engine build. */
function checkReceipts(data, set) {
  for (const { receipt_sha256, ...row } of set.rows) {
    const covered = { set: set.id, abi: data.abi, gguf_sha256: data.gguf_sha256, tokenizer_sha256: data.tokenizer_sha256, grammar_wasm_sha256: set.grammar_wasm_sha256 ?? null, row }
    assert.equal(receipt_sha256, sha(canon(covered)), `receipt of ${row.id}`)
  }
  assert.equal(new Set(set.rows.map(r => r.id)).size, set.rows.length, `unique ids in ${set.id}`)
}

scenarios['BLiMP: totals add up, 3 rows for each of 67 paradigms, every row hashes'] = () => {
  const data = json(FILE), set = data.sets[0]
  keys(set, ['id', 'source', 'commit', 'licence', 'pairs', 'right', 'baseline_right', 'by_paradigm', 'rows'], 'the blimp set')
  assert.match(set.commit, /^3e56b06f[0-9a-f]{32}$/)
  assert.equal(set.licence, 'CC-BY-4.0')
  assert.equal(set.pairs, 2010)
  assert.equal(set.by_paradigm.length, 67)
  assert.ok(set.by_paradigm.every(p => p.of === 30 && p.right >= 0 && p.right <= 30), 'paradigm counts')
  assert.equal(set.by_paradigm.reduce((n, p) => n + p.right, 0), set.right)
  assert.ok(Number.isInteger(set.baseline_right) && set.baseline_right > 0 && set.baseline_right < set.pairs)
  assert.equal(set.rows.length, 201)
  for (const p of set.by_paradigm) assert.equal(set.rows.filter(r => r.id.startsWith(`${p.name}:`)).length, 3, `rows of ${p.name}`)
  for (const row of set.rows) {
    keys(row, ['id', 'good', 'bad', 'good_ids', 'bad_ids', 'good_lp', 'bad_lp', 'right', 'receipt_sha256'], row.id)
    for (const list of [row.good_ids, row.bad_ids]) { ids(list, row.id); assert.equal(list[0], 0, `BOS of ${row.id}`) }
    const good = f64(row.good_lp), bad = f64(row.bad_lp)
    assert.ok(Number.isFinite(good) && Number.isFinite(bad) && good < 0 && bad < 0, `scores of ${row.id}`)
    assert.equal(row.right, good > bad, `ties count as wrong: ${row.id}`)
  }
  checkReceipts(data, set)
}

scenarios['arguments: totals add up, 100 rows, schema and receipt hashes hold'] = () => {
  const data = json(FILE), set = data.sets[1]
  keys(set, ['id', 'source', 'revision', 'licence', 'grammar_wasm_sha256', 'items', 'free_right', 'grammar_right', 'grammar_valid', 'copy_rule_right', 'rows'], 'the args set')
  assert.equal(set.revision, '61fc0608cfd831fcfbbaa676ebdfef0ed963eeda')
  assert.equal(set.licence, 'Apache-2.0')
  assert.equal(set.grammar_wasm_sha256, sha(fs.readFileSync(WASM)), 'the rows were made with another grammar module')
  assert.equal(set.items, 100)
  assert.equal(set.rows.length, 100)
  assert.equal(set.rows.filter(r => r.valid).length, set.grammar_valid)
  assert.equal(set.rows.filter(r => r.right).length, set.grammar_right)
  for (const n of [set.free_right, set.copy_rule_right]) assert.ok(Number.isInteger(n) && n >= 0 && n <= 100)
  for (const row of set.rows) {
    keys(row, ['id', 'question', 'schema', 'schema_sha256', 'prompt_ids', 'free_ids', 'grammar_ids', 'valid', 'right', 'receipt_sha256'], row.id)
    assert.equal(row.schema, canon(JSON.parse(row.schema)), `canonical schema of ${row.id}`)
    assert.equal(row.schema_sha256, sha(row.schema), `schema hash of ${row.id}`)
    for (const list of [row.prompt_ids, row.free_ids, row.grammar_ids]) ids(list, row.id)
    assert.ok(row.valid || !row.right, `${row.id} is right but not valid`)
  }
  checkReceipts(data, set)
}

scenarios['item selection matches CPython: random.Random(seed).sample and .shuffle'] = async () => {
  const { pyRandom } = await import('../grammar/pyrandom.mjs')
  // Printed by CPython 3.12 for the same seeds.
  assert.deepEqual(pyRandom('20261226adjunct_island.jsonl').sample(1000, 30).sort((a, b) => a - b).slice(0, 8), [61, 97, 118, 177, 218, 262, 265, 307])
  assert.deepEqual(pyRandom('20261226x').sample(40, 30).sort((a, b) => a - b).slice(0, 10), [0, 2, 4, 5, 8, 9, 10, 13, 14, 15])
  assert.deepEqual(pyRandom(20261226).shuffle([...Array(20).keys()]), [2, 4, 15, 10, 17, 19, 8, 11, 7, 0, 16, 6, 14, 18, 1, 12, 9, 13, 3, 5])
}

scenarios['the argument scorer: schema validity, accepted answers and the no-model copy rule'] = async () => {
  const { isValid, argsRight, firstObject, copyRule } = await import('../grammar/score.mjs')
  const schema = { type: 'object', properties: { city: { type: 'string', maxLength: 48 }, n: { type: 'integer' }, unit: { type: 'string', enum: ['c', 'f'] }, tags: { type: 'array', items: { type: 'number' }, minItems: 1, maxItems: 2 } }, required: ['city', 'n'], additionalProperties: false }
  assert.ok(isValid({ city: 'Rome', n: 2, unit: 'f', tags: [1.5] }, schema))
  for (const bad of [{ city: 'Rome' }, { city: 'Rome', n: 2.5 }, { city: 'Rome', n: true }, { city: 'Rome', n: 2, x: 1 }, { city: 'Rome', n: 2, unit: 'k' }, { city: 'Rome', n: 2, tags: [] }, { city: 'x'.repeat(49), n: 2 }, [1], null]) {
    assert.ok(!isValid(bad, schema), JSON.stringify(bad))
  }
  const truth = { city: ['New York'], n: [2], unit: ['', 'c'] }
  assert.ok(argsRight({ city: 'new-york', n: 2 }, truth), 'spacing and case do not count; an optional argument may be left out')
  assert.ok(!argsRight({ city: 'Boston', n: 2 }, truth))
  assert.ok(!argsRight({ city: 'New York', n: 2, extra: 1 }, truth))
  assert.ok(!argsRight({ city: 'New York', n: true }, { city: ['New York'], n: [1] }), 'true is not 1')
  assert.deepEqual(firstObject('Sure: {"a": "}", "b": {"c": 1}} and {"d": 2}'), { a: '}', b: { c: 1 } })
  assert.equal(firstObject('no object here {'), null)
  const trip = { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' }, people: { type: 'integer' } }, required: ['from', 'to', 'people'], additionalProperties: false }
  assert.deepEqual(copyRule('Book a trip from Paris to Rome for 2 people.', trip), { from: 'Paris', to: 'Rome', people: 2 })
}

scenarios['argument items: flat schemas only, and the prompt names the required arguments'] = async () => {
  const { toSchema, buildPrompt } = await import('../grammar/items.mjs')
  const parameters = { type: 'dict', properties: { q: { type: 'string', description: 'Query.' }, k: { type: 'array', items: { type: 'float' } } }, required: ['q'] }
  assert.deepEqual(toSchema(parameters), { type: 'object', properties: { q: { type: 'string', maxLength: 48 }, k: { type: 'array', items: { type: 'number' }, minItems: 1, maxItems: 6 } }, required: ['q'], additionalProperties: false })
  assert.equal(toSchema({ properties: { o: { type: 'dict' } } }), null, 'a nested object is not flat')
  assert.equal(toSchema({ properties: { a: { type: 'array', items: { type: 'dict' } } } }), null)
  const prompt = buildPrompt({ name: 'find', description: 'Find it.', parameters }, 'cats please')
  assert.ok(prompt.startsWith('<|im_start|>system\n') && prompt.endsWith('<|im_start|>assistant\n'))
  assert.ok(prompt.includes('Required: q\nRequest: cats please<|im_end|>'))
}

scenarios['the published numbers: a regenerated file must not change them silently'] = () => {
  const [blimp, args] = json(FILE).sets
  assert.deepEqual([blimp.right, blimp.baseline_right], [1587, 1105])
  // PLAN.md 7.4 expected 46 right and 100 valid. The schema that is stored and hashed is canonical (keys sorted), and
  // the grammar writes arguments in the schema's order, so ABI 1 on that exact string gives 41 and 97.
  assert.deepEqual([args.free_right, args.grammar_right, args.grammar_valid, args.copy_rule_right], [27, 41, 97, 24])
  assert.equal(args.rows.filter(r => !r.valid && r.grammar_ids.length === 220).length, 3, 'the invalid answers are the ones cut at the limit')
}

// ---- the real model: 20 fixed rows of each set, recomputed -----------------------------------------------------
let loaded
async function real() {
  loaded ??= (async () => {
    const { createEngine } = await import('../web/js/worker-engine.js')
    const core = await import('../web/js/eval-worker.js')
    assert.ok(fs.existsSync('models/smollm2-135m-q4_0.gguf'), 'run `node script/fetch_models.mjs` first')
    const engine = createEngine({ wasm: fs.readFileSync('web/wasm/onebitliar_simd.wasm'), gguf: fs.readFileSync('models/smollm2-135m-q4_0.gguf'), slots: core.SLOTS })
    return { core, engine, data: json(FILE) }
  })()
  return loaded
}

if (!FAST) {
  // Every 10th of the 201 rows: fixed, and spread over the paradigms.
  scenarios['BLiMP: 20 rows recompute bit for bit'] = async () => {
    const { core, engine, data } = await real()
    for (let i = 0; i < 200; i += 10) {
      const row = data.sets[0].rows[i]
      assert.deepEqual(await core.drain(core.rerunBlimp(engine, row)), { good_lp: row.good_lp, bad_lp: row.bad_lp }, row.id)
      assert.deepEqual([engine.encode(row.good, { bos: false }), engine.encode(row.bad, { bos: false })], [row.good_ids.slice(1), row.bad_ids.slice(1)], `tokens of ${row.id}`)
    }
  }

  // The 20 shortest prompts (ties by id): fixed, and the quickest to recompute.
  scenarios['arguments: 20 rows recompute token for token'] = async () => {
    const { core, engine, data } = await real()
    const grammar = core.createGrammar(fs.readFileSync(WASM), engine)
    const rows = [...data.sets[1].rows].sort((a, b) => a.prompt_ids.length - b.prompt_ids.length || (a.id < b.id ? -1 : 1)).slice(0, 20)
    for (const row of rows) {
      assert.deepEqual(await core.drain(core.rerunArgs(engine, grammar, row)), { free_ids: row.free_ids, grammar_ids: row.grammar_ids }, row.id)
    }
  }
}

// ---- the drawer, in a real browser, on the real page ------------------------------------------------------------
const ACCUSING = /\b(liar|lie|caught|tampered|cheated)\b/i
const MODEL_NAME = 'SmolLM2-135M-Instruct-Q4_0.gguf'
const HEAVY = /eval-receipts\.json|eval-worker\.js|blood_grammar\.wasm|SmolLM2|smollm2/

if (!FAST) {
  // The model comes from the copy on disk, so the test needs no network. A route cannot carry 92 MB, so it has its own
  // server; only the manifest is rewritten to point at it. `next` lets a test hold or fail the coming requests.
  let browser, server, models, hits = 0, next = []
  const launch = async () => {
    if (browser) return
    const [{ chromium }, { serve }, http] = await Promise.all([import('playwright'), import('./serve.mjs'), import('node:http')])
    server = await serve()
    models = http.createServer((req, res) => {
      hits++
      const headers = { 'access-control-allow-origin': '*', 'content-type': 'application/octet-stream' }
      const act = next.shift()
      if (act === 'hold') return // never answered: the page has to cancel
      if (act === 'fail') { res.writeHead(503, headers); return res.end() }
      if (act === 'junk') { res.writeHead(200, headers); return res.end(Buffer.alloc(1000, 7)) }
      res.writeHead(200, { ...headers, 'content-length': fs.statSync('models/smollm2-135m-q4_0.gguf').size })
      fs.createReadStream('models/smollm2-135m-q4_0.gguf').pipe(res)
    })
    await new Promise(ok => models.listen(0, '127.0.0.1', ok))
    browser = await chromium.launch()
    cleanup = async () => { await browser.close(); server.close(); models.closeAllConnections(); models.close() }
  }

  /** Opens the real page, runs body, then checks for console errors and CSP violations. */
  async function on({ scheme = 'light', width = 375, routes = [], allow = [] }, body) {
    await launch()
    const context = await browser.newContext({ viewport: { width, height: 667 }, colorScheme: scheme, reducedMotion: 'reduce' })
    const page = await context.newPage(), errors = [], requests = []
    page.on('console', m => { if (m.type() === 'error' && !allow.some(a => `${m.text()} ${m.location().url}`.includes(a))) errors.push(`${m.text()} ${m.location().url}`) })
    page.on('pageerror', e => errors.push(e.stack ?? e.message))
    context.on('request', r => requests.push(r.url()))
    await context.addInitScript(() => {
      globalThis.__csp = []
      document.addEventListener('securitypolicyviolation', e => globalThis.__csp.push(`${e.violatedDirective} ${e.blockedURI}`))
    })
    await context.route('**/wasm/manifest.json', r => {
      const local = { ...manifest, models: manifest.models.map(m => m.model_id === 3 ? { ...m, url: `http://127.0.0.1:${models.address().port}/${MODEL_NAME}` } : m) }
      return r.fulfill({ contentType: 'application/json', body: JSON.stringify(local) })
    })
    for (const [pattern, handler] of routes) await context.route(pattern, handler)
    try {
      await page.goto(server.url)
      await page.locator('#receipts-drawer:not([hidden])').waitFor()
      await body(page, { requests })
      assert.deepEqual(await page.evaluate(() => globalThis.__csp), [], 'CSP violations')
      assert.deepEqual(errors, [], 'console errors')
    } catch (error) {
      if (errors.length) error.message += `\n  console: ${errors.join('\n  console: ')}`
      throw error
    } finally { await context.close() }
  }

  const drawer = page => page.locator('#receipts')
  const takenOver = page => page.locator('#label', { hasText: 'Re-run live in your tab' }).waitFor({ timeout: 60000 })
  const heavy = requests => requests.filter(u => HEAVY.test(u))
  const openDrawer = async page => {
    await page.locator('#receipts-drawer > summary').click()
    await drawer(page).getByText('This is not an official score').waitFor()
  }
  const loadButton = page => drawer(page).getByRole('button', { name: /grammar module/ })
  /** Keeps every text the load status shows, and whether the progress bar was up with it. */
  const watchStatus = page => page.evaluate(() => {
    const bar = document.querySelector('#receipts progress')
    globalThis.__phases = []
    new MutationObserver(() => globalThis.__phases.push([bar.previousElementSibling.textContent, !bar.hidden])).observe(bar.parentElement, { childList: true, characterData: true, subtree: true, attributes: true })
  })
  const assertLoadShown = async (page, { downloaded }) => {
    const phases = await page.evaluate(() => globalThis.__phases)
    const opening = phases.findIndex(([text]) => text.startsWith('Opening the model and checking it'))
    assert.ok(opening >= 0, 'says it is opening the model')
    assert.ok(!phases[opening][1], 'no full progress bar while opening')
    assert.equal(phases.some(([text]) => text.startsWith('Downloading')), downloaded)
    assert.equal(phases.some(([, bar]) => bar), downloaded, 'the progress bar is for a download only')
    assert.equal(await drawer(page).locator('[aria-hidden="true"]', { hasText: '✓' }).first().textContent(), '✓', 'the tick is decoration')
    assert.doesNotMatch(await page.locator('#announce').textContent(), /✓/)
  }
  const loadModel = async page => {
    await loadButton(page).click()
    await drawer(page).getByText('Model and grammar module loaded').waitFor({ timeout: 90000 })
  }
  const rowsOf = async (page, set) => {
    await drawer(page).locator(`details[data-set="${set}"] > summary`).click()
    return drawer(page).locator(`details[data-set="${set}"] article`)
  }
  const rerun = async row => {
    await row.getByRole('button', { name: /^Re-run/ }).click()
    await row.getByText(/Same result|Different result here/).waitFor({ timeout: 90000 })
    return row.innerText()
  }

  /** Contrast, target size and sideways scroll, measured from computed styles. */
  const inspect = () => {
    const rgba = c => { const n = c.match(/[\d.]+/g).map(Number); return n.length === 3 ? [...n, 1] : n }
    const lum = ([r, g, b]) => [r, g, b].map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
    const background = el => {
      for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] === 1) return c }
      return [255, 255, 255, 1]
    }
    const root = document.getElementById('receipts-drawer'), problems = []
    const shown = e => e.getClientRects().length && !e.closest('.sr-only') && !(e.closest('details:not([open])') && !e.closest('summary'))
    for (const el of root.querySelectorAll('*')) {
      const text = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim()
      if (!text || !shown(el)) continue
      const s = getComputedStyle(el), [a, b] = [lum(rgba(s.color)), lum(background(el))].sort((x, y) => y - x), ratio = (a + 0.05) / (b + 0.05)
      if (ratio < 4.5) problems.push(`contrast ${ratio.toFixed(2)} on "${text.slice(0, 40)}"`)
      if (s.opacity !== '1') problems.push(`opacity on "${text.slice(0, 40)}"`)
      if (el.closest('.story') && parseFloat(s.fontSize) < 18) problems.push(`story text under 18px: "${text.slice(0, 40)}"`)
    }
    for (const el of root.querySelectorAll('button, summary')) {
      if (!shown(el)) continue
      const r = el.getBoundingClientRect()
      if (r.width < 47.5 || r.height < 47.5) problems.push(`target ${Math.round(r.width)}x${Math.round(r.height)}: ${el.textContent.slice(0, 30)}`)
    }
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) problems.push(`sideways scroll: ${document.documentElement.scrollWidth}px`)
    if (root.querySelector('[style], style, .lie, .lie-probe, .ok, mark')) problems.push('inline style or a verdict style in the drawer')
    return [...new Set(problems)]
  }

  scenarios['closed drawer: no receipts, no grammar module, no 135M model, no errors'] = () => on({}, async (page, { requests }) => {
    await page.locator('#label', { hasText: 'Re-run live in your tab' }).waitFor({ timeout: 60000 }) // the page's own takeover still works
    await page.waitForTimeout(500)
    assert.deepEqual(heavy(requests), [])
  })

  scenarios['open drawer: the caveats are in plain sight and nothing heavy is fetched'] = () => on({}, async (page, { requests }) => {
    await openDrawer(page)
    const data = json(FILE), [blimp, args] = data.sets, text = await drawer(page).innerText()
    for (const caveat of [`${args.grammar_valid - args.grammar_right} of the ${args.grammar_valid} valid answers are wrong`, 'guaranteed by construction', 'not the result', 'This is not an official score', 'bag-of-words', '75.0% against 90.5%']) {
      assert.ok(text.includes(caveat), `missing: ${caveat}`)
    }
    for (const number of [blimp.right.toLocaleString('en-US'), blimp.pairs.toLocaleString('en-US'), `${args.free_right}`, `${args.grammar_right}`, `${args.copy_rule_right}`, 'CC BY 4.0', 'Apache-2.0']) {
      assert.ok(text.includes(number), `missing: ${number}`)
    }
    assert.doesNotMatch(text, ACCUSING)
    assert.equal(await page.locator('#receipts [role=status], #receipts [aria-live]').count(), 0, 'the page has one live region')
    assert.match(await loadButton(page).innerText(), /92 MB.*1\.4 MB/s, 'the button states the sizes')
    // Each caveat starts one --s3 inside its box (plus the 1px border): no browser list indent, no marker on the edge.
    const caveatIndent = await drawer(page).getByText(/valid answers are wrong/).evaluate(e => e.getBoundingClientRect().left - e.closest('.panel').getBoundingClientRect().left)
    assert.equal(Math.round(caveatIndent), 17)
    const caveatInsets = await drawer(page).locator('.panel', { hasText: 'valid answers are wrong' }).evaluate(box => {
      const outer = box.getBoundingClientRect()
      return [box.firstElementChild.getBoundingClientRect().top - outer.top, outer.bottom - box.lastElementChild.getBoundingClientRect().bottom].map(Math.round)
    })
    assert.deepEqual(caveatInsets, [17, 17])
    assert.equal(await drawer(page).locator('li').count(), 0)
    assert.equal(Math.round(fs.statSync(WASM).size / 1e5) / 10, 1.4, 'the stated grammar size')
    const blimpRows = await rowsOf(page, 'blimp'), argRows = await rowsOf(page, 'args')
    assert.equal(await blimpRows.count(), 201)
    assert.equal(await argRows.count(), 100)
    assert.ok(!(await drawer(page).textContent()).includes('✕'), '✕ is the page\'s mark for a tampered run, not for a wrong answer')
    assert.ok(await blimpRows.first().getByRole('button', { name: /^Re-run/ }).isDisabled(), 'Re-run cannot start a download')
    assert.deepEqual(heavy(requests).map(u => u.split('/').pop()), ['eval-receipts.json'])
  })

  scenarios['after the click: one BLiMP row and one argument row re-run to the same result'] = () => on({}, async (page, { requests }) => {
    await takenOver(page) // it shares the live region
    await openDrawer(page)
    await watchStatus(page)
    await loadModel(page)
    await assertLoadShown(page, { downloaded: true })
    assert.ok(requests.some(u => u.endsWith('blood_grammar.wasm')), 'the grammar module')
    assert.ok(hits > 0, 'the model')
    const blimp = (await rowsOf(page, 'blimp')).first()
    assert.match(await rerun(blimp), /Same result/)
    const rows = json(FILE).sets[1].rows, shortest = rows.reduce((best, r, i) => r.prompt_ids.length < rows[best].prompt_ids.length ? i : best, 0)
    const text = await rerun((await rowsOf(page, 'args')).nth(shortest))
    assert.match(text, /Same result/)
    assert.ok(text.includes('With the grammar module: {'), 'the answer is shown as text')
    assert.match(await page.locator('#announce').textContent(), /Same result/)
    // A second visit needs no second download: the model is in IndexedDB.
    const before = hits
    await page.reload()
    await page.locator('#receipts-drawer:not([hidden])').waitFor()
    await takenOver(page)
    await openDrawer(page)
    await watchStatus(page)
    await loadModel(page)
    await assertLoadShown(page, { downloaded: false })
    assert.equal(hits, before, 'cached')
  })

  scenarios['a row that does not match says "Different result here", and accuses no one'] = async () => {
    const data = json(FILE), row = data.sets[0].rows[0]
    row.good_lp = row.good_lp.slice(0, -1) + (row.good_lp.endsWith('0') ? '1' : '0') // the last bit of one score
    await on({ scheme: 'dark', routes: [['**/data/eval-receipts.json', r => r.fulfill({ contentType: 'application/json', body: canon(data) })]] }, async page => {
      await openDrawer(page)
      await loadModel(page)
      const first = (await rowsOf(page, 'blimp')).first()
      assert.match(await rerun(first), /Different result here/)
      assert.match(await first.locator('p', { hasText: 'Different result here' }).innerText(), /^\?/, 'the mark for "we cannot say", not a cross')
      assert.match(await first.getByText(/^Bits here/).locator('code').first().evaluate(e => getComputedStyle(e).fontFamily), /mono/i, 'score bits in mono')
      assert.doesNotMatch(await drawer(page).innerText(), ACCUSING)
      assert.doesNotMatch(await page.locator('#announce').textContent(), ACCUSING)
      const red = await page.evaluate(() => [...document.querySelectorAll('#receipts *')].some(e => getComputedStyle(e).color === 'rgb(255, 154, 139)'))
      assert.ok(!red, '--lie colour in the drawer')
      assert.deepEqual(await page.evaluate(inspect), [], 'looks after a mismatch')
    })
  }

  scenarios['cancel and a failed download keep focus and offer a way on'] = async () => {
    next = ['hold', 'fail']
    await on({ allow: ['503'] }, async page => {
      await openDrawer(page)
      await loadButton(page).focus()
      await page.keyboard.press('Enter')
      const cancel = drawer(page).getByRole('button', { name: 'Cancel' })
      await cancel.waitFor()
      assert.ok(await cancel.evaluate(e => e === document.activeElement), 'focus on Cancel')
      while (next.length > 1) await page.waitForTimeout(20) // the held download has started
      await page.keyboard.press('Enter')
      await drawer(page).getByText('Cancelled').waitFor()
      assert.ok(await loadButton(page).evaluate(e => e === document.activeElement), 'focus back on the load button')
      await page.keyboard.press('Enter')
      await drawer(page).getByText(/didn't download/).waitFor()
      assert.match(await loadButton(page).innerText(), /Try again/)
      assert.ok(await loadButton(page).evaluate(e => e === document.activeElement), 'focus stays after a failure')
      await page.keyboard.press('Enter')
      await drawer(page).getByText('Model and grammar module loaded').waitFor({ timeout: 90000 })
      assert.equal(await page.evaluate(() => document.activeElement?.textContent.includes('loaded')), true, 'focus on the status line')
      // Closing the drawer cancels a running re-run.
      const row = (await rowsOf(page, 'args')).first()
      await row.getByRole('button', { name: /^Re-run/ }).click()
      await row.getByRole('button', { name: 'Cancel' }).waitFor()
      await page.locator('#receipts-drawer > summary').click()
      await page.locator('#receipts-drawer > summary').click()
      await row.getByText('Cancelled').waitFor()
      // So does closing its section: a job nobody can see must not hold the other rows.
      await row.getByRole('button', { name: /^Re-run/ }).click()
      await row.getByRole('button', { name: 'Cancel' }).waitFor()
      const section = drawer(page).locator('details[data-set="args"] > summary')
      await section.click()
      await section.click()
      await row.getByText('Cancelled').waitFor()
      assert.ok(await drawer(page).locator('details[data-set="args"] article').nth(1).getByRole('button', { name: /^Re-run/ }).isEnabled())
    })
  }

  scenarios['rows that fail to load: focus stays through Try again'] = () => {
    let first = true
    return on({ allow: ['503'], routes: [['**/data/eval-receipts.json', r => first ? (first = false, r.fulfill({ status: 503 })) : r.fallback()]] }, async page => {
      await page.locator('#label', { hasText: 'Re-run live in your tab' }).waitFor({ timeout: 60000 }) // it shares the live region
      await page.locator('#receipts-drawer > summary').click()
      const again = drawer(page).getByRole('button', { name: 'Try again' })
      await again.focus()
      assert.match(await page.locator('#announce').textContent(), /rows didn't load/)
      await page.keyboard.press('Enter')
      await drawer(page).getByText('This is not an official score').waitFor()
      assert.ok(await page.evaluate(() => document.getElementById('receipts').contains(document.activeElement)), 'focus is still in the drawer')
    })
  }

  // A worker that loads at once and then dies on the first row, as a trap would.
  const STOPPING = `onmessage = ({ data: { id, op } }) => { if (op === 'load') postMessage({ id, value: { selftest: true } }); else if (op !== 'cancel') postMessage({ id, error: { code: 'engine_stopped' } }) }`
  scenarios['a stopped engine points back to the load button'] = () => on({ routes: [['**/js/eval-worker.js', r => r.fulfill({ contentType: 'text/javascript', body: STOPPING })]] }, async page => {
    await openDrawer(page)
    await loadModel(page)
    const row = (await rowsOf(page, 'blimp')).first()
    await row.getByRole('button', { name: /^Re-run/ }).press('Enter')
    await row.getByText('The engine stopped').waitFor()
    assert.doesNotMatch(await row.innerText(), /Press Re-run to try again/)
    assert.ok(await loadButton(page).isVisible())
    assert.ok(await loadButton(page).evaluate(e => e === document.activeElement), 'focus on the way on')
  })

  // ---- the load path: what can go wrong between the click and the first re-run ----

  const script = (file, find, replace) => {
    const source = fs.readFileSync(file, 'utf8')
    assert.ok(source.includes(find), `${file} no longer has: ${find}`)
    return r => r.fulfill({ contentType: 'text/javascript', body: source.replace(find, replace) })
  }

  scenarios['cancel, or closing the drawer, while the manifest is pending: nothing is loaded'] = () => on({}, async page => {
    await takenOver(page)
    await openDrawer(page)
    let release
    const held = new Promise(ok => { release = ok })
    await page.context().route('**/wasm/manifest.json', async r => { await held; await r.fallback().catch(() => {}) })
    const before = hits, summary = page.locator('#receipts-drawer > summary')
    for (const leave of [() => drawer(page).getByRole('button', { name: 'Cancel' }).click(), async () => { await summary.click(); await summary.click() }]) {
      await loadButton(page).click()
      await leave()
      await drawer(page).getByText('Cancelled').waitFor({ timeout: 5000 })
      assert.match(await loadButton(page).innerText(), /Load the checker/)
    }
    release()
    await page.waitForTimeout(1000)
    assert.equal(hits, before, 'the model was never asked for')
  })

  scenarios['a good model this tab cannot open stays cached, and the download is not blamed'] = () => on({}, async page => {
    await takenOver(page)
    // Out of memory, as bl_new reports it for a file this big.
    const starved = script('web/js/worker-engine.js', 'const staging = x.bl_new(gguf.length)', 'const staging = gguf.length > 5e7 ? 0n : x.bl_new(gguf.length)')
    await page.context().route('**/js/worker-engine.js', starved)
    await openDrawer(page)
    const before = hits
    for (let attempt = 0; attempt < 2; attempt++) { // from the network, then from the cache
      await loadButton(page).click()
      await drawer(page).getByText('short of memory').waitFor({ timeout: 90000 })
      assert.equal(hits, before + 1, `downloads after attempt ${attempt + 1}`)
    }
    await page.context().unroute('**/js/worker-engine.js', starved)
    await page.reload()
    await page.locator('#receipts-drawer:not([hidden])').waitFor()
    await openDrawer(page)
    await loadModel(page)
    assert.equal(hits, before + 1, 'the cached file was kept')
  })

  scenarios['a damaged cache entry is dropped and downloaded once'] = () => on({}, async page => {
    await takenOver(page)
    await page.evaluate(key => new Promise((ok, no) => {
      const open = indexedDB.open('onebitliar', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('models')
      open.onsuccess = () => {
        const t = open.result.transaction('models', 'readwrite')
        t.objectStore('models').put({ bytes: new ArrayBuffer(1000), saved: 0 }, key)
        t.oncomplete = () => { open.result.close(); ok() }
        t.onerror = () => no(t.error)
      }
      open.onerror = () => no(open.error)
    }), model.sha256)
    await openDrawer(page)
    const before = hits
    await loadModel(page)
    assert.equal(hits, before + 1)
  })

  scenarios['wrong model bytes are refused and not cached'] = () => on({}, async page => {
    await openDrawer(page)
    const before = hits
    next = ['junk']
    await loadButton(page).click()
    await drawer(page).getByText("didn't download correctly").waitFor({ timeout: 60000 })
    await loadModel(page)
    assert.equal(hits, before + 2)
  })

  const otherModule = r => r.fulfill({ contentType: 'application/wasm', body: Buffer.concat([fs.readFileSync(WASM), Buffer.from([0, 2, 1, 97])]) }) // one empty custom section
  scenarios['another grammar module is refused before the model is fetched'] = () => on({ routes: [['**/wasm/blood_grammar.wasm', otherModule]] }, async page => {
    await openDrawer(page)
    const before = hits
    await loadButton(page).click()
    await drawer(page).getByText('not the one these rows were made with').waitFor()
    assert.equal(hits, before)
  })

  const noSimd = script('web/js/eval-worker.js', 'new Uint8Array([0, 97, 115, 109,', 'new Uint8Array([1, 97, 115, 109,') // the probe no longer validates
  scenarios['without SIMD the scalar build loads and re-runs to the same bits'] = () => on({}, async (page, { requests }) => {
    // Cache the model first: a worker script served by a route may not fetch from the loopback model server.
    await openDrawer(page)
    await loadModel(page)
    await page.context().route('**/js/eval-worker.js', noSimd)
    await page.reload()
    await page.locator('#receipts-drawer:not([hidden])').waitFor()
    await openDrawer(page)
    await loadModel(page)
    assert.ok(requests.some(u => u.endsWith('onebitliar_scalar.wasm')), 'the scalar build')
    assert.match(await rerun((await rowsOf(page, 'blimp')).first()), /Same result/)
  })

  const otherSelftest = r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...manifest, models: manifest.models.map(m => m.model_id === 3 ? { ...m, url: `http://127.0.0.1:${models.address().port}/${MODEL_NAME}`, selftest: { ...m.selftest, final: '0'.repeat(64) } } : m) }) })
  scenarios['a failed self-test is said out loud'] = () => on({ routes: [['**/wasm/manifest.json', otherSelftest]] }, async page => {
    await openDrawer(page)
    await loadModel(page)
    assert.ok((await drawer(page).innerText()).includes('results here can differ'))
  })

  for (const [scheme, width] of [['light', 375], ['dark', 375], ['light', 1280], ['dark', 1280]]) {
    scenarios[`${scheme} ${width}px: contrast, targets and no sideways scroll with the drawer open`] = () => on({ scheme, width }, async page => {
      await openDrawer(page)
      await rowsOf(page, 'blimp')
      await rowsOf(page, 'args')
      assert.deepEqual(await page.evaluate(inspect), [])
      await loadButton(page).hover()
      assert.deepEqual(await page.evaluate(inspect), [], 'hover')
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
      assert.deepEqual((await page.evaluate(inspect)).filter(p => !p.startsWith('inline style')), [], '200% text')
    })
  }
}

// ---------------------------------------------------------------------------------------------------------------
const failed = [], only = process.argv.find(a => a.startsWith('--only='))?.slice(7)
const queue = Object.entries(scenarios).filter(([name]) => !only || name.includes(only))
for (const [name, run] of queue) {
  const started = Date.now()
  try { await run(); if (!FAST) console.log(`ok   ${name} (${Date.now() - started} ms)`) }
  catch (error) { failed.push(name); console.log(`FAIL ${name}\n  ${error.message.split('\n').slice(0, 30).join('\n  ')}`) }
}
await cleanup()
const count = queue.length
console.log(`verify_evals (${FAST ? 'fast' : 'full'}): ${count - failed.length} of ${count} passed`)
process.exit(failed.length ? 1 : 0)
