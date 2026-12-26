// Writes web/data/eval-receipts.json from pinned data (PLAN.md 7.4). About 7 minutes on 8 cores.
//   node script/fetch_models.mjs smollm2-135m-q4_0
//   pip install -r grammar/requirements.txt          (a virtualenv is fine: set PYTHON to its python)
//   node grammar/make_receipts.mjs [--data=DIR] [--workers=N]
// Downloads go to DIR (default: a folder in the system's temp directory) and are never committed.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import { createEngine } from '../web/js/worker-engine.js'
import { SLOTS, drain, rerunBlimp, rerunArgs, createGrammar } from '../web/js/eval-worker.js'
import { blimpItems, argItems, buildPrompt } from './items.mjs'
import { isValid, argsRight, firstObject, copyRule } from './score.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const at = p => path.join(ROOT, p)
const sha = data => createHash('sha256').update(data).digest('hex')
/** Keys sorted, no spaces. Numbers in this file are all integers: a score is stored as the hex of its bits. */
const canon = v => Array.isArray(v) ? `[${v.map(canon).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`
  : JSON.stringify(v)

const BLIMP = {
  source: 'https://github.com/alexwarstadt/blimp', commit: '3e56b06fcabca9b30822fc66435fca6b1aa40bb1', licence: 'CC-BY-4.0',
  // SHA-256 over "name sha256\n" of the 67 data files, sorted by name.
  digest: '67c3bf75a635194d72a9061c1c6af5d7bdce175b418ade649b7d0468ed6dc0f9',
}
const BFCL = {
  source: 'https://huggingface.co/datasets/gorilla-llm/Berkeley-Function-Calling-Leaderboard', revision: '61fc0608cfd831fcfbbaa676ebdfef0ed963eeda', licence: 'Apache-2.0',
  files: {
    'BFCL_v3_simple.json': 'fbc37b2ad252bf9af985582e0e07b456173fe627d957491472ea9cef5fb83158',
    'possible_answer/BFCL_v3_simple.json': '2911a2bc00df82c4f999ffa64fedb0164cb88e96212ffa5972087eb91fd496ee',
  },
}

async function get(url, file) {
  if (fs.existsSync(file)) return
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()))
}

async function data(dir) {
  const tarball = path.join(dir, `blimp-${BLIMP.commit}.tar.gz`)
  await get(`${BLIMP.source}/archive/${BLIMP.commit}.tar.gz`, tarball)
  const blimp = path.join(dir, `blimp-${BLIMP.commit}`, 'data')
  // Relative paths: a Windows drive letter would look like a remote host to GNU tar.
  if (!fs.existsSync(blimp)) execFileSync('tar', ['-xzf', path.basename(tarball)], { cwd: dir })
  const digest = sha(fs.readdirSync(blimp).filter(f => f.endsWith('.jsonl')).sort().map(f => `${f} ${sha(fs.readFileSync(path.join(blimp, f)))}\n`).join(''))
  assert.equal(digest, BLIMP.digest, 'BLiMP data differs from the pin')
  const bfcl = []
  for (const [name, pin] of Object.entries(BFCL.files)) {
    const file = path.join(dir, `bfcl-${BFCL.revision}`, name)
    await get(`${BFCL.source}/resolve/${BFCL.revision}/${name}`, file)
    assert.equal(sha(fs.readFileSync(file)), pin, `${name} differs from the pin`)
    bfcl.push(file)
  }
  return { blimp, bfcl }
}

const manifest = JSON.parse(fs.readFileSync(at('web/wasm/manifest.json'), 'utf8'))
const model = manifest.models.find(m => m.model_id === 3), build = manifest.builds.find(b => b.simd)
const engineFor = () => createEngine({ wasm: fs.readFileSync(at(`web/wasm/${build.file}`)), gguf: fs.readFileSync(at(`models/${model.key}.gguf`)), slots: SLOTS })

// ---------- one scoring thread ----------
function work() {
  const engine = engineFor(), grammar = createGrammar(fs.readFileSync(at('web/wasm/blood_grammar.wasm')), engine)
  parentPort.on('message', ({ index, kind, row }) => {
    const result = drain(kind === 'blimp' ? rerunBlimp(engine, row) : rerunArgs(engine, grammar, row))
    parentPort.postMessage({ index, result })
  })
  parentPort.postMessage({ ready: true })
}

/** Runs every job on a pool of threads; results come back in job order. */
function pool(jobs, size) {
  return new Promise((ok, no) => {
    const results = [], workers = [], started = Date.now()
    let next = 0, done = 0
    for (let i = 0; i < size; i++) {
      const worker = new Worker(fileURLToPath(import.meta.url), { workerData: 'score' })
      workers.push(worker)
      worker.on('error', no)
      worker.on('message', ({ ready, index, result }) => {
        if (!ready) {
          results[index] = result
          if (++done % 100 === 0 || done === jobs.length) console.log(`  ${done}/${jobs.length} after ${Math.round((Date.now() - started) / 1000)} s`)
        }
        if (done === jobs.length) { workers.forEach(w => w.terminate()); ok(results) }
        else if (next < jobs.length) { const index = next++; worker.postMessage({ index, ...jobs[index] }) }
      })
    }
  })
}

async function main() {
  const option = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3)
  const dir = path.resolve(option('data') ?? path.join(os.tmpdir(), 'onebitliar-evals'))
  const size = Number(option('workers') ?? Math.max(1, Math.min(6, os.availableParallelism() - 2)))
  fs.mkdirSync(dir, { recursive: true })
  const files = await data(dir)

  const engine = engineFor(), info = engine.info
  assert.equal(info.gguf_sha256, model.sha256, 'model file')
  assert.equal(info.tokenizer_sha256, model.tokenizer_sha256, 'tokenizer')
  const grammarSha = sha(fs.readFileSync(at('web/wasm/blood_grammar.wasm')))

  const pairs = blimpItems(files.blimp).map(item => ({ ...item, good_ids: [0, ...engine.encode(item.good, { bos: false })], bad_ids: [0, ...engine.encode(item.bad, { bos: false })] }))
  const { items } = argItems(...files.bfcl)
  const args = items.map(item => ({ ...item, schemaText: canon(item.schema), prompt_ids: engine.encode(buildPrompt(item.fn, item.question), { bos: false, control: true }) }))
  assert.equal(pairs.length, 2010)
  assert.equal(args.length, 100)

  console.log(`scoring ${pairs.length} pairs and ${args.length} argument items on ${size} threads`)
  const results = await pool([
    ...pairs.map(({ good_ids, bad_ids }) => ({ kind: 'blimp', row: { good_ids, bad_ids } })),
    ...args.map(({ prompt_ids, schemaText }) => ({ kind: 'args', row: { prompt_ids, schema: schemaText } })),
  ], size)

  const header = { v: 1, abi: info.abi, engine_id: info.engine_id, model_id: model.model_id, gguf_sha256: info.gguf_sha256, tokenizer_sha256: info.tokenizer_sha256 }
  const receipt = (set, grammar_wasm_sha256, row) => ({ ...row, receipt_sha256: sha(canon({ set, abi: header.abi, gguf_sha256: header.gguf_sha256, tokenizer_sha256: header.tokenizer_sha256, grammar_wasm_sha256, row })) })
  const value = hex => Buffer.from(hex, 'hex').readDoubleBE(0)

  const scored = pairs.map((pair, i) => ({ ...pair, ...results[i], right: value(results[i].good_lp) > value(results[i].bad_lp) })) // a tie is wrong
  const byParadigm = [...new Set(scored.map(p => p.paradigm))].map(name => {
    const own = scored.filter(p => p.paradigm === name)
    return { name, right: own.filter(p => p.right).length, of: own.length }
  })
  const python = process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3')
  const baseline = Number(execFileSync(python, [at('grammar/baseline.py')], { input: JSON.stringify(scored.map(p => [p.good, p.bad])), encoding: 'utf8' }))
  assert.ok(Number.isInteger(baseline), `the baseline is ${baseline}: the file holds no fractions`)
  const blimp = {
    id: 'blimp', source: BLIMP.source, commit: BLIMP.commit, licence: BLIMP.licence, pairs: scored.length,
    right: scored.filter(p => p.right).length, baseline_right: baseline, by_paradigm: byParadigm,
    // The first 3 chosen pairs of each paradigm: fixed by position, not by how the model did.
    rows: byParadigm.flatMap(({ name }) => scored.filter(p => p.paradigm === name).slice(0, 3))
      .map(p => receipt('blimp', null, { id: `${p.paradigm}:${p.index}`, good: p.good, bad: p.bad, good_ids: p.good_ids, bad_ids: p.bad_ids, good_lp: p.good_lp, bad_lp: p.bad_lp, right: p.right })),
  }

  // Token ids below 17 are control tokens, not text.
  const decode = ids => Buffer.concat(engine.pieces(ids.filter(id => id > 16))).toString()
  const parse = text => { try { return JSON.parse(text) } catch { return null } }
  let freeRight = 0, copyRight = 0
  const answered = args.map((item, i) => {
    const { free_ids, grammar_ids } = results[pairs.length + i]
    const right = object => object !== null && isValid(object, item.schema) && argsRight(object, item.truth)
    if (right(firstObject(decode(free_ids)))) freeRight++
    if (right(copyRule(item.question, item.schema))) copyRight++
    const object = parse(decode(grammar_ids))
    return receipt('args', grammarSha, {
      id: item.id, question: item.question, schema: item.schemaText, schema_sha256: sha(item.schemaText),
      prompt_ids: item.prompt_ids, free_ids, grammar_ids, valid: object !== null && isValid(object, item.schema), right: right(object),
    })
  })
  const argsSet = {
    id: 'args', source: BFCL.source, revision: BFCL.revision, licence: BFCL.licence, grammar_wasm_sha256: grammarSha, items: answered.length,
    free_right: freeRight, grammar_right: answered.filter(r => r.right).length, grammar_valid: answered.filter(r => r.valid).length, copy_rule_right: copyRight,
    rows: answered,
  }

  fs.mkdirSync(at('web/data'), { recursive: true })
  fs.writeFileSync(at('web/data/eval-receipts.json'), canon({ ...header, sets: [blimp, argsSet] }))
  console.log(`BLiMP ${blimp.right} of ${blimp.pairs} (${(100 * blimp.right / blimp.pairs).toFixed(2)}%), word-frequency baseline ${blimp.baseline_right} (${(100 * baseline / blimp.pairs).toFixed(2)}%)`)
  console.log(`arguments: free ${argsSet.free_right}, grammar ${argsSet.grammar_right}, valid ${argsSet.grammar_valid}, copy rule ${argsSet.copy_rule_right}`)
}

if (isMainThread) await main()
else if (workerData === 'score') work()
