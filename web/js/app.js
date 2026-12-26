// ONE BIT LIAR, the page (PLAN.md 5.5 and 7.3). Every node is built with createElement and filled as text.
// Only a verdict with code 'tamper_detected' is ever worded or coloured as a lie.
import { LIMITS, decodeFragment } from './receipt.js'

const LIVE = 'Re-run live in your tab ✓'
const RECORDED = 'Recorded round'
const QUESTION = 'One of these AIs was tampered with. Tap the liar.'
const OFF = "This browser can't run the live parts, so this round stays recorded."
const NO_ROUND = "The recorded round didn't load."
const TAPPABLE = 'Ready. Tap a word to change the story.'
const SENDABLE = 'Ready. Choose how to send your story.'
const TO_START = 'Back to the start'
const FULL = `A link can carry ${LIMITS.forks} swapped words. Pick an earlier word, or dare a friend with this one.`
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
  const main = root.getElementById('app'), announcer = root.getElementById('announce')
  const app = { state: 'guess', ready: null }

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
    engine.on('token', event => onToken?.(event))
    engine.on('progress', event => onProgress?.(event))
    manifest = await engine.manifest()
  })().catch(error => {
    started = null // the next attempt starts over
    throw error
  })
  const modelFor = id => manifest?.models.find(m => m.model_id === id)
  /** Call inside queue(). Loading replaces the model in use. */
  async function use(id) {
    if (loaded?.model_id !== id) {
      const before = loaded, born = cancels
      loaded = null
      try {
        loaded = await engine.load(modelFor(id).key)
      } catch (error) {
        loaded = before // a cancelled or failed download keeps the old model
        throw error
      }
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
      } catch (error) {
        if (error?.code === 'cancelled') { live.run = null; return takeover() }
        // Without the recorded round nothing was learned about this browser: leave the takeover to be run again.
        live.status = demo ? 'off' : 'lost'
        if (!demo) live.run = null
      }
      // Only the label changes: nothing moves and nothing reloads.
      const label = root.getElementById('label'), note = root.getElementById('live-note')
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
      el('p', { id: 'label', class: 'chip', text: live.status === 'ok' ? LIVE : RECORDED }),
      el('div', { class: 'cards' }, card(0), card(1)),
      el('p', { id: 'live-note', class: 'muted', hidden: live.status !== 'off', text: OFF }),
    ])
  }

  // ---- 2. reveal: the recorded binary search, probe by probe --------------------------------------------------
  function revealScreen(picked) {
    const verdict = demo.verdict, accused = verdict.code === 'tamper_detected'
    const words = story(demo.words), result = el('div', { id: 'result' })
    const title = headlineFor(verdict, { words: demo.words, sameWords: true })
    const current = show('reveal', title, [panel("The tampered AI's story", words), result], { tone: accused ? 'lie' : '' })
    const spans = [...words.querySelectorAll('[data-start]')].map(node => ({ node, ...demo.words.find(w => w.start === Number(node.dataset.start)) }))
    const width = demo.layers + 1 // links per step in the recorded trace

    function finish() {
      for (const { node, start, end } of spans) {
        node.className = ''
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
      const { lo, hi, mid } = verdict.probes[i], step = link => Math.floor(link / width)
      for (const { node, start, end } of spans) {
        const inRange = start <= step(hi) && step(lo) < end
        node.className = inRange ? (start <= step(mid) && step(mid) < end ? 'beam beam-mid' : 'beam') : 'dimmed'
      }
      view.setTimeout(beam, 250, i + 1)
    }

    if (view.matchMedia('(prefers-reduced-motion: reduce)').matches) finish()
    else beam(0)
  }

  // ---- 3. play: fork the honest story -------------------------------------------------------------------------
  let play = null, draft = ''

  function playScreen({ focus = true } = {}) {
    if (!play && live.status === 'ok') {
      const { text, seed, temp_centi, n_gen } = demo.recipe
      play = { story: live.story, text, seed, temp_centi, n_gen, modelId: demo.model_id, fork: null }
    }
    if (!play) {
      const current = show('play', 'Make your own', [
        panel(null, story(demo.words)),
        el('p', { class: 'muted', text: live.status === 'off' ? OFF : STARTING }),
        live.status === 'off' && actions(button(TO_START, () => guessScreen())),
      ], { focus })
      if (live.status !== 'off') takeover().then(() => {
        if (!current() || live.status === 'pending') return
        redraw(() => playScreen({ focus: false }), headline, headline())
        announce(live.status === 'ok' ? TAPPABLE : OFF)
      })
      return
    }
    // Each control that starts a model job has its status line beside it, where the visitor is looking.
    const ownStatus = el('p', { id: 'own-status' }), modelStatus = el('p', { id: 'model-status' })
    const promptLen = play.story.receipt.prompt_ids.length

    const first = el('section', { class: 'panel' }, play.fork && el('h2', { text: 'First story' }))
    first.append(tappable(play.story, first, null))
    const timelines = el('div', { class: play.fork ? 'timelines two' : 'timelines' }, first)
    if (play.fork) {
      const second = el('section', { class: 'panel', id: 'fork' },
        el('h2', { id: 'fork-title', class: 'fork-title', tabindex: '-1', text: '⑂ Your version' }),
        el('p', { class: 'muted', text: 'New words are blue and underlined.' }))
      second.append(tappable(play.fork, second, promptLen + play.fork.receipt.forks[0][0]))
      timelines.append(second)
    }

    const input = el('input', { id: 'own-text', type: 'text', maxlength: 300, autocomplete: 'off', placeholder: 'Once upon a time', oninput: event => { draft = event.target.value } })
    input.value = draft
    const form = el('form', { class: 'own', onsubmit: event => {
      event.preventDefault()
      if (input.value.trim()) newStory(input.value, play.modelId, ownStatus, event.submitter)
    } }, input, el('button', { type: 'submit', text: 'Start' }))

    const models = actions(...manifest.models.map(model => el('button', {
      type: 'button', 'data-key': model.key, 'aria-pressed': String(model.model_id === play.modelId),
      text: `${model.label} · ${megabytes(model.bytes)}`,
      onclick: event => {
        if (model.model_id !== play.modelId) newStory(draft.trim() ? draft : 'Once upon a time', model.model_id, modelStatus, event.currentTarget, true)
        else if (writing) { // back to the model in use: drop the one on its way
          if (root.activeElement === root.body) event.currentTarget.focus() // WebKit
          requests++
          writing = false
          onProgress = null
          cancel()
          ownStatus.replaceChildren()
          modelStatus.replaceChildren()
          announce('Cancelled.')
        }
      },
    })))
    models.classList.add('models')

    show('play', 'Make your own', [
      el('p', { class: 'muted', text: 'Tap a word and pick another. The story grows again from there.' }),
      timelines,
      actions(button('Dare a friend', () => dareScreen(play.fork ?? play.story), 'primary')),
      el('label', { for: 'own-text', text: 'Start your own story' }),
      form,
      ownStatus,
      el('h2', { text: 'Model' }),
      models,
      modelStatus,
    ], { focus })
  }

  /** The story with every answer word as a button. forkAt: where this version left the first one, or null. */
  function tappable(source, section, forkAt) {
    const promptLen = source.receipt.prompt_ids.length
    return story(source.words, {
      cls: 'story tappable',
      render: (word, body) => {
        const tone = forkAt === null ? '' : word.start < forkAt ? 'shared' : word.start === forkAt ? 'new first-new' : 'new'
        if (word.start < promptLen) return el('span', { 'data-start': word.start, class: tone, text: body })
        return el('button', { type: 'button', class: `word ${tone}`.trim(), 'data-start': word.start, 'aria-expanded': 'false', text: body,
          onclick: event => openChoices(source, word, event.currentTarget, section) })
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
    section.append(box)
    // Never queue behind a story on its way: it would be a silent wait, and its answer would be about the old story.
    if (writing) {
      const wait = 'Your new story is on its way. Wait for it, or cancel it first.'
      const done = button('Close', close)
      box.replaceChildren(el('p', { text: wait }), actions(done))
      announce(wait)
      done.focus()
      return
    }
    if (owned.size) cancel() // a version still growing is dropped for this newer tap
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
    const options = choices.slice(0, 7).map(choice => el('button', { type: 'button', class: 'choice', onclick: () => fork(source, position, choice, box, close) },
      el('span', { class: 'choice-word', text: choice.word.trim() }), ' ', el('span', { class: 'choice-p', text: percent(choice.p) })))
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
    if (owned.size) cancel() // only the latest request may win: a story or a fork still on its way is dropped
    closeChoices(origin)
    // WebKit drops focus to the body when a button is pressed: put it on the control that was used.
    if (root.activeElement === root.body) origin?.focus()
    writing = true
    const request = ++requests, mine = turn
    const latest = () => request === requests && mine === turn
    const model = modelFor(modelId)
    const seed = rng.getRandomValues(new Uint32Array(1))[0]
    for (const line of main.querySelectorAll('#own-status, #model-status')) line.replaceChildren()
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
      const next = await task(() => withModel(modelId, () => engine.story({ text, seed, temp_centi: 80, n_gen: model.story_tokens, forks: [] })))
      if (!latest()) return
      play = { story: next, text, seed, temp_centi: 80, n_gen: model.story_tokens, modelId, fork: null }
      redraw(() => playScreen({ focus: false }), headline, status, origin)
      announce(`New story: ${textOf(next.words)}`)
    } catch (error) {
      if (!latest()) return
      const held = status.contains(root.activeElement) || root.activeElement === root.body
      status.textContent = problem(error)
      status.scrollIntoView({ block: 'nearest' })
      announce(problem(error))
      if (held) origin?.focus()
    } finally {
      if (request === requests) writing = false
      progress?.finished()
    }
  }

  // ---- 4. dare ------------------------------------------------------------------------------------------------
  // A screen that arrives late keeps "Back to the start" for a visitor standing on it, so it is not swapped away.
  const onStart = () => root.activeElement?.textContent === TO_START
  const wayBack = toStart => demo && actions(toStart ? button(TO_START, () => guessScreen()) : button('Back to the story', () => playScreen()))

  function dareScreen(source, { focus = true, toStart = false } = {}) {
    const title = 'Send this to a friend. Can they tell?'
    if (!source) {
      const lost = live.status === 'lost' && !demo
      const current = show('dare', title, [
        el('p', { class: 'muted', text: lost ? NO_ROUND : live.status === 'off' ? OFF : STARTING }),
        lost && actions(button('Try again', () => { takeover(); dareScreen() }, 'primary')),
        demo && actions(button(TO_START, () => guessScreen())),
      ], { focus })
      if (!lost && live.status !== 'off') takeover().then(() => {
        if (!current() || live.status === 'pending') return
        const toStart = onStart()
        redraw(() => dareScreen(live.story, { focus: false, toStart }), headline, headline())
        announce(live.story ? SENDABLE : live.status === 'lost' ? NO_ROUND : OFF)
      })
      return
    }
    const status = el('p', { id: 'dare-status' })
    const choice = hide => button(hide ? 'Hide one lie' : 'Send it honest', event => makeLink(source, hide, status, event.currentTarget))
    const honest = choice(false), lie = choice(true)
    show('dare', title, [
      panel(null, story(source.words)),
      el('div', { class: 'pair' }, honest, lie),
      status,
      wayBack(toStart),
    ], { focus })
  }

  /** Both choices show the same progress, the same preview and the same kind of link. */
  async function makeLink(source, hide, status, origin, sized = false) {
    const mine = turn, id = source.receipt.model_id
    const choices = main.querySelectorAll('.pair button')
    for (const b of choices) b.disabled = true
    if (!sized && await absent(modelFor(id))) {
      if (mine !== turn) return
      for (const b of choices) b.disabled = false
      needsClick(status, id, () => makeLink(source, hide, status, origin, true), origin)
      return
    }
    if (mine !== turn) return
    const stop = button('Cancel', cancel), progress = progressNote(id, 'Making your link…')
    settle(status, [progress.note, ' ', stop], stop, origin)
    announce(progress.note.textContent)
    try {
      const { fragment } = await task(() => withModel(id, async () => engine.link(hide ? (await engine.lie(source)).story : source)))
      if (mine !== turn) return
      const toStart = onStart()
      redraw(() => linkScreen(source, fragment, { focus: false, toStart }), headline, status, origin)
    } catch (error) {
      if (mine !== turn) return
      for (const b of choices) b.disabled = false
      const waiting = stillWaiting(status, origin)
      status.textContent = problem(error)
      announce(problem(error))
      if (waiting) origin.focus()
    } finally {
      progress.finished()
    }
  }

  function linkScreen(source, fragment, { focus, toStart }) {
    const url = new URL(fragment, view.location.href).href, status = el('p', { id: 'dare-status' })
    const box = el('textarea', { id: 'link', readonly: true, rows: 3 })
    box.value = url
    const say = text => { status.textContent = text; announce(text) }
    const copy = () => view.navigator.clipboard.writeText(url).then(() => say('Link copied.'), () => { box.select(); say('The link is selected. Copy it from the box.') })
    const share = () => view.navigator.share({ title: 'Can you tell?', text: 'Is this AI honest?', url }).catch(() => {})
    show('dare', 'Your link is ready', [
      panel('What your friend will read', story(source.words)),
      el('label', { for: 'link', text: 'Your link' }),
      box,
      actions(button('Copy link', copy, 'primary'), view.navigator.share && button('Share…', share)),
      status,
      wayBack(toStart),
    ], { focus })
    announce('Your link is ready')
  }

  // ---- landing, checking, verdict ------------------------------------------------------------------------------
  const landingTitle = link => link?.kind === 'trace' ? 'Is this AI honest?' : 'A friend shared this story'

  async function openLink(hash) {
    let link = null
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
    const dare = (honest || play || live.status !== 'off') && button('Dare someone back', () => dareScreen(honest ?? play?.story ?? live.story), retry ? '' : 'primary')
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

  const openRound = () => {
    const mine = turn // a link opened while the round was on its way keeps the screen
    return getDemo().then(() => {
      if (mine !== turn) return
      guessScreen()
      // After the first paint, so the cards can be tapped before any engine work starts.
      view.requestAnimationFrame(() => view.setTimeout(takeover))
    }, () => {
      if (mine !== turn) return
      show('guess', QUESTION, [el('p', { text: NO_ROUND }), actions(button('Try again', openRound, 'primary'))])
      announce(NO_ROUND)
    })
  }
  app.ready = isLink(view.location.hash) ? openLink(view.location.hash) : openRound()

  // Ticket 4's drawer (PLAN.md 5.5): shown only when its module is there.
  const drawer = root.getElementById('receipts-drawer')
  const whenIdle = view.requestIdleCallback?.bind(view) ?? (task => view.setTimeout(task, 200))
  whenIdle(() => import('./evals.js').then(evals => {
    let mounted = false
    drawer.hidden = false
    drawer.addEventListener('toggle', () => {
      if (!drawer.open || mounted) return
      mounted = true
      evals.mountEvals(root.getElementById('receipts'))
    })
  }, () => {}), { timeout: 2000 })

  return app
}

if (typeof document !== 'undefined' && !document.documentElement.hasAttribute('data-manual-mount')) mount(document)
