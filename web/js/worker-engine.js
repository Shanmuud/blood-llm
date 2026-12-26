// The engine runtime. PLAN.md section 5.4 is the contract. One file, three uses: a synchronous core (Node, workers),
// EngineClient for the page, and a message handler that switches itself on when this file is a Worker's own script.
// Returns data only: no sentences, no DOM. JavaScript moves model values around and never does arithmetic on them.
import { LIMITS, RECEIPT_VERSION, SCORE_ALL, ReceiptError, hex, compactLinks, encodeFork, encodeTrace, decodeFragment } from './receipt.js'
import { preflight, judge, groupWords } from './bisector.js'
import { mulberry32, drawTamper } from './tamper.js'

export class EngineError extends Error {
  constructor(code, detail = code) { super(detail); this.name = 'EngineError'; this.code = code }
}
const fail = (code, detail) => { throw new EngineError(code, detail) }

const NONE = 0xffffffff, SCRATCH = 1 << 18, TEXT_MAX = 4096
const ENC = new TextEncoder(), DEC = new TextDecoder()
const spaceFirst = b => b.length > 0 && (b[0] === 32 || (b[0] >= 9 && b[0] <= 13)) // the rule groupWords uses
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])

// SHA-256 of a WASM file, for its engine id. Synchronous because createEngine is; crypto.subtle is not.
const PRIMES = []
for (let n = 2; PRIMES.length < 64; n++) if (PRIMES.every(p => n % p)) PRIMES.push(n)
const frac = x => (x % 1) * 0x100000000 >>> 0
function sha256(data) {
  const K = PRIMES.map(p => frac(Math.cbrt(p))), H = PRIMES.slice(0, 8).map(p => frac(Math.sqrt(p)) | 0)
  const buf = new Uint8Array(((data.length + 72) >> 6) << 6), view = new DataView(buf.buffer), W = new Int32Array(64)
  buf.set(data); buf[data.length] = 0x80
  view.setUint32(buf.length - 4, data.length * 8 >>> 0); view.setUint32(buf.length - 8, Math.floor(data.length / 0x20000000))
  const rot = (x, n) => x >>> n | x << 32 - n
  for (let at = 0; at < buf.length; at += 64) {
    for (let i = 0; i < 64; i++) W[i] = i < 16 ? view.getInt32(at + i * 4)
      : (rot(W[i - 2], 17) ^ rot(W[i - 2], 19) ^ W[i - 2] >>> 10) + W[i - 7] + (rot(W[i - 15], 7) ^ rot(W[i - 15], 18) ^ W[i - 15] >>> 3) + W[i - 16] | 0
    let [a, b, c, d, e, f, g, h] = H
    for (let i = 0; i < 64; i++) {
      const t1 = h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + (e & f ^ ~e & g) + K[i] + W[i] | 0
      const t2 = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + (a & b ^ a & c ^ b & c) | 0
      h = g; g = f; f = e; e = d + t1 | 0; d = c; c = b; b = a; a = t1 + t2 | 0
    }
    ;[a, b, c, d, e, f, g, h].forEach((x, i) => { H[i] = H[i] + x | 0 })
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('')
}

// ---------- core: synchronous, no DOM, no fetch ----------

class Engine {
  #x; #h; #s; #slots; #info; #poked = false
  constructor(x, h, s, slots, engine_id) {
    this.#x = x; this.#h = h; this.#s = s; this.#slots = slots
    this.#check(x.bl_info(h, s, 8, s + 32, 96))
    const [, , layers, , , , vocab, ctx] = new Uint32Array(x.memory.buffer, s, 8)
    const sha = i => hex(new Uint8Array(x.memory.buffer, s + 32 + i * 32, 32))
    this.#info = Object.freeze({ abi: x.bl_abi(), engine_id, gguf_sha256: sha(0), tokenizer_sha256: sha(1), config_sha256: sha(2), layers, vocab, ctx })
  }
  get info() { return this.#info }
  get poked() { return this.#poked }
  get raw() { return { exports: this.#x, handle: this.#h, scratch: this.#s, scratchBytes: SCRATCH } }
  dispose() { this.#x.bl_free(this.#h) }

  #check(r) { if (r < 0) fail('engine_error', `engine code ${r}`); return r }
  #put(ids) { const v = new Uint32Array(this.#x.memory.buffer, this.#s, ids.length); v.set(ids); return ids.length }
  #eval(parent, token, want) { this.#put([token]); return this.#check(this.#x.bl_eval(this.#h, parent >>> 0, this.#s, 1, want)) }
  #choose(node) { return this.#check(this.#x.bl_choose(this.#h, node)) }
  #begin({ prompt_ids, seed, temp_centi }, flags) { this.#check(this.#x.bl_begin(this.#h, flags, seed, temp_centi, this.#s, this.#put(prompt_ids))) }
  #tensor(index) {
    this.#check(this.#x.bl_tensor(this.#h, index, this.#s, 4))
    const [type, rows, cols, offset] = new Uint32Array(this.#x.memory.buffer, this.#s, 4)
    return { type, rows, cols, offset }
  }
  #piece(id) {
    const s = this.#s
    this.#put([id])
    const n = this.#check(this.#x.bl_decode(this.#h, s, 1, s + 4, SCRATCH - 4))
    return new Uint8Array(this.#x.memory.buffer, s + 4, n).slice()
  }
  pieces(ids) { return ids.map(id => this.#piece(id)) }

  encode(text, { bos = true, control = false } = {}) {
    const bytes = ENC.encode(text), s = this.#s, out = s + 8192
    if (bytes.length > TEXT_MAX) fail('too_long')
    new Uint8Array(this.#x.memory.buffer, s, bytes.length).set(bytes)
    const n = this.#x.bl_encode(this.#h, s, bytes.length, (bos ? 1 : 0) | (control ? 2 : 0), out, TEXT_MAX + 1)
    if (n === -6) fail('bad_text')
    if (n === -4) fail('too_long')
    this.#check(n)
    return Array.from(new Uint32Array(this.#x.memory.buffer, out, n))
  }

  #fits({ prompt_ids, n_gen }) {
    if (this.#poked) fail('engine_error', 'a flipped bit could not be undone')
    if (!prompt_ids.length || !(n_gen >= 1)) fail('bad_text', 'empty run')
    const total = prompt_ids.length + n_gen
    if (prompt_ids.length > LIMITS.prompt || n_gen > LIMITS.gen || total > this.#info.ctx || total > this.#slots) fail('too_long')
  }

  /**
   * Yields after every token, prompt included (index counts from the first prompt token): { index, token, dtMs, allocs },
   * the engine's time and heap allocations for that token. Returns the Run, with its telemetry: never part of a receipt.
   * allocsDelta counts answer tokens only: the very first step of a new instance allocates once.
   */
  *steps(recipe, { force = null, tamper = null } = {}) {
    this.#fits(recipe)
    const { prompt_ids, n_gen, forks = [] } = recipe, x = this.#x, h = this.#h, s = this.#s
    const P = prompt_ids.length, width = (this.#info.layers + 2) * 32, links = new Uint8Array((P + n_gen) * width)
    const declared = new Map(forks), picks = [], gen_ids = []
    let node = NONE, flipped = false, elapsedMs = 0, allocsDelta = 0
    this.#begin(recipe, 1)
    try {
      for (let i = 0; i < P + n_gen; i++) {
        if (tamper && i === tamper.step) { this.#check(x.bl_poke(h, tamper.at, tamper.flip)); flipped = true }
        const started = performance.now(), before = x.bl_allocs()
        let token = prompt_ids[i]
        if (i >= P) {
          picks.push(this.#choose(node))
          token = force ? force[i - P] : declared.get(i - P) ?? picks[i - P]
          gen_ids.push(token)
        }
        node = this.#eval(node, token, 2)
        this.#check(x.bl_chain(h, node, s, width))
        links.set(new Uint8Array(x.memory.buffer, s, width), i * width)
        const dtMs = performance.now() - started, allocs = Number(x.bl_allocs() - before)
        elapsedMs += dtMs
        if (i >= P) allocsDelta += allocs
        yield { index: i, token, dtMs, allocs }
      }
    } finally {
      if (flipped) {
        let undone = false
        try { undone = x.bl_poke(h, tamper.at, tamper.flip) === 0 } catch { /* a trapped instance cannot undo */ }
        if (!undone) this.#poked = true
      }
    }
    if (this.#poked) fail('engine_error', 'a flipped bit could not be undone')
    // A coarse browser clock can read 0 for a whole short run: then there is no speed to state.
    const telemetry = { elapsedMs, tokPerSec: elapsedMs > 0 ? (P + n_gen) * 1000 / elapsedMs : null, allocsDelta }
    return { picks, gen_ids, links, final: hex(links.subarray(links.length - 32)), telemetry }
  }

  /** Draws flips until one changes the numbers and keeps every word. The honest run comes first. */
  *lieSteps(recipe, { rngSeed, maxDraws = 40 }) {
    const honest = yield* this.steps(recipe)
    const rand = mulberry32(rngSeed), shape = { layers: this.#info.layers, promptLen: recipe.prompt_ids.length, nGen: recipe.n_gen, tensor: i => this.#tensor(i) }
    let inert = 0
    for (let draws = 1; recipe.n_gen > 1 && draws <= maxDraws; draws++) {
      const tamper_spec = drawTamper(rand, shape)
      const lie = yield* this.steps(recipe, { tamper: tamper_spec })
      if (lie.final === honest.final) inert++
      else if (same(lie.gen_ids, honest.gen_ids)) return { honest, lie, tamper_spec, draws, inert }
    }
    fail('no_effect')
  }

  run(recipe, options) { return drain(this.steps(recipe, options)) }
  makeLie(recipe, options) { return drain(this.lieSteps(recipe, options)) }
  forkChoices(recipe, position) { return drain(this.forkSteps(recipe, position)) }

  /** forkChoices as a generator, so the worker can be cancelled between tokens. position counts answer tokens. */
  *forkSteps(recipe, position) {
    this.#fits(recipe)
    const { prompt_ids, n_gen, forks = [] } = recipe, x = this.#x, h = this.#h, s = this.#s
    if (!Number.isInteger(position) || position < 0 || position >= n_gen) return []
    const P = prompt_ids.length, base = P + position, room = Math.min(this.#info.ctx, this.#slots), declared = new Map(forks)
    this.#begin(recipe, 0)
    let node = NONE
    for (let i = 0; i < base; i++) {
      const token = i < P ? prompt_ids[i] : declared.get(i - P) ?? this.#choose(node)
      node = this.#eval(node, token, 1)
      yield { index: i, token }
    }
    const current = declared.get(position) ?? this.#choose(node)
    this.#check(x.bl_top8(h, node, s, 8, s + 32, 8))
    const ids = Array.from(new Uint32Array(x.memory.buffer, s, 8)), p = Array.from(new Float32Array(x.memory.buffer, s + 32, 8))
    if (!spaceFirst(this.#piece(current))) return [] // not the first token of a word: forking here would cut a word in half

    const engine = this
    function* word(first) {
      x.bl_trim(h, base)
      const bytes = [...engine.#piece(first)]
      let n = engine.#eval(node, first, 1)
      for (let count = 1; count < 6 && base + count < room; count++) {
        const next = engine.#choose(n), piece = engine.#piece(next)
        if (!piece.length || spaceFirst(piece)) break
        bytes.push(...piece)
        n = engine.#eval(n, next, 1)
        yield { index: base + count, token: next }
      }
      return DEC.decode(Uint8Array.from(bytes))
    }
    const seen = new Set([yield* word(current)]), out = []
    for (let k = 0; k < ids.length; k++) {
      const piece = this.#piece(ids[k])
      if (!spaceFirst(piece) || DEC.decode(piece).includes('\u2047')) continue // U+2047 is how SentencePiece spells <unk>
      const text = yield* word(ids[k])
      if (text.trim() && !seen.has(text)) { seen.add(text); out.push({ token: ids[k], word: text, p: p[k] }) }
    }
    return out
  }

  selftest({ selftest: t }) {
    try { return this.run({ prompt_ids: t.prompt_ids, n_gen: t.n_gen, seed: t.seed, temp_centi: t.temp_centi, forks: [] }).final === t.final }
    catch { return false }
  }
}

function drain(gen) {
  let step = gen.next()
  while (!step.done) step = gen.next()
  return step.value
}

export function createEngine({ wasm, gguf, slots = 256 }) {
  let x, scratch
  try {
    x = new WebAssembly.Instance(new WebAssembly.Module(wasm), {}).exports
    x.__wasm_call_ctors?.()
    scratch = x.blood_alloc(SCRATCH, 16) >>> 0
  } catch (e) { fail('wasm_failed', String(e)) }
  if (!scratch) fail('wasm_failed', 'out of memory')
  try {
    const staging = x.bl_new(gguf.length)
    if (!staging) fail('open_failed', 'out of memory')
    for (let at = 0; at < gguf.length; at += SCRATCH) {
      const chunk = gguf.subarray(at, at + SCRATCH)
      new Uint8Array(x.memory.buffer).set(chunk, scratch) // a new view each time: appending can grow memory
      if (x.bl_append(staging, scratch, chunk.length) !== 0) fail('open_failed')
    }
    const r = x.bl_open(staging, slots, scratch, 1)
    if (r !== 0) fail('open_failed', `engine code ${r}`)
    const handle = new DataView(x.memory.buffer).getBigUint64(scratch, true)
    return new Engine(x, handle, scratch, slots, sha256(wasm).slice(0, 8))
  } catch (e) {
    if (e instanceof EngineError) throw e
    fail('open_failed', String(e))
  }
}

/** A run as the page sees it. model is the manifest entry. */
export function makeStory(engine, model, { prompt_ids, seed, temp_centi, forks = [] }, run, tamper_spec = null) {
  const { abi, engine_id, gguf_sha256, tokenizer_sha256, layers } = engine.info
  const receipt = {
    receipt_version: RECEIPT_VERSION, wasm_abi_version: abi, scoring_mode: SCORE_ALL, model_id: model.model_id, engine_id, gguf_sha256, tokenizer_sha256,
    prompt_ids, seed, temp_centi, forks, gen_ids: run.gen_ids, layers, links: run.links, final: run.final, tamper_spec,
  }
  const words = groupWords(engine.pieces([...prompt_ids, ...run.gen_ids]))
  return { receipt, words, prompt_words: words.filter(w => w.start < prompt_ids.length).length }
}

/**
 * PLAN.md 5.2, in order: the whole of EngineClient.check, on the engine that is loaded (or null). Yields like steps().
 * Returns { verdict, claimed, honest, link }. A trap is not caught here: the caller must drop the instance.
 */
export function* checkSteps(fragment, { engine, manifest, loadedId, selftestOk = true, broken = false, badModel = null }) {
  const out = (verdict, link = null, claimed = null, honest = null) => ({ verdict, claimed, honest, link })
  const refuse = (code, reason) => ({ code, reason, step: null, layer: null, cause: null, comparisons: 0, probes: [] })
  let link
  try { link = decodeFragment(fragment) } catch (e) {
    if (!(e instanceof ReceiptError)) throw e
    return out(e.code === 'unsupported_version' ? refuse('incompatible_engine_version', 'receipt_version') : refuse('malformed_receipt', e.code))
  }
  if (!link) return out(refuse('malformed_receipt', 'not_a_link'))

  // Rows 3, 4, 5 and 7 need only the manifest, so they are answered without a loaded model.
  // Only ABI 1 exists, so a link from another ABI is refused. Replaying one on its old build (PLAN.md 5.2, row 3) also
  // needs a self-test hash per ABI in the manifest.
  const model = manifest.models.find(m => m.model_id === link.model_id) ?? null
  const env = { abi: manifest.abi, scoringMode: manifest.scoring_mode, model, modelOk: true, selftestOk: true, poked: false }
  const early = preflight(link, env)
  if (early) return out(early, link)
  if (badModel === link.model_id) return out(refuse('unsupported_model', 'file_hash'), link)
  if ((!engine && !broken) || (loadedId ?? link.model_id) !== link.model_id) fail('not_loaded')
  Object.assign(env, { selftestOk, poked: broken || engine.poked })
  if (engine) {
    env.modelOk = engine.info.gguf_sha256 === model.sha256 && engine.info.tokenizer_sha256 === model.tokenizer_sha256
    env.abi = engine.info.abi
  }
  env.engineKnown = manifest.known_engines[String(link.wasm_abi_version)]?.includes(link.engine_id) ?? false
  const stop = preflight(link, env)
  if (stop) return out(stop, link)

  const recipe = { prompt_ids: link.prompt_ids, n_gen: link.n_gen, seed: link.seed, temp_centi: link.temp_centi, forks: link.forks }
  let run, free
  try {
    run = yield* engine.steps(recipe, { force: link.gen_ids })
    // The forced run is also the honest story unless the link's words leave the path the engine would take.
    const declared = new Map(link.forks)
    free = run.gen_ids.every((t, i) => t === (declared.get(i) ?? run.picks[i])) ? run : yield* engine.steps(recipe)
  } catch (e) {
    if (!(e instanceof EngineError)) throw e
    return out(judge(link, env, { error: e.code }), link)
  }
  const links = link.kind === 'trace' ? compactLinks(run.links, env.model.layers, link.detail) : null
  const verdict = judge(link, env, { picks: run.picks, links, final: run.final })
  const honest = makeStory(engine, model, recipe, free)
  let claimed = null
  if (link.kind === 'trace') {
    const words = groupWords(engine.pieces([...link.prompt_ids, ...link.gen_ids]))
    const proven = verdict.code === 'verified' // otherwise we do not have the claimed trace, only its 4-byte marks
    claimed = {
      receipt: { ...honest.receipt, engine_id: link.engine_id, gen_ids: link.gen_ids, links: proven ? honest.receipt.links : null, final: proven ? honest.receipt.final : link.final16 },
      words, prompt_words: words.filter(w => w.start < link.prompt_ids.length).length,
    }
  }
  return out(verdict, link, claimed, honest)
}

// ---------- the worker: one job at a time ----------

// A module with one v128 instruction. An engine that validates it can run the SIMD build.
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])

/** IndexedDB holds the model files. Any failure (private windows, full disk) just means no cache. */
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

function serve(scope) {
  let manifest, engine = null, loaded = null, broken = false, badModel = null, job = null
  const builds = new Map() // WASM bytes by address, so that a later load needs no network
  const emit = (event, data) => scope.postMessage({ event, data })
  const drop = () => { try { engine?.dispose() } catch { /* a trapped instance cannot even free */ } engine = null }

  /**
   * Runs a generator, giving the event loop a turn before the first token and then at least every 40 ms, so that
   * 'cancel' gets in and a second job is told 'busy' however fast this one is. return() undoes a flip.
   */
  async function drive(gen, signal, onToken) {
    let turn = -Infinity
    try {
      for (;;) {
        if (performance.now() - turn >= 40) { await new Promise(ok => setTimeout(ok)); turn = performance.now() }
        if (signal.aborted) fail('cancelled')
        const { value, done } = gen.next()
        if (done) return value
        onToken?.(value)
      }
    } finally { gen.return() }
  }
  const tokens = name => ({ index, token, dtMs, allocs }) => emit('token', { job: name, index, text: DEC.decode(engine.pieces([token])[0]), dtMs, allocs })

  async function download(model, signal) {
    const from = new URL(model.url).origin === scope.location.origin ? 'site' : 'network'
    try {
      const response = await fetch(model.url, { signal })
      if (!response.ok) fail('model_fetch', `HTTP ${response.status}`)
      const bytes = new Uint8Array(model.bytes), reader = response.body.getReader()
      let at = 0
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        if (at + value.length > bytes.length) { reader.cancel(); fail('model_hash', 'file is too large') }
        bytes.set(value, at); at += value.length
        emit('progress', { key: model.key, loaded: at, total: model.bytes, from })
      }
      return at === bytes.length ? bytes : bytes.slice(0, at)
    } catch (e) {
      if (signal.aborted) fail('cancelled')
      if (e instanceof EngineError) throw e
      fail('model_fetch', String(e))
    }
  }

  /** The engine for these bytes, or null if they are not the model the manifest names. */
  function openModel(wasm, bytes, model) {
    let candidate
    try { candidate = createEngine({ wasm, gguf: bytes, slots: Math.min(model.ctx, LIMITS.prompt + LIMITS.gen) }) }
    catch (e) { if (e.code === 'wasm_failed') throw e; return { error: e } }
    if (candidate.info.gguf_sha256 === model.sha256 && candidate.info.tokenizer_sha256 === model.tokenizer_sha256) return { engine: candidate }
    candidate.dispose()
    return { error: new EngineError('model_hash') }
  }

  async function load({ key, simd: wanted = 'auto' }, signal) {
    const model = manifest.models.find(m => m.key === key) ?? fail('model_fetch', `unknown model ${key}`)
    // simd: false forces the scalar build. Nothing can force the SIMD build onto a browser that cannot run it.
    const simd = wanted !== false && WebAssembly.validate(SIMD_PROBE), build = manifest.builds.find(b => b.simd === simd && b.abi === manifest.abi)
    let wasm = builds.get(build.url)
    if (!wasm) {
      try {
        const response = await fetch(build.url, { signal })
        if (!response.ok) fail('wasm_failed', `HTTP ${response.status}`)
        wasm = new Uint8Array(await response.arrayBuffer())
      } catch (e) { fail(signal.aborted ? 'cancelled' : 'wasm_failed', String(e)) }
      builds.set(build.url, wasm)
    }

    // The old model goes only once the new bytes are here, so a cancelled or failed download keeps it.
    // It still goes before the new one is opened: two big instances may not fit.
    const release = () => { drop(); loaded = null; broken = false }
    badModel = null
    let opened = null
    const cached = await store('readonly', s => s.get(model.sha256))
    if (signal.aborted) fail('cancelled')
    if (cached) {
      release()
      opened = openModel(wasm, new Uint8Array(cached.bytes), model).engine
      if (opened) emit('progress', { key, loaded: model.bytes, total: model.bytes, from: 'cache' })
      else await store('readwrite', s => s.delete(model.sha256))
    }
    if (!opened) {
      const bytes = await download(model, signal).catch(e => { if (e.code === 'model_hash') badModel = model.model_id; throw e })
      release()
      const result = openModel(wasm, bytes, model)
      if (!result.engine) {
        const digest = await crypto.subtle?.digest('SHA-256', bytes)
        if (result.error.code === 'open_failed' && digest && hex(new Uint8Array(digest)) === model.sha256) throw result.error
        badModel = model.model_id
        fail('model_hash')
      }
      opened = result.engine
      await store('readwrite', s => s.put({ bytes: bytes.buffer, saved: Date.now() }, model.sha256))
    }
    if (signal.aborted) { opened.dispose(); fail('cancelled') }
    engine = opened
    loaded = { model, selftestOk: engine.selftest(model) }
    return { key, model_id: model.model_id, label: model.label, layers: engine.info.layers, ctx: engine.info.ctx, engine_id: engine.info.engine_id, simd, selftest_ok: loaded.selftestOk }
  }

  /** Nothing may be made or sent by an engine that might still hold a flipped bit. */
  function sender(modelId) {
    if (broken) fail('engine_error', 'a flipped bit could not be undone')
    if (!engine || (modelId !== undefined && modelId !== loaded.model.model_id)) fail('not_loaded')
  }
  const recipeOf = r => ({ prompt_ids: r.prompt_ids, n_gen: r.gen_ids.length, seed: r.seed, temp_centi: r.temp_centi, forks: r.forks })

  const jobs = {
    load,
    async story({ text = '', seed = 1, temp_centi = 80, n_gen, forks = [] }, signal) {
      sender()
      const { model } = loaded
      // A chat model has no BOS; its caller writes the chat template, so control tokens in the text are read.
      const prompt_ids = engine.encode(String(text), { bos: model.bos, control: !model.bos })
      const n = n_gen ?? model.story_tokens
      // Forking at a position drops the declared forks at or after it, then adds the new one.
      const kept = forks.reduce((all, [at, token]) => [...all.filter(f => f[0] < at), [at, token]], []).filter(f => f[0] < n)
      const recipe = { prompt_ids, n_gen: n, seed: seed >>> 0, temp_centi: Math.min(Math.max(temp_centi | 0, 0), 1000), forks: kept }
      const run = await drive(engine.steps(recipe), signal, tokens('story'))
      return { ...makeStory(engine, model, recipe, run), telemetry: run.telemetry }
    },
    async forkChoices({ receipt, position }, signal) {
      sender(receipt.model_id)
      return drive(engine.forkSteps(recipeOf(receipt), position), signal)
    },
    async lie({ receipt }, signal) {
      sender(receipt.model_id)
      const recipe = recipeOf(receipt), rngSeed = crypto.getRandomValues(new Uint32Array(1))[0]
      const made = await drive(engine.lieSteps(recipe, { rngSeed }), signal, tokens('lie'))
      const story = { ...makeStory(engine, loaded.model, recipe, made.lie, made.tamper_spec), telemetry: made.lie.telemetry }
      return { story, tamper_spec: made.tamper_spec, draws: made.draws }
    },
    async check({ fragment }, signal) {
      const ctx = { engine, manifest, loadedId: loaded?.model.model_id ?? null, selftestOk: loaded?.selftestOk ?? true, broken, badModel }
      try { return await drive(checkSteps(fragment, ctx), signal, engine && tokens('check')) }
      catch (e) {
        if (e instanceof EngineError) throw e
        drop(); loaded = null // trapped mid-replay: say we cannot judge, never guess
        const link = decodeFragment(fragment)
        return { verdict: judge(link, { abi: link.wasm_abi_version, scoringMode: link.scoring_mode, model: manifest.models.find(m => m.model_id === link.model_id), modelOk: true, selftestOk: true, poked: false }, { error: 'trap' }), claimed: null, honest: null, link }
      }
    },
  }

  const quick = {
    async isCached({ key }) {
      const model = manifest.models.find(m => m.key === key)
      return !!model && (await store('readonly', s => s.count(model.sha256))) > 0
    },
    link({ receipt, short }) {
      sender()
      if (!loaded.selftestOk) fail('engine_error', 'self-test failed')
      try { return short ? { fragment: encodeFork(receipt), detail: null } : encodeTrace(receipt) }
      catch (e) { fail(e.code === 'too_long' ? 'too_long' : 'engine_error', String(e)) }
    },
  }

  scope.onmessage = async ({ data: { id, op, args } }) => {
    if (op === 'init') { manifest = args.manifest; return }
    if (op === 'cancel') { job?.controller.abort(); return }
    let mine = null, end
    try {
      let value
      if (Object.hasOwn(quick, op)) value = await quick[op](args)
      else {
        if (job && !job.controller.signal.aborted) fail('busy')
        // A cancelled job may still be unwinding (and undoing a flip): wait for it, do not refuse.
        const before = job?.done
        mine = job = { controller: new AbortController(), done: new Promise(ok => { end = ok }) }
        await before
        value = await jobs[op](args, mine.controller.signal)
      }
      scope.postMessage({ id, value })
    } catch (e) {
      if (!(e instanceof EngineError)) { drop(); loaded = null } // a WASM trap leaves the instance unusable
      scope.postMessage({ id, error: { code: e instanceof EngineError ? e.code : 'engine_error', message: String(e?.message ?? e) } })
    } finally {
      if (engine?.poked) { drop(); broken = true }
      end?.()
      if (mine && job === mine) job = null
    }
  }
}

// Only as the Worker's own script: another worker that imports createEngine keeps its message handler.
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope && self.location.href === import.meta.url) serve(self)

// ---------- client: for app.js. Every method returns a promise and rejects with EngineError ----------

export class EngineClient {
  #manifestUrl; #worker; #ready = null; #pending = new Map(); #listeners = new Map(); #id = 0

  constructor({ manifestUrl = 'wasm/manifest.json' } = {}) {
    this.#manifestUrl = new URL(manifestUrl, document.baseURI).href
    this.#worker = new Worker(new URL('./worker-engine.js', import.meta.url), { type: 'module' })
    this.#worker.onmessage = ({ data: { id, value, error, event, data } }) => {
      if (event) return this.#listeners.get(event)?.forEach(fn => fn(data))
      const wait = this.#pending.get(id)
      this.#pending.delete(id)
      if (error) wait?.no(new EngineError(error.code, error.message)); else wait?.ok(value)
    }
    this.#worker.onerror = e => this.#abandon('wasm_failed', e.message)
  }

  #abandon(code, detail) {
    for (const wait of this.#pending.values()) wait.no(new EngineError(code, detail))
    this.#pending.clear()
  }

  /** Fetches the manifest once, and sends the worker a copy with absolute addresses: inside a worker, a relative one would resolve against /js/. */
  #start() {
    this.#ready ??= (async () => {
      try {
        const response = await fetch(this.#manifestUrl)
        if (!response.ok) fail('model_fetch', `manifest: HTTP ${response.status}`)
        const manifest = await response.json()
        const absolute = {
          ...manifest,
          builds: manifest.builds.map(b => ({ ...b, url: new URL(b.file, this.#manifestUrl).href })),
          models: manifest.models.map(m => ({ ...m, url: new URL(m.url, document.baseURI).href })),
        }
        this.#worker.postMessage({ op: 'init', args: { manifest: absolute } })
        return manifest
      } catch (e) {
        this.#ready = null
        throw e instanceof EngineError ? e : new EngineError('model_fetch', String(e))
      }
    })()
    return this.#ready
  }

  async #call(op, args) {
    await this.#start()
    return new Promise((ok, no) => {
      const id = ++this.#id
      this.#pending.set(id, { ok, no })
      this.#worker.postMessage({ id, op, args })
    })
  }

  on(type, fn) {
    if (!this.#listeners.has(type)) this.#listeners.set(type, new Set())
    this.#listeners.get(type).add(fn)
    return () => { this.#listeners.get(type).delete(fn) }
  }
  manifest() { return this.#start() }
  isCached(key) { return this.#call('isCached', { key }) }
  /** simd: false forces the scalar build; 'auto' and true use SIMD where the browser can run it. Both write the same bits. */
  load(key, { simd = 'auto' } = {}) { return this.#call('load', { key, simd }) }
  story({ text, seed, temp_centi, n_gen, forks } = {}) { return this.#call('story', { text, seed, temp_centi, n_gen, forks }) }
  forkChoices(story, position) { return this.#call('forkChoices', { receipt: story.receipt, position }) }
  lie(story) { return this.#call('lie', { receipt: story.receipt }) }
  link(story, { short = false } = {}) { return this.#call('link', { receipt: story.receipt, short }) }
  check(fragment) { return this.#call('check', { fragment }) }
  cancel() { this.#ready?.then(() => this.#worker.postMessage({ op: 'cancel' }), () => {}) }
  dispose() {
    this.#worker.terminate()
    this.#abandon('cancelled')
  }
}
