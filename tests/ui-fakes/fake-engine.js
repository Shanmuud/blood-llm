// A stand-in for web/js/worker-engine.js (PLAN.md 5.4), with no model behind it. The UI test serves this file
// at js/worker-engine.js, so the page's own import path is used and './receipt.js' is the real link codec.
// Behaviour is set per page through globalThis.__fake; every call is recorded in globalThis.__calls.
import { decodeFragment, encodeFork, encodeTrace, hex, unhex, ReceiptError } from './receipt.js'

const cfg = globalThis.__fake ?? {}
const calls = globalThis.__calls ??= []
const CHOICES = [' zoo', ' beach', ' shop', ' farm', ' lake', ' forest', ' library']
const AFTER = [' and', ' saw', ' a', ' small', ' red', ' kite', '.', ' It', ' flew', ' high', ' over', ' the', ' trees', '.']
const verdictOf = (code, reason, extra = {}) => ({ code, reason, step: null, layer: null, cause: null, comparisons: 0, probes: [], ...extra })

export class EngineError extends Error {
  constructor(code, message = code) { super(message); this.name = 'EngineError'; this.code = code }
}

export class EngineClient {
  #listeners = { progress: new Set(), token: new Set() }
  #manifestUrl
  #manifest
  #demo
  #loaded = null
  #simd = true
  #cancels = new Set()
  #job = 0

  constructor({ manifestUrl = 'wasm/manifest.json' } = {}) { this.#manifestUrl = manifestUrl; calls.push(['constructor']) }

  on(type, fn) { this.#listeners[type].add(fn); return () => this.#listeners[type].delete(fn) }

  async manifest() {
    return this.#manifest ??= await (await fetch(new URL(this.#manifestUrl, document.baseURI))).json()
  }

  // A plain timer: the real lookup cannot be cancelled either.
  async isCached(key) {
    await this.#held('cache')
    if (cfg.cacheDelay) await new Promise(ok => setTimeout(ok, cfg.cacheDelay))
    return (cfg.cached ?? ['stories260K']).includes(key)
  }

  async load(key, { simd = 'auto' } = {}) {
    calls.push(['load', key])
    calls.push(['simd', simd])
    if (cfg.loadNeverResolves) return new Promise(() => {})
    await this.#held('load')
    if (cfg.loadError) throw new EngineError(cfg.loadError)
    const model = (await this.manifest()).models.find(m => m.key === key)
    for (const part of [0.5, 1]) {
      await this.#wait(cfg.loadDelay ?? 0)
      for (const fn of this.#listeners.progress) fn({ key, loaded: Math.round(model.bytes * part), total: model.bytes, from: 'network' })
    }
    this.#loaded = model
    this.#simd = simd === false ? false : !cfg.noSimd
    return { key, model_id: model.model_id, label: model.label, layers: model.layers, ctx: model.ctx, engine_id: this.#simd ? 'aedfe73d' : '025d550b', simd: this.#simd, selftest_ok: cfg.selftestOk ?? true }
  }

  async story({ text, seed, temp_centi, n_gen, forks = [] }) {
    calls.push(['story', { text, seed, temp_centi, n_gen, forks }])
    this.#fail('story')
    await this.#held('story')
    if (cfg.storyDelay) await this.#wait(cfg.storyDelay)
    const demo = await this.#fixture()
    const prompt_ids = text === demo.recipe.text ? demo.recipe.prompt_ids : [1, ...text.split(/(?=\s)/).map((_, i) => 100 + i)]
    // cfg.scalarDiffers: a scalar build that writes other numbers, which the page must report without accusing.
    const made = await this.#make({ prompt_ids, n_gen, seed, temp_centi, forks, text, odd: !this.#simd && cfg.scalarDiffers })
    this.#tokens('story', made)
    await this.#held('streaming')
    return { ...made, telemetry: this.#telemetry(prompt_ids.length + n_gen) }
  }

  async forkChoices(story, position) {
    calls.push(['forkChoices', position])
    this.#fail('forkChoices')
    await this.#held('forkChoices')
    if (cfg.forkDelay) await this.#wait(cfg.forkDelay)
    return CHOICES.map((word, i) => ({ token: 500 + i, word, p: [0.41, 0.22, 0.14, 0.09, 0.06, 0.04, 0.004][i] }))
  }

  async lie(story) {
    calls.push(['lie'])
    this.#fail('lie')
    const r = story.receipt
    const lied = await this.#make({ ...r, n_gen: r.gen_ids.length, lie: true })
    lied.words = story.words
    // As in a real chain, every link from the flipped one (token 26, L3) onward differs; the final link keeps the
    // flipped run's final hash.
    const width = r.layers + 2, from = 25 * width + 1 + 3, links = lied.receipt.links
    for (let link = from; link < links.length / 32 - 1; link++) if (link % width) links.fill(0xa5, link * 32, link * 32 + 4)
    lied.telemetry = this.#telemetry(r.prompt_ids.length + r.gen_ids.length)
    return { story: lied, tamper_spec: { tensor: 38, layer: 3, at: 937961, flip: 64, step: 25 }, draws: 1 }
  }

  async link(story, { short = false } = {}) {
    calls.push(['link', { short }])
    this.#fail('link')
    await this.#held('link')
    if (cfg.linkDelay) await this.#wait(cfg.linkDelay)
    return short ? { fragment: encodeFork(story.receipt), detail: 0 } : encodeTrace(story.receipt)
  }

  async check(fragment) {
    calls.push(['check'])
    let link
    try { link = decodeFragment(fragment) } catch (error) {
      if (!(error instanceof ReceiptError)) throw error
      const verdict = error.code === 'unsupported_version' ? verdictOf('incompatible_engine_version', 'receipt_version') : verdictOf('malformed_receipt', error.code)
      return { verdict, claimed: null, honest: null, link: null }
    }
    if (cfg.checkError) throw new EngineError(cfg.checkError)
    const job = ++this.#job
    for (let index = 0; index < (cfg.checkTokens ?? 3); index++) {
      await this.#wait(cfg.checkDelay ?? 0)
      for (const fn of this.#listeners.token) fn({ job, index, text: ' word', dtMs: 0.5, allocs: 0 })
    }
    const demo = await this.#fixture()
    const known = (await this.manifest()).models.some(m => m.model_id === link.model_id)
    if (!known) return { verdict: verdictOf('unsupported_model', 'unknown_id'), claimed: null, honest: null, link }
    if (this.#loaded?.model_id !== link.model_id) throw new EngineError('not_loaded')
    const recipe = { prompt_ids: link.prompt_ids, n_gen: link.n_gen, seed: link.seed, temp_centi: link.temp_centi, forks: link.forks }
    const honest = await this.#make(recipe)
    const claimed = link.kind === 'trace' ? await this.#make(recipe) : null
    if (claimed && cfg.claimedDiffers) claimed.words = claimed.words.map((w, i) => i === claimed.words.length - 2 ? { ...w, text: ' pony' } : w)
    const same = honest.receipt.final.startsWith(link.final16)
    const verdict = cfg.verdict
      ?? (same ? verdictOf('verified', claimed ? 'every_step' : 'final_hash')
        : verdictOf('tamper_detected', 'numbers', claimed ? { cause: 'numbers', step: 25, layer: 3, comparisons: 10, probes: demo.verdict.probes } : { cause: 'numbers' }))
    return { verdict, claimed, honest, link }
  }

  cancel() {
    calls.push(['cancel'])
    for (const stop of this.#cancels) stop()
    this.#cancels.clear()
  }

  dispose() { this.cancel() }

  // Half a millisecond a token on the SIMD build, two on the scalar one: a test can see the speed change.
  #telemetry(tokens) {
    const msPerToken = cfg.coarseClock ? 0 : this.#simd ? 0.5 : 2
    return { elapsedMs: tokens * msPerToken, tokPerSec: msPerToken ? 1000 / msPerToken : null, allocsDelta: cfg.allocs ?? 0 }
  }

  #tokens(job, { words }) {
    for (const w of words) for (const fn of this.#listeners.token) fn({ job, index: w.start, text: w.text, dtMs: cfg.coarseClock ? 0 : this.#simd ? 0.5 : 2, allocs: 0 })
  }

  // While cfg.hold names this kind of call, it waits until the test calls globalThis.__release().
  async #held(name) { if (cfg.hold === name) await new Promise(ok => { globalThis.__release = ok }) }

  #fail(method) { const code = cfg.errors?.[method]; if (code) throw new EngineError(code) }

  #wait(ms) {
    return new Promise((ok, no) => {
      const stop = () => { clearTimeout(timer); no(new EngineError('cancelled')) }
      const timer = setTimeout(() => { this.#cancels.delete(stop); ok() }, ms)
      this.#cancels.add(stop)
    })
  }

  async #fixture() {
    return this.#demo ??= await (await fetch(new URL('data/recorded-demo.json', document.baseURI))).json()
  }

  // Words are the recorded round's, so every screen has real text. A fork swaps one word and everything after it.
  async #make({ prompt_ids, n_gen, seed, temp_centi, forks, text, lie = false, odd = false }) {
    const demo = await this.#fixture()
    const isDemo = seed === demo.recipe.seed && n_gen === demo.recipe.n_gen && !forks.length && (text === undefined || text === demo.recipe.text)
    const gen_ids = Array.from({ length: n_gen }, (_, i) => demo.honest.gen_ids[i % demo.honest.gen_ids.length])
    const texts = []
    for (const w of demo.words) for (let i = w.start; i < w.end; i++) texts[i] = i === w.start ? w.text : ''
    const prompt = prompt_ids.join() === demo.recipe.prompt_ids.join() ? demo.words.slice(0, demo.prompt_words).map(w => w.text) : (text ?? 'A friend wrote this').split(/(?=\s)/)
    const all = [...(prompt.length === prompt_ids.length ? prompt : ['', ...prompt]), ...gen_ids.map((_, i) => texts[demo.recipe.prompt_ids.length + i] ?? ' more')]
    if (cfg.promptText) all[1] = cfg.promptText // what a hostile link's prompt would decode to
    let tag = ''
    for (const [at, token] of forks) {
      gen_ids[at] = token
      all[prompt_ids.length + at] = CHOICES[token - 500] ?? ' other'
      for (let i = at + 1; i < n_gen; i++) { gen_ids[i] = 600 + (i - at - 1) % AFTER.length; all[prompt_ids.length + i] = AFTER[(i - at - 1) % AFTER.length] }
      tag += `:${at}=${token}`
    }
    const words = []
    all.forEach((piece, i) => {
      if (!words.length || /^\s/.test(piece) || i === prompt_ids.length) words.push({ start: i, end: i + 1, text: piece })
      else { words.at(-1).end = i + 1; words.at(-1).text += piece }
    })
    const layers = demo.layers, links = new Uint8Array((prompt_ids.length + n_gen) * (layers + 2) * 32)
    const last = isDemo && !odd
      ? unhex(lie ? demo.liar.final : cfg.hashMismatch ? demo.liar.final : demo.honest.final)
      : new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode([seed, n_gen, prompt_ids, tag, lie, ...(odd ? ['odd'] : [])].join('|'))))
    links.set(last, links.length - 32)
    const receipt = {
      receipt_version: 1, wasm_abi_version: 1, scoring_mode: 2, model_id: this.#loaded?.model_id ?? 1, engine_id: this.#simd ? 'aedfe73d' : '025d550b',
      gguf_sha256: '0'.repeat(64), tokenizer_sha256: '0'.repeat(64),
      prompt_ids, seed, temp_centi, forks, gen_ids, layers, links, final: hex(last), tamper_spec: null,
    }
    return { receipt, words, prompt_words: words.filter(w => w.start < prompt_ids.length).length }
  }
}
