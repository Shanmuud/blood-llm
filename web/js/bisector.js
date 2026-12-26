// Verdicts and the search for the first bad link. Pure and synchronous. PLAN.md section 5 is the contract.
// Only code 'tamper_detected' may ever be shown as a lie. Every other failure says why the page cannot judge.
const verdict = (code, reason, extra = {}) => ({ code, reason, step: null, layer: null, cause: null, comparisons: 0, probes: [], ...extra })

const same4 = (a, b, i) => a[i * 4] === b[i * 4] && a[i * 4 + 1] === b[i * 4 + 1] && a[i * 4 + 2] === b[i * 4 + 2] && a[i * 4 + 3] === b[i * 4 + 3]

/** Each link includes the one before it, so after the first difference all differ. null when the last links agree. */
export function bisect(claimed, honest) {
  if (claimed.length !== honest.length || !claimed.length) throw new RangeError('traces have different shapes')
  let lo = 0, hi = claimed.length / 4 - 1
  const probes = [{ lo, hi, mid: hi, equal: same4(claimed, honest, hi) }]
  if (probes[0].equal) return null
  while (lo < hi) {
    const mid = (lo + hi) >> 1, equal = same4(claimed, honest, mid)
    probes.push({ lo, hi, mid, equal })
    if (equal) lo = mid + 1; else hi = mid
  }
  return { index: lo, comparisons: probes.length, probes }
}

/** Reasons not to judge at all, known before any replay. env: { abi, scoringMode, model: null | { layers, ctx, vocab }, modelOk, selftestOk, poked } */
export function preflight(link, env) {
  if (link.wasm_abi_version !== env.abi) return verdict('incompatible_engine_version', 'abi')
  if (link.scoring_mode !== env.scoringMode) return verdict('incompatible_engine_version', 'scoring_mode')
  if (!env.model) return verdict('unsupported_model', 'unknown_id')
  if (!env.modelOk) return verdict('unsupported_model', 'file_hash')
  const { layers, ctx, vocab } = env.model, ids = [...link.prompt_ids, ...(link.gen_ids ?? []), ...link.forks.map(f => f[1])]
  if ((link.layers !== null && link.layers !== layers) || link.prompt_ids.length + link.n_gen > ctx || ids.some(t => t >= vocab)) return verdict('malformed_receipt', 'does_not_fit_model')
  if (!env.selftestOk) return verdict('incompatible_engine_version', 'selftest')
  if (env.poked) return verdict('inconclusive', 'poked')
  return null
}

/**
 * run: { error } or { picks, links, final }. For a trace link the run was forced along link.gen_ids; picks are the honest choices.
 * links are compact (receipt.js compactLinks) at link.detail. env adds engineKnown: is link.engine_id a build we released for this abi?
 */
export function judge(link, env, run) {
  const stop = preflight(link, env)
  if (stop) return stop
  if (run.error !== undefined) return verdict('inconclusive', 'engine_error')
  const finalOk = run.final.startsWith(link.final16)
  const mismatch = extra => env.engineKnown ? verdict('tamper_detected', extra.cause, extra) : verdict('incompatible_engine_version', 'unknown_engine')
  if (link.kind === 'fork') return finalOk ? verdict('verified', 'final_hash') : mismatch({ cause: 'numbers' })

  // A fork that is declared is a story; one that is not declared is a lie.
  const declared = new Map(link.forks)
  const pick = link.gen_ids.findIndex((t, i) => t !== (declared.has(i) ? declared.get(i) : run.picks[i]))
  const found = bisect(link.links, run.links), n = link.links.length / 4, width = link.detail ? link.layers + 1 : 1
  const edge = found ? found.index : n
  for (let i = 0; i < n; i++) if (same4(link.links, run.links, i) !== i < edge) return verdict('malformed_receipt', 'trace_contradiction')
  if (finalOk !== !found) return verdict('malformed_receipt', 'trace_contradiction')
  const pickStep = pick < 0 ? Infinity : link.prompt_ids.length + pick, chainStep = found ? Math.floor(found.index / width) : Infinity
  if (pickStep === Infinity && chainStep === Infinity) return verdict('verified', 'every_step')
  if (pickStep <= chainStep) return mismatch({ cause: 'forced_word', step: pickStep })
  const k = found.index % width
  return mismatch({ cause: 'numbers', step: chainStep, layer: link.detail && k < link.layers ? k : null, comparisons: found.comparisons, probes: found.probes })
}

/** Groups tokens into words so a click never lands mid-word. pieces: raw bytes of each token. A word starts at leading whitespace. */
export function groupWords(pieces) {
  const words = []
  pieces.forEach((bytes, i) => {
    const ws = bytes.length > 0 && (bytes[0] === 32 || (bytes[0] >= 9 && bytes[0] <= 13))
    if (!words.length || ws) words.push({ start: i, end: i + 1, bytes: [...bytes] })
    else { const w = words[words.length - 1]; w.end = i + 1; w.bytes.push(...bytes) }
  })
  return words.map(w => ({ start: w.start, end: w.end, text: new TextDecoder().decode(Uint8Array.from(w.bytes)) }))
}
