// The "More receipts" drawer (PLAN.md 7.4): eval rows anyone can run again, including the ones the model gets wrong.
// app.js imports this on idle and calls mountEvals on first open. Nothing is fetched at import; opening the drawer
// fetches the rows only; the model and the grammar module load on a click that states their size.
// All text goes through textContent. A row that does not match is a different result, never an accusation.

const HERE = import.meta.url
const MAX_NEW = 220 // the answer limit, as in eval-worker.js
const GRAMMAR_MB = '1.4 MB' // web/wasm/blood_grammar.wasm; tests/verify_evals.mjs checks it
const LOAD_ERRORS = {
  model_fetch: "The model or the grammar module didn't download. Check your connection and try again.",
  model_hash: "The model didn't download correctly. Try again.",
  open_failed: "This tab couldn't open the model. It may be short of memory.",
  wasm_failed: "This browser couldn't start the engine.",
  module_hash: 'The grammar module is not the one these rows were made with. Reload the page and try again.',
  other: 'Something went wrong in this tab. Try again.',
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(props)) {
    if (name === 'text') node.textContent = value
    else if (name === 'onclick') node.addEventListener('click', value)
    else node.setAttribute(name, value)
  }
  node.append(...children)
  return node
}
const count = n => n.toLocaleString('en-US')
const bits = hex => el('code', { text: hex })
const percent = (part, whole) => `${(100 * part / whole).toFixed(2)}%`
// Never ✕: that is the page's mark for a tampered run. '?' is what the page uses when it cannot say.
const marked = (mark, text) => el('p', {}, [el('span', { class: 'icon', 'aria-hidden': 'true', text: mark }), text])

/** A recorded score, for display only. */
function score(hex) {
  const view = new DataView(new ArrayBuffer(8))
  view.setBigUint64(0, BigInt(`0x${hex}`))
  return view.getFloat64(0).toFixed(2)
}

const announce = text => { const region = document.getElementById('announce'); if (region) region.textContent = text }

/** The eval worker, started on the first load click. One request at a time. */
function engineWorker() {
  let worker = null, id = 0
  const waiting = new Map()
  const start = () => {
    worker = new Worker(new URL('./eval-worker.js', HERE), { type: 'module' })
    worker.onmessage = ({ data: { id, value, error, progress } }) => {
      const wait = waiting.get(id)
      if (!wait) return
      if (progress) return wait.progress?.(progress)
      waiting.delete(id)
      if (error) wait.no(error)
      else wait.ok(value)
    }
    worker.onerror = () => {
      for (const wait of waiting.values()) wait.no({ code: 'wasm_failed' })
      waiting.clear()
      worker.terminate()
      worker = null
    }
  }
  return {
    call(op, args, progress) {
      if (!worker) start()
      return new Promise((ok, no) => {
        waiting.set(++id, { ok, no, progress })
        worker.postMessage({ id, op, args })
      })
    },
    cancel() { worker?.postMessage({ op: 'cancel' }) },
  }
}

async function getJson(url, signal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

export function mountEvals(container) {
  const line = el('p', { class: 'muted', text: 'Loading the rows…' })
  const again = el('button', { type: 'button', text: 'Try again', onclick: () => load() })
  let loading = false
  async function load() {
    if (loading) return
    loading = true
    line.textContent = 'Loading the rows…'
    try {
      const data = await getJson(new URL('../data/eval-receipts.json', HERE))
      const waiting = document.activeElement === again
      render(container, data)
      if (waiting) container.firstElementChild.focus()
    } catch {
      line.textContent = "The rows didn't load."
      announce(line.textContent)
      if (!again.isConnected) container.append(again) // it stays put while it retries, and keeps the focus
    } finally { loading = false }
  }
  container.replaceChildren(line)
  load()
}

function render(container, data) {
  const [blimp, args] = data.sets
  const engine = engineWorker()
  const drawer = container.closest('details')
  const rowButtons = []
  let loaded = false, busy = null // busy: the button of the running job

  const setBusy = button => {
    busy = button
    for (const other of rowButtons) other.disabled = !loaded || (busy !== null && other !== busy)
  }
  let loading = null // the running load's AbortController: Cancel must also reach what the page itself is fetching
  const cancelJob = () => { loading?.abort(); engine.cancel() }
  drawer?.addEventListener('toggle', () => { if (!drawer.open && busy) cancelJob() })

  // ---- loading the model ----
  const size = bytes => `${Math.round(bytes / 1e6)} MB`
  const loadLabel = `Load the checker: 92 MB model + ${GRAMMAR_MB} grammar module`
  const status = el('p', { class: 'muted', tabindex: '-1', text: 'Re-run stays off until you load the model. If this browser already has it, it is not downloaded again.' })
  const progress = el('progress', { max: '1', value: '0', 'aria-label': 'Model download' })
  progress.hidden = true
  const loadButton = el('button', { type: 'button', class: 'primary', text: loadLabel, onclick: () => (busy === loadButton ? cancelJob() : startLoad()) })

  async function startLoad() {
    setBusy(loadButton)
    loadButton.textContent = 'Cancel'
    status.textContent = 'Loading the engine and the grammar module…'
    loading = new AbortController()
    const { signal } = loading
    const stopIfCancelled = () => { if (signal.aborted) throw { code: 'cancelled' } }
    try {
      const manifestUrl = new URL('../wasm/manifest.json', HERE)
      const manifest = await getJson(manifestUrl, signal).catch(() => { stopIfCancelled(); throw { code: 'model_fetch' } })
      stopIfCancelled()
      const model = manifest.models.find(m => m.model_id === data.model_id)
      if (!model || model.sha256 !== data.gguf_sha256 || manifest.abi !== data.abi) throw { code: 'other' }
      const build = simd => new URL(manifest.builds.find(b => b.simd === simd && b.abi === data.abi).file, manifestUrl).href
      const { selftest } = await engine.call('load', {
        builds: { simd: build(true), scalar: build(false) },
        model: { ...model, url: new URL(model.url, document.baseURI).href },
        module: { url: new URL('../wasm/blood_grammar.wasm', HERE).href, sha256: args.grammar_wasm_sha256 },
      }, ({ loaded: got, total, opening }) => {
        if (signal.aborted) return
        if (opening) {
          progress.hidden = true
          status.textContent = 'Opening the model and checking it…'
          return
        }
        if (got === undefined) return
        progress.hidden = false
        progress.value = got / total
        status.textContent = `Downloading the model: ${size(got)} of ${size(total)}`
      })
      stopIfCancelled() // pressed while the worker was busy opening the model
      loaded = true
      const waiting = document.activeElement === loadButton
      loadButton.hidden = true
      let done = 'Model and grammar module loaded. Press Re-run on any row.'
      if (!selftest) done += ' This browser does the maths differently from the one that made these rows, so results here can differ.'
      status.replaceChildren(el('span', { class: 'icon', 'aria-hidden': 'true', text: '✓' }), done)
      if (waiting) status.focus()
      announce(done)
    } catch (error) {
      const cancelled = error.code === 'cancelled'
      loadButton.textContent = cancelled ? loadLabel : `Try again: 92 MB model + ${GRAMMAR_MB} grammar module`
      status.textContent = cancelled ? 'Cancelled. Nothing was loaded.' : LOAD_ERRORS[error.code] ?? LOAD_ERRORS.other
      announce(status.textContent)
    } finally {
      progress.hidden = true
      setBusy(null)
    }
  }

  // ---- one row ----
  /** run() resolves to { same, lines }. The button turns into Cancel while it runs, so focus stays where it is. */
  function row(name, content, op, recorded, judge) {
    const out = el('div')
    const button = el('button', {
      type: 'button', text: 'Re-run', 'aria-label': `Re-run ${name}`,
      onclick: async () => {
        if (busy === button) return engine.cancel()
        setBusy(button)
        const label = text => { button.textContent = text; button.setAttribute('aria-label', text === 'Re-run' ? `Re-run ${name}` : text) }
        label('Cancel')
        const line = el('p', { class: 'muted', text: 'Running in your tab…' })
        let stopped = false
        out.replaceChildren(line)
        try {
          const result = await engine.call(op, { row: recorded }, ({ steps }) => { line.textContent = `Running in your tab… step ${steps}` })
          const { same, lines } = judge(result)
          out.replaceChildren(marked(same ? '✓' : '?', lines[0]), ...lines.slice(1).map(line => el('p', {}, [line].flat())))
          announce(`${name}: ${lines[0]}`)
        } catch (error) {
          stopped = ['engine_stopped', 'not_loaded', 'wasm_failed'].includes(error.code)
          line.textContent = stopped ? 'The engine stopped. Load the checker again with the button above, then press Re-run.'
            : error.code === 'cancelled' ? 'Cancelled.' : 'This row did not finish. Press Re-run to try again.'
          announce(`${name}: ${line.textContent}`)
        } finally {
          label('Re-run')
          const waiting = document.activeElement === button
          if (stopped) {
            loaded = false
            loadButton.hidden = false
            loadButton.textContent = loadLabel
            status.textContent = 'The engine stopped. Load it again to re-run rows.'
          }
          setBusy(null)
          if (stopped && waiting) loadButton.focus() // Re-run is now off: move to the way on
        }
      },
    })
    button.disabled = true
    rowButtons.push(button)
    return el('article', { class: 'panel' }, [el('p', { class: 'chip', text: name }), ...content, el('div', { class: 'actions' }, [button]), out])
  }

  const blimpRow = r => row(r.id.replace(':', ' · pair ').replaceAll('_', ' '), [
    el('p', { class: 'muted', text: 'Grammatical' }), el('p', { class: 'story', text: r.good }),
    el('p', { class: 'muted', text: 'Not grammatical' }), el('p', { class: 'story', text: r.bad }),
    marked(r.right ? '✓' : '–', `${r.right ? 'Right' : 'Wrong'}: the model scored them ${score(r.good_lp)} and ${score(r.bad_lp)} (higher wins).`),
  ], 'blimp', { good_ids: r.good_ids, bad_ids: r.bad_ids }, ({ good_lp, bad_lp }) => {
    const same = good_lp === r.good_lp && bad_lp === r.bad_lp
    return {
      same,
      lines: same ? ['Same result: your tab got both scores, bit for bit.']
        : [`Different result here: your tab got ${score(good_lp)} and ${score(bad_lp)}.`, ['Bits here ', bits(good_lp), ' ', bits(bad_lp), '; in the file ', bits(r.good_lp), ' ', bits(r.bad_lp), '.']],
    }
  })

  const argsRow = r => {
    const { properties, required } = JSON.parse(r.schema)
    const names = Object.keys(properties).map(k => required.includes(k) ? `${k} (required)` : k).join(', ')
    const outcome = r.right ? 'Right: valid JSON with the right arguments.' : r.valid ? 'Wrong: valid JSON, wrong arguments.'
      : r.grammar_ids.length >= MAX_NEW ? `Wrong: the answer hit the ${MAX_NEW}-token limit before the JSON closed.` : 'Wrong: not valid JSON for this schema.'
    return row(r.id.replaceAll('_', ' '), [
      el('p', { class: 'story', text: r.question }), el('p', { class: 'muted', text: `Arguments: ${names}` }), marked(r.right ? '✓' : '–', outcome),
    ], 'args', { prompt_ids: r.prompt_ids, schema: r.schema }, result => {
      const same = result.grammar_ids.join() === r.grammar_ids.join() && result.free_ids.join() === r.free_ids.join()
      return {
        same,
        lines: [
          same ? 'Same result: your tab got the same tokens, with and without the grammar module.' : 'Different result here: your tab got other tokens than this file records.',
          `With the grammar module: ${result.grammar_text}`, `The model alone: ${result.free_text.slice(0, 400)}`,
        ],
      }
    })
  }

  // Closing a section leaves its job's screen, so it cancels the job, as closing the drawer does.
  const rows = (set, title, list, make) => {
    const section = el('details', { 'data-set': set }, [el('summary', { text: title }), el('div', { class: 'timelines' }, list.map(make))])
    section.addEventListener('toggle', () => { if (!section.open && section.contains(busy)) engine.cancel() })
    return section
  }

  const wrong = args.grammar_valid - args.grammar_right
  const cut = args.rows.filter(r => !r.valid && r.grammar_ids.length >= MAX_NEW).length
  container.replaceChildren(
    el('p', { tabindex: '-1', text: 'What is a 135M model good for? Each row shown here can be run again in your own tab, including the rows it gets wrong.' }),
    el('h2', { text: 'Which sentence is grammatical? (BLiMP)' }),
    el('p', { text: `SmolLM2-135M gave the correct sentence the higher score in ${count(blimp.right)} of ${count(blimp.pairs)} pairs (${percent(blimp.right, blimp.pairs)}). A word-frequency rule with no model: ${percent(blimp.baseline_right, blimp.pairs)}.` }),
    el('h2', { text: 'Filling in function arguments (BFCL)' }),
    el('p', { text: `All arguments right, of ${args.items}: the model alone ${args.free_right}; with Blood's grammar module ${args.grammar_right}; a copying rule with no model ${args.copy_rule_right}.` }),
    el('h2', { text: 'Read these with the numbers' }),
    el('div', { class: 'panel' }, [
      `${wrong} of the ${args.grammar_valid} valid answers are wrong.`,
      `Every answer the grammar module finishes is valid JSON, guaranteed by construction, so that is not the result. ${args.grammar_valid} of ${args.items} finished; ${cut} hit the ${MAX_NEW}-token limit before the JSON closed.`,
      'This is not an official score. The items are a seeded sample and the argument scorer is our own.',
      'At choosing a tool name, this small model loses to a bag-of-words rule (75.0% against 90.5%).',
    // A <p> at either end would add its margin to the panel's padding.
    ].map((text, i, all) => el(i === 0 || i === all.length - 1 ? 'div' : 'p', { text }))),
    el('div', { class: 'actions' }, [loadButton]),
    status,
    progress,
    rows('blimp', `Sentence pairs: ${blimp.rows.length} of ${count(blimp.pairs)}`, blimp.rows, blimpRow),
    rows('args', `Function-argument rows: all ${args.rows.length}`, args.rows, argsRow),
    el('p', { class: 'muted', text: 'Data: BLiMP (Warstadt et al., 2020), CC BY 4.0, 3 pairs shown per paradigm. BFCL v3 "simple" (Berkeley Function Calling Leaderboard), Apache-2.0, schemas converted to JSON Schema.' }),
  )
}
