// ONE BIT LIAR, the page (PLAN.md 5.5 and 7.3). Every node is built with createElement and filled as text.
// Only a verdict with code 'tamper_detected' is ever worded or coloured as a lie.
// Three workspaces: the X-Ray & Tamper Lab (state 'play', the default), the blind guess, and the verified evals.
import { LIMITS, decodeFragment, compactLinks, fromBase64url, hex } from './receipt.js'

const LIVE = 'Re-run live in your tab ✓'
const RECORDED = 'Recorded round'
const LAB = 'X-ray every token. Flip one bit.'
const QUESTION = 'One of these AIs was tampered with. Tap the liar.'
// A story leaves the lab as a receipt URL that any other browser can check (RIS-32).
const RECEIPT_SCREEN = 'Make a verifiable receipt URL.'
const MAKE_OWN = 'Make your own receipt'
const HONEST_RECEIPT = 'Copy honest receipt (#r=)'
const FLIPPED_RECEIPT = 'Copy flipped receipt (#r=)'
const RECEIPT_NOTE = 'Copy a self-contained #r= URL holding the prompt, the seed and 4 bytes of every layer hash. Open it in Safari, Firefox or on your phone: that browser re-runs the model and checks it gets the exact same bits.'
const COPIED = 'Receipt URL copied.'
const LEDE = 'An entire language model runs bit-for-bit identically inside your browser tab — no server. Flip a single bit in its weights and the story can read word for word the same, while a chained SHA-256 fingerprint of every transformer layer lets binary search catch the exact word and layer that diverged.'
const STEPS = [
  ['01 RUN IN YOUR TAB', 'Freestanding Blood WASM runs the model here with fixed-order maths: 0 FMAs, 0 libm, 0 imports.'],
  ['02 FLIP 1 WEIGHT BIT', 'XOR one bit of one weight in memory. The words often stay identical, while the layer hashes split.'],
  ['03 CATCH IT BY HASH', 'Binary search across the per-layer SHA-256 chain finds the first affected word and layer in about 10 comparisons.'],
]
const PRESETS = [['Story', 'Once upon a time'], ['Adventure', 'Tom went into the forest and'], ['Question', 'Lily asked her mom, "Why is the sky']]
// gzip -9 of the committed engine files, in KB. tests/verify_ui.mjs measures them again.
const GZIPPED_KB = { aedfe73d: '63.7', '025d550b': '63.4' }
const SAME_BUILDS = 'Same final SHA-256 on both builds.'
const OTHER_BUILDS = 'The two builds wrote different numbers here.'
const OFF = "This browser can't run the live parts, so this round stays recorded."
const NO_ROUND = "The recorded round didn't load."
const TAPPABLE = 'Ready. Tap a word to change the story.'
const SENDABLE = 'Ready. Choose which receipt URL to make.'
const TO_START = 'Back to the start'
const FULL = `A link can carry ${LIMITS.forks} swapped words. Pick an earlier word, or make a receipt URL for this one.`
const STARTING = 'Starting the model…'
const HONEST = 'Honest. Your tab got the same numbers at every step.'
const NEUTRAL = 'Something went wrong here. Try again.'
const NO_JUDGE = "We can't judge this link."
const DAMAGED = 'This link is damaged. Ask for it again.'
const PROVES = 'Your tab ran the same model with the same words and compared every number. A match means this exact story came from this exact model. It does not mean the story is true, and it does not say who sent it.'
const ENGINE_ERRORS = {
  bad_text: 'This model only takes plain English letters, numbers and punctuation.',
  no_effect: 'This story is hard to fake. Try another one.',
  too_long: 'That is too long for this model. Try fewer words.',
  busy: 'One thing at a time. Wait a moment and try again.',
  model_fetch: "The model didn't download. Try again.",
  model_hash: "The model didn't download correctly. Try again.",
  cancelled: 'Cancelled.',
}

const problem = error => ENGINE_ERRORS[error?.code] ?? NEUTRAL
const megabytes = bytes => `${Math.round(bytes / 1e6)} MB`
const percent = p => p < 0.005 ? '<1%' : `${Math.round(p * 100)}%`
const textOf = words => words.map(w => w.text).join('')
const bare = text => text.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') || text.trim()
const wordAt = (words, step) => {
  const word = step === null || step === undefined ? undefined : words?.find(w => w.start <= step && step < w.end)
  return word && bare(word.text)
}
const notAVerdict = (code, reason) => ({ code, reason, step: null, layer: null, cause: null, comparisons: 0, probes: [] })

/** The headline for a verdict: PLAN.md table 5.2. Anything unrecognised reads as "can't judge", never as a lie. */
function headlineFor({ code, reason, cause, step }, { words, sameWords }) {
  if (code === 'verified') return HONEST
  if (code === 'tamper_detected') {
    if (cause === 'forced_word' || reason === 'forced_word') {
      const word = wordAt(words, step)
      return word ? `Caught. The AI didn't choose this word: "${word}".` : "Caught. The numbers don't match."
    }
    return sameWords ? 'Same words. Different AI.' : "Caught. The numbers don't match."
  }
  if (code === 'malformed_receipt') return reason === 'trace_contradiction' ? "This link contradicts itself. We can't judge it." : DAMAGED
  if (code === 'incompatible_engine_version') {
    const why = {
      receipt_version: 'This link needs a newer page. Reload and try again.',
      abi: "Made with a different engine version. We can't judge it.",
      scoring_mode: "Made with a different engine version. We can't judge it.",
      selftest: "This browser does the maths differently, so it can't judge.",
      unknown_engine: "Made with an engine we don't know. We can't judge it.",
    }
    return why[reason] ?? NO_JUDGE
  }
  if (code === 'unsupported_model') {
    return { unknown_id: "This link uses a model this page doesn't have.", file_hash: "The model didn't download correctly. Try again." }[reason] ?? NO_JUDGE
  }
  if (code === 'inconclusive' && reason === 'model_fetch') return ENGINE_ERRORS.model_fetch
  return NEUTRAL
}

/** Where it broke. A null layer names only the word; a null step names nothing. */
function whereLine({ step, layer }, words, layers) {
  const word = wordAt(words, step)
  if (!word) return "The numbers don't match."
  return `First word affected: '${word}'` + (layer === null || layer === undefined ? '.' : `, layer ${layer + 1} of ${layers}.`)
}

export function mount(root, { EngineClient, demoUrl = 'data/recorded-demo.json', rng = globalThis.crypto } = {}) {
  const view = root.defaultView
  const byId = id => root.getElementById(id)
  const main = byId('app'), announcer = byId('announce')
  const app = { state: 'play', ready: null }

  // ---- DOM ---------------------------------------------------------------------------------------------------
  function el(tag, props = {}, ...children) {
    const node = root.createElement(tag)
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue
      if (key === 'class') node.className = value
      else if (key === 'text') node.textContent = value
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value)
      else node.setAttribute(key, value === true ? '' : value)
    }
    node.append(...children.filter(child => child !== undefined && child !== null && child !== false))
    return node
  }
  const button = (text, onclick, cls) => el('button', { type: 'button', class: cls, text, onclick })
  const actions = (...children) => el('div', { class: 'actions' }, ...children)
  const panel = (label, ...children) => el('div', { class: 'panel' }, label && el('p', { class: 'chip', text: label }), ...children)
  const announce = text => { announcer.textContent = text }

  // A result that arrives late takes focus only from a visitor still waiting for it: on one of the places given, or
  // nowhere (WebKit drops focus to the body when a button is pressed). Anyone who has moved on keeps their place.
  const stillWaiting = (...places) => !root.activeElement || root.activeElement === root.body || places.some(place => place?.contains(root.activeElement))
  /** Puts a result in its line or box. */
  function settle(box, content, target, from) {
    const waiting = stillWaiting(box, from)
    box.replaceChildren(...content)
    if (waiting) target.focus()
  }
  /** Redraws the screen with a result. A visitor who has moved on stays on the same control, caret and all. */
  function redraw(render, arrive, ...places) {
    const at = root.activeElement ?? root.body, waiting = stillWaiting(...places)
    if (!waiting && !main.contains(at)) return render() // outside the screen: nothing of theirs is replaced
    const alike = () => [...main.querySelectorAll(at.tagName)].filter(n => n.id === at.id && n.textContent === at.textContent && n.dataset.start === at.dataset.start)
    const place = waiting ? -1 : alike().indexOf(at), { selectionStart, selectionEnd } = at
    render()
    const same = alike()[place]
    ;(same ?? arrive()).focus()
    same?.setSelectionRange?.(selectionStart, selectionEnd)
  }
  const headline = () => root.getElementById('headline')

  /** A story as text. render(word, body) may return the node for one word. */
  function story(words, { tag = 'p', cls = 'story', render } = {}) {
    const node = el(tag, { class: cls })
    let atStart = true // the tokenizer puts a space before the first word
    for (const word of words) {
      const lead = word.text.match(/^\s*/)[0], body = word.text.slice(lead.length)
      if (!body) { if (!atStart) node.append(word.text); continue }
      node.append(atStart ? '' : lead, render?.(word, body) ?? el('span', { 'data-start': word.start, text: body }))
      atStart = false
    }
    return node
  }
  const marked = (words, step) => story(words, {
    render: (word, body) => word.start <= step && step < word.end ? el('span', { 'data-start': word.start }, el('mark', { text: body })) : null,
  })

  let turn = 0, painted = false
  /** Replaces the screen and moves focus to its headline, or announces it to a visitor who is elsewhere on the page.
   *  Returns a test for "is this screen still up?". */
  function show(state, title, children, { tone = '', icon, focus = true } = {}) {
    if (owned.size) cancel()
    const mine = ++turn, moving = painted && focus, take = moving && stillWaiting(main) // asked before the screen goes
    app.state = state
    if (state !== 'play') scene = REST // a replay belongs to the lab
    root.body.dataset.state = state
    if (root.body.dataset.tab !== 'evals') setTab(state === 'guess' || state === 'reveal' ? 'guess' : 'lab')
    const heading = el('h1', { id: 'headline', tabindex: '-1' }, icon && el('span', { class: 'icon', 'aria-hidden': 'true', text: icon }), title)
    main.className = tone
    main.replaceChildren(heading, ...children.filter(Boolean))
    if (take) heading.focus()
    else if (moving) announce(title)
    painted = true
    return () => mine === turn
  }

  // ---- engine: one worker, one job at a time -----------------------------------------------------------------
  let engine = null, manifest = null, loaded = null, started = null, chain = Promise.resolve()
  let onToken = null, onProgress = null, cancels = 0
  const queue = job => {
    const born = cancels
    // A job cancelled while still waiting its turn never starts.
    const run = chain.then(() => {
      if (born !== cancels) throw Object.assign(new Error('cancelled'), { code: 'cancelled' })
      return job()
    })
    chain = run.catch(() => {})
    return run
  }
  const startEngine = () => started ??= (async () => {
    const Client = EngineClient ?? (await import('./worker-engine.js')).EngineClient
    engine = new Client()
    engine.on('token', event => { sample(event.dtMs); onToken?.(event) })
    engine.on('progress', event => onProgress?.(event))
    manifest = await engine.manifest()
  })().catch(error => {
    started = null // the next attempt starts over
    throw error
  })
  const modelFor = id => manifest?.models.find(m => m.model_id === id)
  let simdChoice = 'auto' // until the switch in the strip is pressed
  /** Call inside queue(). Loading replaces the model in use. */
  async function use(id) {
    if (loaded?.model_id !== id || (simdChoice !== 'auto' && loaded.simd !== simdChoice)) {
      const before = loaded, born = cancels
      loaded = null
      try {
        loaded = await engine.load(modelFor(id).key, { simd: simdChoice })
      } catch (error) {
        loaded = before // a cancelled or failed download keeps the old model
        throw error
      }
      updateStrip()
      markSaved()
      if (born !== cancels) throw Object.assign(new Error('cancelled'), { code: 'cancelled' })
    }
    if (!loaded.selftest_ok) throw Object.assign(new Error('self-test failed'), { code: 'selftest' })
  }
  /** Call inside queue(). If the worker turns out not to hold the model after all, forget it, so it is loaded again. */
  async function withModel(id, job) {
    await use(id)
    try {
      return await job()
    } catch (error) {
      if (error?.code === 'not_loaded') loaded = null
      throw error
    }
  }

  // Only the takeover and a click that states the size may download. These two keep that promise for the screens.
  /** True when using this model would mean downloading it. The 1 MB model is part of the page. */
  const absent = async model => loaded?.model_id !== model.model_id && model.model_id !== 1 && !(await engine.isCached(model.key))
  /** Puts the one button that states the size in a screen's own line. Nothing starts until it is pressed. */
  function needsClick(slot, id, go, from, ...more) {
    const size = megabytes(modelFor(id).bytes), text = `This story needs a ${size} model`
    const get = button(`Download ${size}`, go)
    settle(slot, [el('span', { text }), ' ', get, ' ', ...more], get, from)
    slot.scrollIntoView({ block: 'nearest' })
    announce(text)
  }
  /** What a job on model `id` is doing: names the size while it is being loaded, and follows the download. */
  function progressNote(id, doing) {
    const note = el('span', { text: loaded?.model_id === id ? doing : `Getting the ${megabytes(modelFor(id).bytes)} model…` })
    const report = ({ loaded: done, total }) => { note.textContent = done < total ? `Getting the model: ${megabytes(done)} of ${megabytes(total)}` : doing }
    onProgress = report
    return { note, finished: () => { if (onProgress === report) onProgress = null } } // a newer job's handler is not ours to clear
  }
  // Jobs a screen started, not yet settled. The takeover is not one: it belongs to the whole visit.
  const owned = new Set()
  const cancel = () => {
    cancels++
    owned.clear()
    engine?.cancel()
  }
  /** queue() for a screen's own job: leaving that screen cancels it, so nothing runs where it cannot be seen. */
  const task = job => {
    const mine = {}
    owned.add(mine)
    return queue(job).finally(() => owned.delete(mine))
  }

  // ---- the telemetry strip: live numbers from the engine, and nothing it did not measure ------------------------
  const recent = [] // milliseconds of the latest tokens, for the sparkline
  function speed(tokPerSec) {
    // A coarse clock can read nothing. The last figure may belong to another run or build, so show a dash.
    const ms = 1000 / tokPerSec
    byId('t-toks').textContent = `${tokPerSec ? Math.round(tokPerSec).toLocaleString('en-US') : '—'} tok/s`
    byId('t-ms').textContent = `${tokPerSec ? ms.toFixed(ms < 10 ? 2 : 1) : '—'} ms/tok`
  }
  function sample(dtMs) {
    if (dtMs === undefined) return
    recent.push(dtMs)
    if (recent.length > 96) recent.shift()
    const sum = recent.reduce((a, b) => a + b, 0)
    speed(sum && recent.length * 1000 / sum)
    const canvas = byId('spark'), pen = canvas.getContext('2d'), top = Math.max(...recent) || 1
    pen.clearRect(0, 0, canvas.width, canvas.height)
    pen.strokeStyle = view.getComputedStyle(root.documentElement).getPropertyValue('--ink').trim()
    pen.beginPath()
    recent.forEach((ms, i) => pen.lineTo(canvas.width - recent.length + i + 0.5, canvas.height - 1.5 - ms / top * (canvas.height - 3)))
    pen.stroke()
  }
  /** What one run measured. The allocations are per answer token, as the engine counted them. */
  function record({ telemetry, receipt } = {}) {
    if (!telemetry) return
    speed(telemetry.tokPerSec)
    const each = telemetry.allocsDelta / receipt.gen_ids.length
    byId('t-allocs').textContent = `${Number(each.toFixed(2))} heap allocs/tok`
  }
  function updateStrip() {
    const id = loaded?.engine_id ?? demo?.honest.engine_id
    byId('t-engine').textContent = id ?? '—'
    byId('t-size').textContent = `${GZIPPED_KB[id] ?? '—'} KB gz`
    const simd = byId('simd')
    if (loaded) simd.textContent = `SIMD128: ${loaded.simd ? 'ON' : 'OFF'}`
    // A browser that was given the scalar build has no SIMD to switch to.
    simd.disabled = !loaded?.selftest_ok || live.status !== 'ok' || (!loaded.simd && simdChoice === 'auto')
  }
  const saved = new Set() // keys of the models this browser already holds
  async function markSaved() {
    for (const model of manifest.models) if (await engine.isCached(model.key).catch(() => false)) saved.add(model.key)
    for (const b of main.querySelectorAll('.models button')) b.toggleAttribute('data-cached', saved.has(b.dataset.key))
  }

  // ---- the recorded round, and the takeover that re-runs it live ----------------------------------------------
  let demo = null, demoRequest = null
  const getDemo = () => demoRequest ??= fetch(new URL(demoUrl, root.baseURI)).then(async response => {
    if (!response.ok) throw new Error(`recorded round: ${response.status}`)
    return demo = await response.json()
  }).catch(error => {
    demoRequest = null // the next attempt asks again
    throw error
  })

  const live = { status: 'pending', story: null, run: null }
  function takeover() {
    return live.run ??= (async function replayRecording() {
      live.status = 'pending'
      try {
        await getDemo()
        await startEngine()
        const recipe = demo.recipe
        const replay = await queue(async () => {
          await use(demo.model_id)
          return engine.story({ text: recipe.text, seed: recipe.seed, temp_centi: recipe.temp_centi, n_gen: recipe.n_gen, forks: recipe.forks })
        })
        if (replay.receipt.final !== demo.honest.final) throw new Error('the live run differs from the recording')
        Object.assign(live, { status: 'ok', story: replay })
        record(replay)
      } catch (error) {
        if (error?.code === 'cancelled') { live.run = null; return takeover() }
        // Without the recorded round nothing was learned about this browser: leave the takeover to be run again.
        live.status = demo ? 'off' : 'lost'
        if (!demo) live.run = null
      }
      // Only the label changes: nothing moves and nothing reloads.
      updateStrip()
      const label = byId('label'), note = byId('live-note')
      if (label && live.status === 'ok') { label.textContent = LIVE; announce(LIVE) }
      if (note) note.hidden = live.status !== 'off'
    })()
  }

  // ---- 1. guess -----------------------------------------------------------------------------------------------
  let liarSide = null
  function guessScreen() {
    liarSide ??= rng.getRandomValues(new Uint8Array(1))[0] & 1
    const card = side => el('button', { type: 'button', class: 'card', 'data-card': side, onclick: () => revealScreen(side) },
      el('span', { class: 'card-name', text: side ? 'Story B' : 'Story A' }),
      story(demo.words, { tag: 'span' }))
    show('guess', QUESTION, [
      el('div', { class: 'cards' }, card(0), card(1)),
      el('p', { id: 'live-note', class: 'muted', hidden: live.status !== 'off', text: OFF }),
    ])
  }

  // ---- 2. reveal: the recorded binary search, probe by probe --------------------------------------------------
  const wordNodes = (container, words) => [...container.querySelectorAll('[data-start]')].map(node => ({ node, ...words.find(w => w.start === Number(node.dataset.start)) }))
  /** Lights the words one probe of the search covers. width: links per token. null clears the beam. */
  function paintProbe(spans, probe, width) {
    const step = link => Math.floor(link / width)
    for (const { node, start, end } of spans) {
      node.classList.remove('beam', 'beam-mid', 'dimmed')
      if (!probe) continue
      if (start <= step(probe.hi) && step(probe.lo) < end) node.classList.add('beam', ...(start <= step(probe.mid) && step(probe.mid) < end ? ['beam-mid'] : []))
      else node.classList.add('dimmed')
    }
  }
  function revealScreen(picked) {
    const verdict = demo.verdict, accused = verdict.code === 'tamper_detected'
    const words = story(demo.words), result = el('div', { id: 'result' })
    const title = headlineFor(verdict, { words: demo.words, sameWords: true })
    const current = show('reveal', title, [panel("The tampered AI's story", words), result], { tone: accused ? 'lie' : '' })
    const spans = wordNodes(words, demo.words)
    const width = demo.layers + 1 // links per step in the recorded trace

    function finish() {
      paintProbe(spans, null)
      for (const { node, start, end } of spans) {
        if (accused && start <= verdict.step && verdict.step < end) node.replaceChildren(el('mark', { text: node.textContent }))
      }
      const lines = [
        whereLine(verdict, demo.words, demo.layers),
        `Found in ${verdict.comparisons} comparisons.`,
        picked === liarSide ? 'You tapped the tampered one. Good eye.' : 'You tapped the honest one. The other was tampered with.',
      ]
      result.append(...lines.map(text => el('p', { text })), actions(button('Now make your own', () => playScreen(), 'primary')))
      announce([title, ...lines].join(' '))
    }

    function beam(i) {
      if (!current()) return
      if (i === verdict.probes.length) return finish()
      paintProbe(spans, verdict.probes[i], width)
      view.setTimeout(beam, 250, i + 1)
    }

    if (view.matchMedia('(prefers-reduced-motion: reduce)').matches) finish()
    else beam(0)
  }

  // ---- 3. the lab: the honest engine beside the 1-bit flipped one, their hashes, and the controls below ----------
  let play = null, draft = '', seedDraft = '', tempDraft = '0.8'
  let picked = null // { which: 'story' | 'fork', step }: the token whose hashes both cards show

  const liveRound = () => {
    const { text, seed, temp_centi, n_gen } = demo.recipe
    return { story: live.story, text, seed, temp_centi, n_gen, modelId: demo.model_id, fork: null, flip: null }
  }
  const current = () => play && (play.fork ?? play.story)
  const idsOf = receipt => [...receipt.prompt_ids, ...receipt.gen_ids]
  const reduced = () => view.matchMedia('(prefers-reduced-motion: reduce)').matches

  /** The hashes of one honest story: the recording until the takeover, then the run that was asked for. */
  function traceOf(which) {
    if (!play) return { links: fromBase64url(demo.honest.links), layers: demo.layers, final: demo.honest.final, words: demo.words }
    const source = which === 'fork' && play.fork ? play.fork : play.story
    const { links, layers, final } = source.receipt
    return { links: compactLinks(links, layers, 1), layers, final, words: source.words }
  }

  // ---- the stealth duel: what the two cards compare, and the scene being played over them ------------------------
  let recordedDuel = null
  /** The flip on screen, or the recorded one while the honest card shows the recorded story. null: nothing flipped. */
  function comparison() {
    const found = play?.flip
    if (found) {
      const { layers } = found.lied.receipt
      const side = (made, words) => ({ links: compactLinks(made.receipt.links, layers, 1), final: made.receipt.final, ids: idsOf(made.receipt), words })
      return found.duel ??= {
        key: found, layers, which: found.source === play.fork ? 'fork' : 'story', spec: found.spec, verdict: found.verdict,
        width: found.link?.detail ? layers + 1 : 1, // links per token in the search's probes
        honest: side(found.source, found.source.words), flipped: side(found.lied, found.lied.words ?? found.source.words),
      }
    }
    if (play && (play.flipping || play.fork || play.story.receipt.final !== demo.honest.final)) return null
    const side = ({ links, final, gen_ids }) => ({ links: fromBase64url(links), final, ids: [...demo.recipe.prompt_ids, ...gen_ids], words: demo.words })
    return recordedDuel ??= { key: 'recorded', recorded: true, layers: demo.layers, which: 'story', spec: demo.tamper_spec, verdict: demo.verdict,
      width: demo.layers + 1, honest: side(demo.honest), flipped: side(demo.liar) }
  }
  const finished = duel => duel.recorded || duel.key.done
  const accuses = duel => duel.verdict.code === 'tamper_detected'

  // A replay or a search being played: written, how many tokens both stories show so far; probe, the probe being read.
  const REST = { key: null, written: null, probe: null, replay: false }
  let scene = REST, replays = 0
  const atRest = () => scene.written === null && scene.probe === null
  function stopScene() {
    replays++
    if (atRest()) return
    scene = REST
    renderDuel()
  }

  /** The token both cards show: the one being written, the one tapped, the first one affected, or the last one. */
  function shownStep(duel, steps) {
    if (scene.written !== null) return Math.max(scene.written - 1, 0)
    if (picked) return picked.step
    if (duel && finished(duel) && accuses(duel) && duel.verdict.step !== null) return duel.verdict.step
    return steps - 1
  }
  /** The link the search is reading, counted in L0 … OUT links (a short link's probes are whole tokens). */
  const probeLink = duel => {
    const { mid } = duel.verdict.probes[scene.probe]
    return duel.width > 1 ? mid : mid * (duel.layers + 1) + duel.layers
  }

  /** L0 to L{n-1} and OUT for one token on both cards: the first 4 bytes of each SHA-256. */
  function renderMatrices() {
    const box = byId('matrix')
    if (!box) return
    const duel = comparison()
    const which = picked?.which ?? duel?.which ?? (play?.fork ? 'fork' : 'story')
    const trace = picked || !duel ? traceOf(which) : { ...duel.honest, layers: duel.layers }
    const width = trace.layers + 1, steps = trace.links.length / 4 / width
    const probe = duel && scene.probe !== null ? probeLink(duel) : null
    const step = Math.min(probe !== null ? Math.floor(probe / width) : shownStep(duel, steps), steps - 1)
    const at = (links, k) => hex(links.subarray((step * width + k) * 4, (step * width + k + 1) * 4))
    const word = wordAt(trace.words, step)
    box.replaceChildren(
      el('h3', { text: 'Layer SHA-256' }),
      el('p', { class: 'muted', text: `Token ${step + 1} of ${steps}${word ? `: '${word}'` : ''}${which === 'fork' && play?.fork ? ' · ⑂ your version' : ''}` }),
      el('dl', { class: 'hashes' }, ...Array.from({ length: width }, (_, k) => el('div', { class: `cell${probe !== null && k === probe % width ? ' beam-mid' : ''}` },
        el('dt', { text: k === trace.layers ? 'OUT' : `L${k}` }), el('dd', { text: at(trace.links, k) })))),
      el('p', { class: 'muted', text: 'FINAL SHA-256' }),
      el('code', { class: 'final', text: trace.final }),
    )
    renderFlipMatrix(duel, step, probe)
  }

  /** The flipped engine's hashes for the same token, each held against the honest one beside it. The first link that
   *  differs is stamped only under a tamper_detected verdict, and only once it has been reached. */
  function renderFlipMatrix(duel, step, probe) {
    const box = byId('flip-matrix')
    if (!box) return
    const width = duel.layers + 1, steps = duel.flipped.links.length / 4 / width, s = Math.min(step, steps - 1)
    const v = duel.verdict, accused = accuses(duel)
    const snapped = accused && v.step !== null && v.layer !== null && s === v.step && scene.probe === null && (scene.written !== null || finished(duel))
    const at = (links, k) => hex(links.subarray((s * width + k) * 4, (s * width + k + 1) * 4))
    const cells = Array.from({ length: width }, (_, k) => {
      const mine = at(duel.flipped.links, k), theirs = at(duel.honest.links, k), stamp = snapped && k === v.layer, same = mine === theirs
      return el('div', { class: `cell ${stamp ? 'stamp' : same ? 'match' : 'diff'}${probe !== null && k === probe % width ? ' beam-mid' : ''}` },
        el('dt', { text: k === duel.layers ? 'OUT' : `L${k}` }),
        el('dd', {}, mine, el('small', { text: stamp ? 'DIVERGED' : same ? '✓ same' : '≠ differs' }), stamp && !same && el('small', { text: `was ${theirs}` })))
    })
    const word = wordAt(duel.flipped.words, s), split = duel.flipped.final !== duel.honest.final
    box.className = accused ? 'matrix lie' : 'matrix'
    box.replaceChildren(
      el('h3', { text: 'Layer SHA-256' }),
      el('p', { class: 'muted', text: `Token ${s + 1} of ${steps}${word ? `: '${word}'` : ''}` }),
      el('dl', { class: 'hashes' }, ...cells),
      el('p', { class: 'muted', text: `FINAL SHA-256 · ${split ? '≠ split from the honest engine' : '✓ same'}` }),
      el('code', { class: 'final', text: duel.flipped.final }),
    )
  }

  /** Draws the flipped card, the badge and both matrices, and paints the words of both stories, as the scene says. */
  function renderDuel() {
    const card = byId('flipped')
    if (!card) return
    const duel = comparison()
    if (scene.key !== (duel?.key ?? null)) scene = REST // a scene belongs to the comparison it was started on
    const rest = atRest(), badge = byId('duel-badge'), where = byId('duel-where')
    byId('replay').disabled = !duel || !finished(duel)
    const head = el('h2', { id: 'flipped-title', text: '1-bit flipped engine' })
    if (!duel) {
      const waiting = play?.flipping ? 'The flipped engine is re-running this story…' : 'No bit is flipped in this story yet. Press "Flip a new 1-bit weight".'
      card.replaceChildren(head, el('p', { class: 'muted', text: waiting }))
      badge.textContent = where.textContent = ''
    } else {
      const { spec, verdict: v } = duel, accused = accuses(duel)
      const stampAt = accused && rest && finished(duel) && v.step !== null ? v.step : null
      const words = story(duel.flipped.words, { render: (word, body) => el('span', {
        'data-start': word.start, class: stampAt !== null && word.start <= stampAt && stampAt < word.end ? 'stamp' : undefined, text: body }) })
      const mask = spec.flip.toString(16).padStart(2, '0')
      card.replaceChildren(head,
        el('p', { class: 'coords', text: `1 bit XORed in memory: tensor ${spec.tensor} · L${spec.layer} · byte ${spec.at} · mask 0x${mask} (layer ${spec.layer + 1} of ${duel.layers})${duel.recorded ? ', recorded round' : duel.which === 'fork' ? ', in a copy of ⑂ your version' : ''}` }),
        words, el('div', { id: 'flip-matrix', class: 'matrix', role: 'group', 'aria-label': 'Layer hashes, flipped engine' }))
      const total = duel.honest.ids.length, same = duel.honest.ids.filter((id, i) => id === duel.flipped.ids[i]).length
      const to = duel.which === 'fork' ? ' FROM ⑂ YOUR VERSION' : ''
      badge.textContent = same === total && duel.flipped.ids.length === total
        ? `IDENTICAL ${to ? 'TO ⑂ YOUR VERSION' : 'TEXT'} · ${total}/${total} TOKENS` : `TEXT DIVERGED${to} · ${same}/${total} TOKENS MATCH`
      where.textContent = duel.recorded && rest && accused
        ? `Recorded round · ${whereLine(v, duel.flipped.words, duel.layers).replace(/\.$/, '')}${v.comparisons ? ` · Found in ${v.comparisons} comparisons.` : ''}` : ''
    }
    renderMatrices()
    paintDuel(duel)
  }

  /** Writes, beams and dims the words of both stories. */
  function paintDuel(duel) {
    for (const node of main.querySelectorAll('.story .ahead, .story .beam, .story .dimmed')) node.classList.remove('ahead', 'beam', 'beam-mid', 'dimmed')
    if (!duel || atRest()) return
    const probe = scene.probe === null ? null : duel.verdict.probes[scene.probe]
    const stories = [[main.querySelector(duel.which === 'fork' ? '#fork .story' : '#first .story'), duel.honest.words], [main.querySelector('#flipped .story'), duel.flipped.words]]
    for (const [node, words] of stories) {
      if (!node) continue
      const spans = wordNodes(node, words)
      paintProbe(spans, probe, duel.width)
      if (scene.written !== null) for (const span of spans) span.node.classList.toggle('ahead', span.start >= scene.written)
    }
  }

  /** Plays the comparison again: both stories written token by token in lockstep, the first diverged layer snapping
   *  as its token is written, then the search's own probes. All at once with reduced motion. */
  function replay() {
    const duel = comparison()
    if (!duel || !finished(duel)) return
    stopScene()
    closeChoices(byId('replay'))
    if (root.activeElement === root.body) byId('replay').focus() // WebKit drops focus to the body when a button is pressed
    picked = null
    const mine = replays, v = duel.verdict, steps = duel.honest.ids.length, accused = accuses(duel)
    const done = () => {
      scene = REST
      renderDuel()
      const sameWords = textOf(duel.flipped.words) === textOf(duel.honest.words)
      const lines = accused ? [whereLine(v, duel.flipped.words, duel.layers), ...(v.comparisons ? [`Found in ${v.comparisons} comparisons.`] : [])] : []
      announce([headlineFor(v, { words: duel.flipped.words, sameWords }), ...lines].join(' '))
    }
    // Still the replay the visitor asked for, on the screen it was asked on?
    const still = () => {
      if (mine !== replays || scene.key !== duel.key) return false
      if (byId('flipped')) return true
      scene = REST
      return false
    }
    const write = n => {
      if (!still()) return
      scene = { ...scene, written: n }
      renderDuel()
      if (n < steps) view.setTimeout(write, accused && n - 1 === v.step ? 900 : 45, n + 1)
      else if (accused && v.probes.length) probe(0)
      else done()
    }
    const probe = i => {
      if (!still()) return
      if (i === v.probes.length) return done()
      scene = { ...scene, written: null, probe: i }
      renderDuel()
      view.setTimeout(probe, 250, i + 1)
    }
    if (reduced()) return done()
    scene = { key: duel.key, written: 0, probe: null, replay: true }
    write(1)
  }

  /** Shows one token's hashes on both cards. A word that holds the first affected token shows that token. */
  function pick(which, word, node) {
    for (const other of main.querySelectorAll('.word[data-picked]')) delete other.dataset.picked
    node.dataset.picked = ''
    const duel = comparison(), v = duel?.verdict
    const onIt = duel && finished(duel) && accuses(duel) && duel.which === which && v.step !== null && word.start <= v.step && v.step < word.end
    picked = { which, step: onIt ? v.step : word.start }
    if (scene.replay) stopScene()
    renderDuel()
  }

  /** Drops the screen's running job before a new one: its lines are cleared and its result will be ignored. */
  function supersede() {
    requests++
    writing = false
    onProgress = null
    onToken = null
    if (owned.size) cancel()
    for (const line of [...main.querySelectorAll('#own-status, #model-status, #flip-status, #dare-status, #stream'), byId('simd-status')]) line.replaceChildren()
    for (const b of main.querySelectorAll('.pair button')) b.disabled = false
    byId('matrix')?.classList.remove('pulsing')
    if (play?.flipping) { // the flip on its way is dropped with it
      play.flipping = false
      renderDuel()
    }
  }
  /** Returns a test for "is this still the job the visitor is waiting for, on this screen?". */
  const latestJob = () => {
    const mine = turn, request = requests
    return () => request === requests && mine === turn
  }

  function promptPanel(off) {
    if (off) return el('section', { class: 'panel' }, el('p', { class: 'muted', text: OFF }), actions(button(TO_START, () => guessScreen())))
    const waiting = !play
    const field = (id, value, keep, props) => {
      const input = el('input', { id, type: 'text', autocomplete: 'off', disabled: waiting, oninput: event => keep(event.target.value), ...props })
      input.value = value
      return input
    }
    const ownStatus = el('p', { id: 'own-status' }, waiting && el('span', { class: 'muted', text: STARTING }))
    const input = field('own-text', draft, value => { draft = value }, { maxlength: 300, placeholder: 'Once upon a time' })
    const run = (text, origin) => newStory(text, play.modelId, ownStatus, origin)
    const form = el('form', { class: 'own', onsubmit: event => {
      event.preventDefault()
      run(input.value.trim() ? input.value : 'Once upon a time', event.submitter) // an empty box runs its placeholder
    } }, el('label', { for: 'own-text', text: 'Your prompt' }), input, el('button', { type: 'submit', class: 'primary', disabled: waiting, text: 'Run' }))
    const presets = el('div', { class: 'presets' }, ...PRESETS.map(([name, text]) => el('button', { type: 'button', disabled: waiting, text: name,
      onclick: event => { draft = input.value = text; run(text, event.currentTarget) } })))
    const knobs = el('div', { class: 'knobs' },
      el('div', {}, el('label', { for: 'seed', text: 'Seed' }), field('seed', seedDraft, value => { seedDraft = value }, { inputmode: 'numeric', placeholder: 'random' })),
      el('div', {}, el('label', { for: 'temp', text: 'Temperature' }), field('temp', tempDraft, value => { tempDraft = value }, { inputmode: 'decimal', placeholder: '0.8' })))
    return el('section', { class: 'panel', id: 'controls' }, el('h2', { text: 'Prompt, model and sampling' }), form, presets, knobs, ownStatus, el('p', { id: 'stream' }))
  }

  function modelRow() {
    const status = el('p', { id: 'model-status' })
    const models = actions(...manifest.models.map(model => el('button', {
      type: 'button', 'data-key': model.key, 'data-cached': saved.has(model.key), disabled: !play, 'aria-pressed': String(model.model_id === (play?.modelId ?? demo.model_id)),
      text: `${model.label} · ${megabytes(model.bytes)}`,
      onclick: event => {
        if (model.model_id !== play.modelId) newStory(draft.trim() ? draft : 'Once upon a time', model.model_id, status, event.currentTarget, true)
        else if (writing) { // back to the model in use: drop the one on its way
          if (root.activeElement === root.body) event.currentTarget.focus() // WebKit
          supersede()
          announce('Cancelled.')
        }
      },
    })))
    models.classList.add('models')
    return [models, status]
  }

  function playScreen({ focus = true, defer = false } = {}) {
    if (!play && live.status === 'ok') play = liveRound()
    const off = !play && live.status === 'off'
    const recorded = { words: demo.words, receipt: { prompt_ids: demo.recipe.prompt_ids } }

    // What this is, in three steps, above the duel that shows it.
    const hero = el('div', { class: 'hero' }, el('p', { class: 'lede', text: LEDE }),
      el('ol', { class: 'steps' }, ...STEPS.map(([name, text]) => el('li', {}, el('strong', { text: name }), ' ', el('span', { text })))))

    const first = el('section', { class: 'panel duel-card honest', id: 'first', 'aria-labelledby': 'first-title' },
      el('h2', { id: 'first-title', text: 'Honest engine' }),
      el('p', { class: 'muted', text: 'Unmodified model weights. Tap any underlined word to inspect its top-8 alternatives and fork the story there.' }))
    first.append(tappable(play?.story ?? recorded, first, null, 'story'), el('div', { id: 'matrix', class: 'matrix', role: 'group', 'aria-label': 'Layer hashes, honest engine' }))
    const flipped = el('section', { class: 'panel duel-card flipped', id: 'flipped', 'aria-labelledby': 'flipped-title' })
    const flipResult = el('div', { id: 'flip-result' })
    const bar = el('div', { class: 'duel-bar' },
      el('div', { class: 'actions' },
        el('button', { type: 'button', id: 'replay', class: 'crimson', text: 'Replay stealth corruption', onclick: () => replay() }),
        el('button', { type: 'button', id: 'flip', disabled: !play, text: 'Flip a new 1-bit weight', onclick: event => flip(event.currentTarget) })),
      el('div', { class: 'duel-status' }, el('p', { id: 'duel-badge', class: 'chip' }), el('p', { id: 'duel-where' })),
      el('p', { id: 'flip-status' }),
      flipResult)
    const duel = el('section', { id: 'duel', class: 'duel', 'aria-label': 'The honest engine and the 1-bit flipped engine, side by side' },
      bar, el('div', { class: 'duel-cards' }, first, flipped))
    if (play?.fork) {
      const second = el('section', { class: 'panel', id: 'fork' },
        el('h2', { id: 'fork-title', class: 'fork-title', tabindex: '-1', text: '⑂ Your version' }),
        el('p', { class: 'muted', text: 'New words are blue and underlined. The honest engine above keeps the first story.' }))
      second.append(tappable(play.fork, second, play.story.receipt.prompt_ids.length + play.fork.receipt.forks[0][0], 'fork'))
      duel.append(second)
    }

    const controls = promptPanel(off)
    if (!off && manifest) controls.append(el('h3', { text: 'Model' }), ...modelRow())
    const receipts = !off && el('section', { class: 'panel', id: 'dare' }, el('h2', { text: 'Verifiable receipt URL' }), el('p', { class: 'muted', text: RECEIPT_NOTE }), ...darePanel(current()))
    const lower = el('div', { class: 'lower' }, controls, receipts)

    const shown = show('play', LAB, [hero, duel, lower], { focus })
    // The first paint is the honest story, so it can be tapped at once; the flipped card follows a frame later.
    const nextFrame = () => new Promise(ok => view.requestAnimationFrame(() => view.setTimeout(ok)))
    if (defer) nextFrame().then(() => { if (shown()) renderDuel() })
    else renderDuel()
    if (play?.flip?.done) fillFlip(play.flip, flipResult)
    if (!play && !off) {
      const begin = defer ? nextFrame().then(takeover) : takeover()
      begin.then(() => {
        if (!shown() || play || live.status === 'pending') return
        const redrawn = () => playScreen({ focus: false })
        if (root.activeElement === root.body) redrawn() // nothing to keep, and nothing to take
        else redraw(redrawn, headline, headline())
        if (focus) announce(live.status === 'ok' ? TAPPABLE : OFF)
      })
    }
  }

  /** The story with every answer word as a button. forkAt: where this version left the first one, or null. */
  function tappable(source, section, forkAt, which) {
    const promptLen = source.receipt.prompt_ids.length
    return story(source.words, {
      cls: 'story tappable',
      render: (word, body) => {
        const tone = forkAt === null ? '' : word.start < forkAt ? 'shared' : word.start === forkAt ? 'new first-new' : 'new'
        if (word.start < promptLen) return el('span', { 'data-start': word.start, class: tone, text: body })
        return el('button', { type: 'button', class: ['word', tone].filter(Boolean).join(' '), 'data-start': word.start, 'aria-expanded': play ? 'false' : undefined, text: body,
          'data-picked': picked?.which === which && word.start <= picked.step && picked.step < word.end,
          onclick: event => {
            pick(which, word, event.currentTarget)
            if (play) openChoices(source, word, event.currentTarget, section)
          } })
      },
    })
  }

  let choosing = 0
  /** next: where focus goes if it was inside the closing choices (WebKit does not focus a clicked button). */
  function closeChoices(next) {
    const box = root.getElementById('choices'), held = box?.contains(root.activeElement)
    box?.remove()
    if (held) next?.focus()
    for (const word of main.querySelectorAll('.word[aria-expanded="true"]')) word.setAttribute('aria-expanded', 'false')
  }
  async function openChoices(source, word, origin, section, sized = false) {
    const mine = ++choosing, name = bare(word.text), position = word.start - source.receipt.prompt_ids.length
    const close = () => {
      choosing++
      root.getElementById('choices')?.remove()
      origin.setAttribute('aria-expanded', 'false')
      origin.focus()
    }
    closeChoices(origin)
    origin.setAttribute('aria-expanded', 'true')
    const box = el('div', { id: 'choices', class: 'choices panel', role: 'group', 'aria-label': `Other words for ${name}` }, el('p', { text: `Finding other words for '${name}'…` }))
    section.querySelector('.story').after(box) // right under the words, above the hashes
    // Never queue behind a story on its way: it would be a silent wait, and its answer would be about the old story.
    if (writing) {
      const wait = 'Your new story is on its way. Wait for it, or cancel it first.'
      const done = button('Close', close)
      box.replaceChildren(el('p', { text: wait }), actions(done))
      announce(wait)
      done.focus()
      return
    }
    if (owned.size) supersede() // a version still growing is dropped for this newer tap
    // A link with more swaps than this would not open, so the next one is not offered.
    if (source.receipt.forks.filter(([at]) => at < position).length >= LIMITS.forks) {
      const done = button('Close', close)
      settle(box, [el('p', { text: FULL }), actions(done)], done, origin)
      announce(FULL)
      return
    }
    const id = source.receipt.model_id, stale = () => mine !== choosing || !box.isConnected
    if (!sized && await absent(modelFor(id))) {
      if (!stale()) needsClick(box, id, () => openChoices(source, word, origin, section, true), origin, button('Close', close))
      return
    }
    if (stale()) return
    const progress = progressNote(id, `Finding other words for '${name}'…`)
    const stop = button('Cancel', cancel)
    settle(box, [progress.note, ' ', stop], stop, origin)
    announce(progress.note.textContent)
    let choices
    try {
      choices = await task(() => withModel(id, () => engine.forkChoices(source, position)))
    } catch (error) {
      if (stale()) return
      const done = button('Close', close)
      settle(box, [el('p', { text: problem(error) }), actions(done)], done)
      announce(problem(error))
      return
    } finally {
      progress.finished()
    }
    if (stale()) return
    const options = choices.slice(0, 8).map(choice => el('button', { type: 'button', class: 'choice', onclick: () => fork(source, position, choice, box, close) },
      el('span', { class: 'choice-word', text: choice.word.trim() }), ' ', el('span', { class: 'choice-p', text: percent(choice.p) }),
      el('progress', { max: 1, value: choice.p, 'aria-hidden': 'true' })))
    const intro = options.length ? `Instead of '${name}':` : 'No other word fits here. Try another one.'
    const shut = button('Close', close)
    settle(box, [el('p', { text: intro }), actions(...options, shut)], options[0] ?? shut)
    announce(intro)
  }

  async function fork(source, position, choice, box, close, sized = false) {
    const forks = [...source.receipt.forks.filter(([at]) => at < position), [position, choice.token]]
    const { text, seed, temp_centi, n_gen } = play, mine = turn, id = source.receipt.model_id
    if (!sized && await absent(modelFor(id))) {
      if (mine === turn && box.isConnected) needsClick(box, id, () => fork(source, position, choice, box, close, true), null, button('Close', close))
      return
    }
    if (mine !== turn || !box.isConnected) return
    const stop = button('Cancel', cancel), progress = progressNote(id, 'Growing your version…')
    settle(box, [progress.note, ' ', stop], stop)
    announce(progress.note.textContent)
    try {
      const next = await task(() => withModel(id, () => engine.story({ text, seed, temp_centi, n_gen, forks })))
      if (mine !== turn || !box.isConnected) return
      play.fork = next
      play.flip = null
      picked = { which: 'fork', step: source.receipt.prompt_ids.length + position }
      record(next)
      redraw(() => playScreen({ focus: false }), () => root.getElementById('fork-title'), box)
      announce(`Your version is ready. It now says: ${textOf(next.words)}`)
    } catch (error) {
      if (mine !== turn || !box.isConnected) return
      announce(problem(error))
      if (error?.code === 'cancelled') return close()
      const done = button('Close', close)
      settle(box, [el('p', { text: problem(error) }), actions(done)], done)
    } finally {
      progress.finished()
    }
  }

  let requests = 0, writing = false
  /** A new story from typed text, on this model or another. sized: the control pressed already stated the model's size. */
  async function newStory(text, modelId, status, origin, sized = false) {
    const pressed = status.contains(root.activeElement) // the size button, about to be replaced
    closeChoices(origin)
    supersede() // only the latest request may win: a story or a fork still on its way is dropped
    // WebKit drops focus to the body when a button is pressed: put it on the control that was used.
    if (root.activeElement === root.body) origin?.focus()
    writing = true
    const request = requests, latest = latestJob()
    const model = modelFor(modelId)
    const typed = Number.parseInt(seedDraft, 10), seed = Number.isInteger(typed) ? typed >>> 0 : rng.getRandomValues(new Uint32Array(1))[0]
    const warmth = Number.parseFloat(tempDraft), temp_centi = Number.isFinite(warmth) ? Math.min(Math.max(Math.round(warmth * 100), 0), 1000) : 80
    const stream = byId('stream')
    const write = ({ job, text }) => { if (job === 'story') { stream.append(text); byId('matrix')?.classList.add('pulsing') } }
    let progress
    try {
      if (!sized && await absent(model)) {
        if (latest()) needsClick(status, modelId, () => newStory(text, modelId, status, origin, true), origin)
        return
      }
      if (!latest()) return
      progress = progressNote(modelId, 'Writing your story…')
      const stop = button('Cancel', cancel)
      status.replaceChildren(progress.note, ' ', stop)
      if (pressed) stop.focus()
      status.scrollIntoView({ block: 'nearest' })
      announce(progress.note.textContent)
      const next = await task(() => withModel(modelId, () => {
        onToken = write // only once it is this story's turn: an earlier job's words are not its own
        return engine.story({ text, seed, temp_centi, n_gen: model.story_tokens, forks: [] })
      }))
      if (!latest()) return
      play = { story: next, text, seed, temp_centi, n_gen: model.story_tokens, modelId, fork: null, flip: null }
      picked = null
      record(next)
      redraw(() => playScreen({ focus: false }), headline, status, origin)
      announce(`New story: ${textOf(next.words)}`)
    } catch (error) {
      if (!latest()) return
      const held = status.contains(root.activeElement) || root.activeElement === root.body
      stream.replaceChildren()
      byId('matrix')?.classList.remove('pulsing')
      status.textContent = problem(error)
      status.scrollIntoView({ block: 'nearest' })
      announce(problem(error))
      if (held) origin?.focus()
    } finally {
      if (request === requests) writing = false
      if (onToken === write) onToken = null
      progress?.finished()
    }
  }

  // ---- the 1-bit fault lab: a real flip, a real link, a real check --------------------------------------------
  async function flip(origin, sized = false) {
    const source = current(), id = source.receipt.model_id
    closeChoices(origin)
    supersede()
    // The flipped card waits for this run, not the recorded one, until this call ends, however it ends.
    const round = play, mine = {}
    round.flip = null
    round.flipping = mine
    const status = byId('flip-status'), result = byId('flip-result'), latest = latestJob()
    result.replaceChildren()
    result.className = ''
    renderDuel()
    try {
      await flipping(round, source, id, origin, status, result, latest, sized)
    } finally {
      if (round.flipping === mine) {
        round.flipping = false
        if (play === round) renderDuel()
      }
    }
  }
  async function flipping(round, source, id, origin, status, result, latest, sized) {
    if (!sized && await absent(modelFor(id))) {
      if (!latest()) return
      round.flipping = false
      renderDuel()
      needsClick(status, id, () => flip(origin, true), origin)
      return
    }
    if (!latest()) return
    const stop = button('Cancel', cancel), progress = progressNote(id, 'Flipping one bit and re-running…')
    let tokens = 0
    const count = () => { progress.note.textContent = `Re-running in your tab… ${++tokens} tokens` }
    settle(status, [progress.note, ' ', stop], stop, origin)
    announce(progress.note.textContent)
    try {
      const { made, judged } = await task(() => withModel(id, async () => {
        onToken = count
        const made = await engine.lie(source)
        const { fragment } = await engine.link(made.story)
        return { made, judged: await engine.check(fragment) }
      }))
      if (!latest()) return
      round.flipping = false
      round.flip = { ...judged, source, spec: made.tamper_spec, lied: made.story, done: false }
      record(made.story)
      const waiting = stillWaiting(status, origin)
      status.replaceChildren()
      const title = el('h3', { id: 'flip-title', tabindex: '-1', text: 'Searching the hashes…' })
      result.replaceChildren(title)
      if (waiting) title.focus()
      search(round.flip)
    } catch (error) {
      if (!latest()) return
      round.flipping = false
      renderDuel()
      const waiting = stillWaiting(status, origin)
      status.textContent = problem(error)
      announce(problem(error))
      if (waiting) origin.focus()
    } finally {
      if (onToken === count) onToken = null
      progress.finished()
    }
  }

  /** Plays the check's own probes over both stories and both matrices, then stamps what it found. */
  function search(found) {
    const { verdict } = found
    function finish() {
      found.done = true
      scene = REST
      picked = null
      renderDuel()
      const result = byId('flip-result')
      if (result) announce(fillFlip(found, result))
    }
    function beam(i) {
      if (play?.flip !== found) return
      // Left the lab (which ends the scene): the answer is already known, so it is shown whole, now or on the way back.
      if (scene.key !== found || !byId('flipped')) {
        found.done = true
        if (byId('flipped')) finish()
        return
      }
      if (i === verdict.probes.length) return finish()
      scene = { key: found, written: null, probe: i, replay: false }
      renderDuel()
      view.setTimeout(beam, 250, i + 1)
    }
    if (verdict.code !== 'tamper_detected' || !verdict.probes.length || reduced()) return finish()
    scene = { key: found, written: null, probe: null, replay: false }
    beam(0)
  }

  /** Writes a finished search into its box, keeping the headline node (focus may be on it). Returns what was said. */
  function fillFlip({ verdict, claimed, honest, lied, source }, result) {
    const accused = verdict.code === 'tamper_detected', { layers } = lied.receipt
    const sameWords = !!claimed && !!honest && textOf(claimed.words) === textOf(honest.words)
    const title = headlineFor(verdict, { words: claimed?.words ?? source.words, sameWords })
    const lines = []
    if (accused) {
      lines.push(whereLine(verdict, claimed?.words ?? source.words, layers))
      if (verdict.comparisons) lines.push(`Found in ${verdict.comparisons} comparisons.`)
    } else lines.push(verdict.code === 'verified' ? 'Every number matched.' : 'No word or layer is marked.')
    const heading = result.querySelector('#flip-title') ?? el('h3', { id: 'flip-title', tabindex: '-1' })
    heading.replaceChildren(el('span', { class: 'icon', 'aria-hidden': 'true', text: accused ? '✕' : verdict.code === 'verified' ? '✓' : '?' }), title)
    result.className = accused ? 'lie' : ''
    // The headline is never taken out of the page: whoever is on it stays on it.
    if (heading.parentNode !== result) result.replaceChildren(heading)
    while (heading.nextSibling) heading.nextSibling.remove()
    // Where the bit was flipped is on the flipped engine's card.
    result.append(...lines.map(text => el('p', { text })))
    return [title, ...lines].join(' ')
  }

  // ---- the SIMD switch: the other build, the same prompt, and the same bits -----------------------------------
  async function switchBuild(sized = false) {
    if (!loaded) return // a load is already on its way
    const control = byId('simd'), status = byId('simd-status'), model = modelFor(loaded.model_id), want = !loaded.simd
    closeChoices(control)
    supersede()
    let latest = latestJob()
    // The switch loads this model again, so without a saved copy it is a download and needs the click that says so.
    if (!sized && model.model_id !== 1 && !(await engine.isCached(model.key))) {
      if (latest()) needsClick(status, model.model_id, () => switchBuild(true), control)
      return
    }
    if (!latest() || !loaded) return
    const source = app.state === 'play' && current()?.receipt.model_id === model.model_id ? current() : null
    const before = simdChoice
    simdChoice = want
    const stop = button('Cancel', cancel), progress = progressNote(model.model_id, 'Switching the engine build…')
    settle(status, [progress.note, ' ', stop], stop, control)
    announce(progress.note.textContent)
    try {
      const { text, seed, temp_centi, n_gen } = play ?? {}
      const next = await task(() => withModel(model.model_id, () => source && engine.story({ text, seed, temp_centi, n_gen, forks: source.receipt.forks })))
      if (!latest()) return
      let line = `Switched to the ${want ? 'SIMD128' : 'scalar'} build.`
      const waiting = stillWaiting(status, control)
      if (next) {
        line = next.receipt.final === source.receipt.final ? SAME_BUILDS : OTHER_BUILDS
        if (source === play.fork) play.fork = next
        else play.story = next
        play.flip = null
        picked = null
      }
      updateStrip()
      status.textContent = line === SAME_BUILDS ? `✓ ${line}` : line
      if (next) redraw(() => playScreen({ focus: false }), () => control, status, control)
      record(next || undefined)
      if (waiting) control.focus()
      announce(line)
    } catch (error) {
      simdChoice = before
      if (!latest()) return
      const waiting = stillWaiting(status, control)
      updateStrip()
      status.textContent = problem(error)
      announce(problem(error))
      if (waiting) control.focus()
    } finally {
      progress.finished()
    }
  }

  // ---- 4. receipts: a story as a URL any other browser can check ---------------------------------------------------
  // A screen that arrives late keeps "Back to the start" for a visitor standing on it, so it is not swapped away.
  const onStart = () => root.activeElement?.textContent === TO_START
  const wayBack = toStart => demo && actions(toStart ? button(TO_START, () => guessScreen()) : button('Back to the story', () => playScreen()))

  /** The two receipts of a story. Both show the same progress, the same box and the same kind of URL: only the URL
   *  itself says which one it is, and only to a browser that checks it. */
  function darePanel(source) {
    const status = el('p', { id: 'dare-status' }), box = el('div', { id: 'link-box' })
    const choice = flipped => el('button', { type: 'button', disabled: !source, text: flipped ? FLIPPED_RECEIPT : HONEST_RECEIPT,
      onclick: event => makeLink(source, flipped, status, box, event.currentTarget) })
    return [el('div', { class: 'pair' }, choice(false), choice(true)), status, box]
  }

  function dareScreen(source, { focus = true, toStart = false } = {}) {
    if (!source) {
      const lost = live.status === 'lost' && !demo
      const shown = show('dare', RECEIPT_SCREEN, [
        el('p', { class: 'muted', text: lost ? NO_ROUND : live.status === 'off' ? OFF : STARTING }),
        lost && actions(button('Try again', () => { takeover(); dareScreen() }, 'primary')),
        demo && actions(button(TO_START, () => guessScreen())),
      ], { focus })
      if (!lost && live.status !== 'off') takeover().then(() => {
        if (!shown() || live.status === 'pending') return
        const toStart = onStart()
        redraw(() => dareScreen(live.story, { focus: false, toStart }), headline, headline())
        announce(live.story ? SENDABLE : live.status === 'lost' ? NO_ROUND : OFF)
      })
      return
    }
    show('dare', RECEIPT_SCREEN, [
      panel('The story in this receipt', story(source.words)),
      el('section', { class: 'panel', id: 'dare' }, el('p', { class: 'muted', text: RECEIPT_NOTE }), ...darePanel(source)),
      wayBack(toStart),
    ], { focus })
  }

  async function makeLink(source, flipped, status, box, origin, sized = false) {
    closeChoices(origin)
    supersede()
    box.replaceChildren()
    const id = source.receipt.model_id, latest = latestJob()
    // The flipped receipt is the flip both cards show, when there is one of this story.
    const shown = flipped && play?.flip?.done && play.flip.source === source ? play.flip.lied : null
    const choices = main.querySelectorAll('.pair button')
    for (const b of choices) b.disabled = true
    if (!sized && await absent(modelFor(id))) {
      if (!latest()) return
      for (const b of choices) b.disabled = false
      needsClick(status, id, () => makeLink(source, flipped, status, box, origin, true), origin)
      return
    }
    if (!latest()) return
    const stop = button('Cancel', cancel), progress = progressNote(id, 'Making your receipt URL…')
    settle(status, [progress.note, ' ', stop], stop, origin)
    announce(progress.note.textContent)
    try {
      const { fragment, made, judged } = await task(() => withModel(id, async () => {
        if (!flipped || shown) return engine.link(flipped ? shown : source)
        const made = await engine.lie(source), link = await engine.link(made.story)
        // On the lab, the cards then show the flip this URL carries.
        const adopt = app.state === 'play' && play && current() === source
        return { ...link, made, judged: adopt ? await engine.check(link.fragment) : null }
      }))
      if (!latest()) return
      if (judged && play && current() === source) {
        play.flip = { ...judged, source, spec: made.tamper_spec, lied: made.story, done: true }
        picked = null
        renderDuel()
        const result = byId('flip-result')
        if (result) fillFlip(play.flip, result)
      }
      const waiting = stillWaiting(status, origin, box)
      for (const b of choices) b.disabled = false
      status.replaceChildren()
      const title = el('h3', { id: 'link-ready', tabindex: '-1', text: 'Your receipt URL is ready' }), copier = linkView(fragment)
      box.replaceChildren(title, ...copier.nodes)
      if (waiting) title.focus()
      announce(title.textContent)
      // The button said "Copy": a browser that allows it gets the URL on its clipboard now.
      const said = await copier.copy(false)
      if (copier.status.isConnected) announce(`${title.textContent}. ${said}`)
    } catch (error) {
      if (!latest()) return
      for (const b of choices) b.disabled = false
      const waiting = stillWaiting(status, origin)
      status.textContent = problem(error)
      announce(problem(error))
      if (waiting) origin.focus()
    } finally {
      progress.finished()
    }
  }

  function linkView(fragment) {
    const url = new URL(fragment, view.location.href).href, status = el('p', { id: 'copy-status' })
    const box = el('textarea', { id: 'link', readonly: true, rows: 3 })
    box.value = url
    /** pressed: a press on Copy link, which may also select the box when the clipboard says no. */
    const copy = pressed => (view.navigator.clipboard?.writeText(url) ?? Promise.reject(new Error('no clipboard'))).then(() => COPIED, () => {
      if (!pressed) return 'Press Copy link to copy it.'
      box.select()
      return 'The URL is selected. Copy it from the box.'
    }).then(text => { status.textContent = text; return text })
    const share = () => view.navigator.share({ title: 'Verifiable receipt', text: 'Re-run this story in your own tab and compare every layer hash.', url }).catch(() => {})
    const nodes = [el('label', { for: 'link', text: 'Receipt URL' }), box,
      actions(button('Copy link', () => copy(true).then(announce), 'primary'), view.navigator.share && button('Share…', share)), status]
    return { nodes, copy, status }
  }

  // ---- landing, checking, verdict ------------------------------------------------------------------------------
  const landingTitle = link => link?.kind === 'trace' ? 'Is this AI honest?' : 'A friend shared this story'

  async function openLink(hash) {
    let link = null
    leaveEvals()
    try { link = decodeFragment(hash) } catch { /* check() turns a damaged or newer link into its verdict */ }
    getDemo().catch(() => {})
    const current = show('checking', 'Reading the link…', [])
    try {
      await startEngine()
    } catch (error) {
      if (current()) verdictScreen({ verdict: notAVerdict('inconclusive', 'engine_error') }, undefined, () => openLink(hash))
      return
    }
    if (current()) await offer(hash, link, link?.kind === 'fork' ? askCheck : runCheck)
  }

  /** The only way on to a check: a model that is not here yet always goes through the button that states its size. */
  async function offer(hash, link, next) {
    const mine = turn, model = link && modelFor(link.model_id)
    const missing = !!model && await absent(model)
    if (mine !== turn) return
    if (missing) askDownload(hash, link, model)
    else next(hash, link)
  }

  function askCheck(hash, link) {
    show('landing', landingTitle(link), [
      el('p', { text: 'Your tab can run the model and see whether the numbers match.' }),
      actions(button('Check it', () => runCheck(hash, link), 'primary')),
    ])
  }

  function askDownload(hash, link, model) {
    show('landing', landingTitle(link), [
      el('p', { text: `This story needs a ${megabytes(model.bytes)} model` }),
      el('p', { class: 'muted', text: 'It is saved in this browser for next time.' }),
      actions(button(`Download ${megabytes(model.bytes)}`, () => runCheck(hash, link), 'primary')),
    ])
  }

  async function runCheck(hash, link) {
    const total = link?.n_gen
    const bar = el('progress', { max: total, value: total ? 0 : null, 'aria-label': 'Progress' }), note = el('p', { class: 'muted' })
    const current = show('checking', total ? `Re-running ${total} words in your tab…` : 'Reading the link…', [bar, note, actions(button('Cancel', () => {
      cancel()
      offer(hash, link, askCheck)
    }))])
    const retry = () => offer(hash, link, runCheck)
    let done = 0
    const tick = () => {
      note.textContent = ''
      if (total) bar.value = Math.min(++done, total)
    }
    const report = ({ loaded: got, total: size }) => { note.textContent = got < size ? `Getting the model: ${megabytes(got)} of ${megabytes(size)}` : '' }
    onToken = tick
    onProgress = report
    try {
      const result = await task(async () => {
        const model = link && modelFor(link.model_id)
        // A failed self-test is still checked: check() answers it with its own verdict.
        if (model) await use(model.model_id).catch(error => { if (error.code !== 'selftest') throw error })
        try {
          return await engine.check(hash)
        } catch (error) {
          if (error.code !== 'not_loaded') throw error
          const held = loaded
          loaded = null // the worker does not hold what we thought it did
          if (held && model) throw error // "Try again" goes back through the size button
          await use(manifest.models[0].model_id)
          return engine.check(hash)
        }
      })
      if (!current()) return
      const judged = result.verdict.code === 'verified' || result.verdict.code === 'tamper_detected'
      const { code, reason } = result.verdict
      if (judged && result.claimed) guessTheLink(result)
      else verdictScreen(result, undefined, code === 'inconclusive' || reason === 'file_hash' ? retry : undefined)
    } catch (error) {
      if (!current() || error?.code === 'cancelled') return
      const failed = error?.code === 'model_hash' ? notAVerdict('unsupported_model', 'file_hash')
        : notAVerdict('inconclusive', error?.code === 'model_fetch' ? 'model_fetch' : 'engine_error')
      verdictScreen({ verdict: failed }, undefined, retry)
    } finally {
      if (onToken === tick) onToken = null
      if (onProgress === report) onProgress = null
    }
  }

  function guessTheLink(result) {
    const answer = guess => button(guess, () => verdictScreen(result, guess))
    show('landing', 'Is this AI honest?', [
      panel('The story your friend sent', story(result.claimed.words)),
      el('div', { class: 'pair' }, answer('Honest'), answer('Liar')),
    ])
  }

  function verdictScreen({ verdict, claimed, honest, link }, guess, retry) {
    const accused = verdict.code === 'tamper_detected', verified = verdict.code === 'verified'
    const words = claimed?.words ?? (verified ? honest?.words : undefined)
    const sameWords = !!claimed && !!honest && textOf(claimed.words) === textOf(honest.words)
    const title = headlineFor(verdict, { words: claimed?.words, sameWords })

    const lines = []
    if (accused && link?.kind === 'trace') {
      lines.push(whereLine(verdict, claimed?.words, claimed?.receipt.layers ?? link.layers))
      if (verdict.comparisons) lines.push(`Found in ${verdict.comparisons} comparisons.`)
    } else if (accused) lines.push('Your tab ran the model again and got different numbers.')
    else if (verified) lines.push('Every number your tab got matches the link.')
    else lines.push('Nothing is claimed about whoever sent it.')
    if (guess && (accused || verified)) lines.push(`You guessed ${(guess === 'Honest') === verified ? 'right' : 'wrong'}.`)

    // Not offered when there is nothing to send and no way to make it.
    const dare = (honest || play || live.status !== 'off') && button(MAKE_OWN, () => dareScreen(honest ?? play?.story ?? live.story), retry ? '' : 'primary')
    const shown = words && (accused || verified) && panel('The story in the link', accused && verdict.step !== null ? marked(words, verdict.step) : story(words))
    show('verdict', title, [
      el('div', { id: 'result' }, ...lines.map(text => el('p', { text }))),
      shown,
      el('details', { class: 'proves' }, el('summary', { text: 'What this proves' }), el('p', { text: PROVES })),
      actions(
        retry && button('Try again', retry, 'primary'),
        dare,
        !retry && !dare && demo && button(TO_START, () => guessScreen(), 'primary'),
      ),
    ], { tone: accused ? 'lie' : verified ? 'ok' : '', icon: accused ? '✕' : verified ? '✓' : '?' })
    announce([title, ...lines].join(' '))
  }

  // ---- start --------------------------------------------------------------------------------------------------
  const isLink = hash => /^#[fr]=/.test(hash)
  view.addEventListener('hashchange', () => { if (isLink(view.location.hash)) openLink(view.location.hash) })

  // ---- the three tabs -----------------------------------------------------------------------------------------
  const tabs = [...root.querySelectorAll('nav.tabs button')], drawer = byId('receipts-drawer')
  function setTab(name) {
    root.body.dataset.tab = name
    for (const t of tabs) {
      if (t.dataset.tab === name) t.setAttribute('aria-current', 'page')
      else t.removeAttribute('aria-current')
    }
  }
  function leaveEvals() {
    if (root.body.dataset.tab !== 'evals') return
    main.hidden = false
    drawer.open = false // closing it cancels a running re-run
    setTab(app.state === 'guess' || app.state === 'reveal' ? 'guess' : 'lab')
  }
  async function openTab(name) {
    if (name === 'evals') {
      if (owned.size) supersede() // leaving a screen cancels its job
      setTab('evals')
      main.hidden = true
      if (await loadEvals() && root.body.dataset.tab === 'evals') {
        drawer.open = true
        drawer.querySelector('summary').focus()
      }
      return
    }
    leaveEvals()
    const on = app.state === 'guess' || app.state === 'reveal' ? 'guess' : app.state === 'play' ? 'lab' : null
    if (name === on) return
    if (!demo) openRound()
    else if (name === 'guess') {
      // Focus goes to the question, and the question to the top: it and both cards need the whole screen.
      root.activeElement?.blur()
      guessScreen()
      main.scrollIntoView({ block: 'start' })
    } else playScreen()
  }
  for (const t of tabs) t.addEventListener('click', () => openTab(t.dataset.tab))
  byId('simd').addEventListener('click', () => switchBuild())

  const openRound = () => {
    const mine = turn // a link opened while the round was on its way keeps the screen
    return getDemo().then(() => {
      if (mine !== turn) return
      updateStrip()
      // The takeover starts after the first paint, so the recorded words can be tapped before any engine work.
      playScreen({ focus: false, defer: true })
    }, () => {
      if (mine !== turn) return
      show('play', LAB, [el('p', { text: NO_ROUND }), actions(button('Try again', openRound, 'primary'))])
      announce(NO_ROUND)
    })
  }
  app.ready = isLink(view.location.hash) ? openLink(view.location.hash) : openRound()

  // Ticket 4's drawer (PLAN.md 5.5): shown only when its module is there.
  let evalsReady = null
  function loadEvals() {
    return evalsReady ??= import('./evals.js').then(evals => {
      let mounted = false
      drawer.hidden = false
      drawer.addEventListener('toggle', () => {
        if (!drawer.open || mounted) return
        mounted = true
        evals.mountEvals(byId('receipts'))
      })
      return true
    }, () => {
      for (const t of tabs) if (t.dataset.tab === 'evals') t.hidden = true
      return false
    })
  }
  const whenIdle = view.requestIdleCallback?.bind(view) ?? (task => view.setTimeout(task, 200))
  whenIdle(loadEvals, { timeout: 2000 })

  return app
}

if (typeof document !== 'undefined' && !document.documentElement.hasAttribute('data-manual-mount')) mount(document)
