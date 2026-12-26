// The eval drawer's engine work (PLAN.md 7.4). One file, two uses: the scoring core, shared by the receipt generator,
// the tests and the browser, so a re-run is the computation that made the row; and, as a Worker's own script, a message
// handler. JavaScript moves bytes and token ids. The only numbers it adds are BLiMP's log-probabilities, left to right.
import { createEngine, EngineError } from './worker-engine.js'

const NONE = 0xffffffff, BATCH = 8, BOS = 0, EOS = 2, SPECIAL = 17, SCHEMA_MAX = 1 << 16
export const MAX_NEW = 220
export const SLOTS = 1024 // the longest prompt (374 tokens), the constrained answer and the free answer, on one tree

const fail = (code, detail) => { throw new EngineError(code, detail) }

/** The bits of a float64 as 16 hex digits, big-endian: how a receipt stores a score. */
export function f64hex(value) {
  const view = new DataView(new ArrayBuffer(8))
  view.setFloat64(0, value)
  return view.getBigUint64(0).toString(16).padStart(16, '0')
}

export function drain(gen) {
  let step = gen.next()
  while (!step.done) step = gen.next()
  return step.value
}

// ---------- the core: synchronous generators, one yield per engine call ----------

/** The engine ABI calls an eval needs. Flags 0: no receipt, scoring mode is the caller's. Temperature 0: greedy. */
function calls(engine) {
  const { exports: x, handle: h, scratch: s } = engine.raw
  const check = r => { if (r < 0) fail('engine_error', `engine code ${r}`); return r }
  return {
    begin: () => check(x.bl_begin(h, 0, 0, 0, s, 0)),
    feed(parent, tokens, want) {
      new Uint32Array(x.memory.buffer, s, tokens.length).set(tokens)
      return check(x.bl_eval(h, parent >>> 0, s, tokens.length, want))
    },
    logprob(token) {
      const p = x.bl_logprob(h, token)
      if (!(p <= 0)) fail('engine_error', 'no score')
      return p
    },
    choose: node => check(x.bl_choose(h, node)),
    /** The best token the mask allows, from the logits of the last scored step. */
    argmax(mask) {
      new Uint32Array(x.memory.buffer, s, mask.length).set(mask)
      return check(x.bl_masked_argmax(h, s, mask.length))
    },
  }
}

/** The summed log-probability of a sentence: every token after the first, given the ones before it. */
function* sentence(engine, ids) {
  let node = NONE, sum = 0
  for (let i = 0; i + 1 < ids.length; i++) {
    node = engine.feed(node, [ids[i]], 1)
    sum += engine.logprob(ids[i + 1])
    yield
  }
  return sum
}

/** row: { good_ids, bad_ids }, BOS first. Returns { good_lp, bad_lp } as receipt hex. */
export function* rerunBlimp(engine, row) {
  const e = calls(engine)
  e.begin()
  const good = yield* sentence(e, row.good_ids)
  const bad = yield* sentence(e, row.bad_ids)
  return { good_lp: f64hex(good), bad_lp: f64hex(bad) }
}

/** Reads the prompt into the tree and returns its last node, with scores. */
function* prompt(engine, ids) {
  let node = NONE
  for (let at = 0; at < ids.length; at += BATCH) {
    node = engine.feed(node, ids.slice(at, at + BATCH), at + BATCH >= ids.length ? 1 : 0)
    yield
  }
  return node
}

/** Greedy, unconstrained. */
function* free(engine, node) {
  const out = []
  while (out.length < MAX_NEW) {
    const token = engine.choose(node)
    if (token === EOS || token === BOS) break
    out.push(token)
    node = engine.feed(node, [token], 1)
    yield
  }
  return out
}

/** Blood's grammar package, over the model's own token bytes. */
export function createGrammar(wasm, engine) {
  const g = new WebAssembly.Instance(new WebAssembly.Module(wasm), {}).exports
  g.__wasm_call_ctors?.()
  const alloc = bytes => (g.blood_alloc(bytes, 16) >>> 0) || fail('wasm_failed', 'out of memory')
  const put = view => {
    const at = alloc(view.byteLength)
    new Uint8Array(g.memory.buffer, at, view.byteLength).set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength))
    return at
  }
  const size = engine.info.vocab
  const pieces = engine.pieces(Array.from({ length: size }, (_, id) => id))
  const offsets = new Uint32Array(size + 1)
  pieces.forEach((piece, i) => { offsets[i + 1] = offsets[i] + piece.length })
  const data = new Uint8Array(offsets[size])
  pieces.forEach((piece, i) => data.set(piece, offsets[i]))
  const vocab = g.bg_vocab_new_ex(put(offsets), offsets.length, put(data), data.length, put(Uint32Array.of(EOS)), 1,
    put(Uint32Array.from({ length: SPECIAL }, (_, id) => id)), SPECIAL, size, 0, 2)
  if (!vocab) fail('wasm_failed', 'the grammar module refused the vocabulary')
  const words = g.bg_vocab_mask_words(vocab), mask = alloc(words * 4), error = alloc(16), text = alloc(SCHEMA_MAX)

  return {
    /** Greedy under the JSON schema. node must be the last one scored: its logits are the live ones. */
    *answer(e, node, schema) {
      const bytes = new TextEncoder().encode(schema)
      if (bytes.length > SCHEMA_MAX) fail('too_long')
      new Uint8Array(g.memory.buffer, text, bytes.length).set(bytes)
      const grammar = g.bg_compile_json_schema_ex(vocab, text, bytes.length, 0, -1, error, 1)
      if (!grammar) fail('engine_error', 'the schema did not compile')
      const matcher = g.bg_matcher_new(grammar), out = []
      try {
        while (out.length < MAX_NEW) {
          if (g.bg_matcher_fill_bitmask(matcher, mask, words) < 0) fail('engine_error', 'no mask')
          const token = e.argmax(new Uint32Array(g.memory.buffer, mask, words))
          if (token === EOS) break
          if (g.bg_matcher_accept_token(matcher, token) < 0) fail('engine_error', 'the grammar refused its own token')
          out.push(token)
          node = e.feed(node, [token], 1)
          yield
        }
      } finally {
        g.bg_matcher_free(matcher)
        g.bg_grammar_free(grammar)
      }
      return out
    },
  }
}

/** row: { prompt_ids, schema }. Returns { free_ids, grammar_ids }. The constrained answer runs first: the prompt's logits are live. */
export function* rerunArgs(engine, grammar, row) {
  const e = calls(engine)
  e.begin()
  const node = yield* prompt(e, row.prompt_ids)
  const grammar_ids = yield* grammar.answer(e, node, row.schema)
  const free_ids = yield* free(e, node)
  return { free_ids, grammar_ids }
}

// ---------- the worker: one job at a time ----------

// A module with one v128 instruction, as worker-engine.js probes it.
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')

/** The page's own model cache (PLAN.md 5.4). Any failure (private windows, full disk) just means no cache. */
async function store(mode, action) {
  try {
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open('onebitliar', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('models')
      r.onsuccess = () => ok(r.result)
      r.onerror = r.onblocked = () => no(r.error)
    })
    try {
      return await new Promise((ok, no) => {
        const t = db.transaction('models', mode), request = action(t.objectStore('models'))
        t.oncomplete = () => ok(request.result)
        t.onerror = t.onabort = () => no(t.error)
      })
    } finally { db.close() }
  } catch { return undefined }
}

async function fetchBytes(url, signal, onChunk) {
  try {
    const response = await fetch(url, { signal })
    if (!response.ok) fail('model_fetch', `HTTP ${response.status}`)
    const reader = response.body.getReader(), chunks = []
    let size = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      chunks.push(value); size += value.length
      onChunk?.(size)
    }
    const bytes = new Uint8Array(size)
    chunks.reduce((at, chunk) => { bytes.set(chunk, at); return at + chunk.length }, 0)
    return bytes
  } catch (e) {
    if (signal.aborted) fail('cancelled')
    if (e instanceof EngineError) throw e
    fail('model_fetch', String(e))
  }
}

function serve(scope) {
  let engine = null, grammar = null, job = null

  /** { engine }, or why there is none: the error from opening, or nothing if the bytes are another model. */
  function open(wasm, bytes, model) {
    let candidate
    try { candidate = createEngine({ wasm, gguf: bytes, slots: SLOTS }) }
    catch (e) { if (e.code === 'wasm_failed') throw e; return { error: e } }
    if (candidate.info.gguf_sha256 === model.sha256 && candidate.info.tokenizer_sha256 === model.tokenizer_sha256) return { engine: candidate }
    candidate.dispose()
    return {}
  }

  /** Tells a file this tab cannot open (short of memory) from a damaged one. Without WebCrypto we cannot know. */
  const isModel = async (bytes, model) => !!crypto.subtle && hex(await crypto.subtle.digest('SHA-256', bytes)) === model.sha256

  async function load({ builds, model, module }, signal, post) {
    const wasm = await fetchBytes(builds[WebAssembly.validate(SIMD_PROBE) ? 'simd' : 'scalar'], signal)
    const code = await fetchBytes(module.url, signal)
    // The rows name the grammar module they were made with. Another one could not re-run them.
    if (crypto.subtle && hex(await crypto.subtle.digest('SHA-256', code)) !== module.sha256) fail('module_hash')
    engine?.dispose(); engine = grammar = null

    let opened = null
    const cached = await store('readonly', s => s.get(model.sha256))
    if (signal.aborted) fail('cancelled')
    if (cached) {
      post({ opening: true })
      const bytes = new Uint8Array(cached.bytes), result = open(wasm, bytes, model)
      opened = result.engine
      if (!opened) {
        if (result.error && await isModel(bytes, model)) throw result.error // the right file: keep it
        await store('readwrite', s => s.delete(model.sha256))
      }
    }
    if (!opened) {
      const bytes = await fetchBytes(model.url, signal, loaded => post({ loaded, total: model.bytes }))
      post({ opening: true })
      const result = open(wasm, bytes, model)
      opened = result.engine
      if (!opened && !(result.error && await isModel(bytes, model))) fail('model_hash')
      // The right file is kept even if this tab could not open it, so that trying again downloads nothing.
      await store('readwrite', s => s.put({ bytes: bytes.buffer, saved: Date.now() }, model.sha256))
      if (!opened) throw result.error
    }
    if (signal.aborted) { opened.dispose(); fail('cancelled') }
    engine = opened
    const selftest = engine.selftest(model)
    grammar = createGrammar(code, engine)
    return { selftest }
  }

  /** Runs a generator, giving the event loop a turn at least every 40 ms so that 'cancel' gets in. */
  async function drive(gen, signal, post) {
    let turn = -Infinity, steps = 0
    try {
      for (;;) {
        if (performance.now() - turn >= 40) { post({ steps }); await new Promise(ok => setTimeout(ok)); turn = performance.now() }
        if (signal.aborted) fail('cancelled')
        const { value, done } = gen.next()
        if (done) return value
        steps++
      }
    } finally { gen.return() }
  }

  const ready = () => { if (!engine || !grammar) fail('not_loaded') }
  // Token ids below 17 are control tokens, not text.
  const text = ids => new TextDecoder().decode(Uint8Array.from(engine.pieces(ids.filter(id => id >= SPECIAL)).flatMap(piece => [...piece])))
  const jobs = {
    load,
    async blimp({ row }, signal, post) {
      ready()
      return drive(rerunBlimp(engine, row), signal, post)
    },
    async args({ row }, signal, post) {
      ready()
      const out = await drive(rerunArgs(engine, grammar, row), signal, post)
      return { ...out, grammar_text: text(out.grammar_ids), free_text: text(out.free_ids) }
    },
  }

  scope.onmessage = async ({ data: { id, op, args } }) => {
    if (op === 'cancel') { job?.controller.abort(); return }
    let mine = null, end
    try {
      if (job && !job.controller.signal.aborted) fail('busy')
      const before = job?.done
      mine = job = { controller: new AbortController(), done: new Promise(ok => { end = ok }) }
      await before // a cancelled job may still be unwinding
      scope.postMessage({ id, value: await jobs[op](args, mine.controller.signal, progress => scope.postMessage({ id, progress })) })
    } catch (e) {
      if (!(e instanceof EngineError)) engine = grammar = null // a WASM trap leaves the instance unusable
      scope.postMessage({ id, error: { code: e instanceof EngineError ? e.code : 'engine_stopped', message: String(e?.message ?? e) } })
    } finally {
      end?.()
      if (mine && job === mine) job = null
    }
  }
}

// Only as the Worker's own script: the generator and the tests import the core above.
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope && self.location.href === import.meta.url) serve(self)
