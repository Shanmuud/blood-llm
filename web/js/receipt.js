// Receipt links, version 1. Pure bytes in, bytes out: no DOM, no engine, no network. PLAN.md section 4 is the contract.
export const LIMITS = Object.freeze({ fragment: 4000, prompt: 128, gen: 256, forks: 16, token: 262143, layers: 64 })
export const RECEIPT_VERSION = 1
export const SCORE_ALL = 2

export class ReceiptError extends Error {
  constructor(code, detail) { super(`${code}: ${detail}`); this.name = 'ReceiptError'; this.code = code }
}
const bad = d => { throw new ReceiptError('malformed_receipt', d) }

export const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
export const unhex = s => Uint8Array.from(s.match(/../g) ?? [], x => parseInt(x, 16))

const TABLE = Uint32Array.from({ length: 256 }, (_, i) => { for (let k = 0; k < 8; k++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1; return i >>> 0 })
export function crc32(bytes) { let c = ~0; for (const x of bytes) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 }

export function toBase64url(bytes) { let s = ''; for (const x of bytes) s += String.fromCharCode(x); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '') }
export function fromBase64url(s) {
  if (!/^[A-Za-z0-9_-]+$/.test(s) || s.length % 4 === 1) bad('not base64url')
  const bytes = Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
  if (toBase64url(bytes) !== s) bad('stray bits')
  return bytes
}

/** First 4 bytes of every link, per step. detail 1: one link per layer, then the step hash. detail 0: the step hash only. */
export function compactLinks(links, layers, detail) {
  const row = (layers + 2) * 32, steps = links.length / row, first = detail ? 1 : layers + 1, width = layers + 2 - first
  const out = new Uint8Array(steps * width * 4)
  for (let s = 0, o = 0; s < steps; s++) for (let k = first; k < layers + 2; k++, o += 4) out.set(links.subarray(s * row + k * 32, s * row + k * 32 + 4), o)
  return out
}

function write(r, kind, detail) {
  const a = []
  const varint = x => { if (!Number.isInteger(x) || x < 0 || x > 0xffffffff) bad('number out of range'); while (x > 127) { a.push(x % 128 | 128); x = Math.floor(x / 128) } a.push(x) }
  a.push(RECEIPT_VERSION, kind, r.wasm_abi_version, r.scoring_mode, r.model_id, ...unhex(r.engine_id))
  varint(r.seed); varint(r.temp_centi)
  varint(r.prompt_ids.length); r.prompt_ids.forEach(varint)
  varint(r.gen_ids.length)
  varint(r.forks.length); r.forks.forEach(([at, token]) => { varint(at); varint(token) })
  if (kind === 2) { a.push(detail, r.layers); r.gen_ids.forEach(varint); for (const x of compactLinks(r.links, r.layers, detail)) a.push(x) }
  a.push(...unhex(r.final).subarray(0, 16))
  const c = crc32(a); a.push(c & 255, c >>> 8 & 255, c >>> 16 & 255, c >>> 24)
  return (kind === 1 ? '#f=' : '#r=') + toBase64url(a)
}

/** Short link: can say whether a run matches, never where it broke. */
export function encodeFork(receipt) { return write(receipt, 1, 0) }

/** Long link with the trace. Uses per-layer detail if it fits, else per-step. Never contains tamper_spec. */
export function encodeTrace(receipt, maxChars = LIMITS.fragment) {
  for (const detail of [1, 0]) { const fragment = write(receipt, 2, detail); if (fragment.length <= maxChars) return { fragment, detail } }
  throw new ReceiptError('too_long', 'the story is too long for a link')
}

/** null when the hash is not a receipt link. Throws ReceiptError for a damaged or newer link. */
export function decodeFragment(hash) {
  const kind = hash.startsWith('#f=') ? 1 : hash.startsWith('#r=') ? 2 : 0
  if (!kind) return null
  if (hash.length > LIMITS.fragment) bad('too long')
  const b = fromBase64url(hash.slice(3)), end = b.length - 4
  if (end < 30) bad('too short')
  if (crc32(b.subarray(0, end)) !== (b[end] | b[end + 1] << 8 | b[end + 2] << 16 | b[end + 3] << 24) >>> 0) bad('checksum')
  if (b[0] !== RECEIPT_VERSION) throw new ReceiptError('unsupported_version', `receipt version ${b[0]}`)
  let p = 1
  const take = n => { if (p + n > end) bad('truncated'); return b.slice(p, p += n) }
  const u8 = () => take(1)[0]
  const varint = max => { let x = 0, m = 1, c, n = 0; do { c = u8(); if (++n > 5) bad('number too long'); x += (c & 127) * m; m *= 128 } while (c > 127); if (x > max || (n > 1 && c === 0)) bad('number out of range'); return x }
  const list = (n, f) => Array.from({ length: n }, f)
  if (u8() !== kind) bad('kind')
  const r = { kind: kind === 1 ? 'fork' : 'trace', receipt_version: 1, wasm_abi_version: u8(), scoring_mode: u8(), model_id: u8(), engine_id: hex(take(4)) }
  r.seed = varint(0xffffffff); r.temp_centi = varint(1000)
  r.prompt_ids = list(varint(LIMITS.prompt), () => varint(LIMITS.token))
  r.n_gen = varint(LIMITS.gen)
  if (!r.prompt_ids.length || !r.n_gen) bad('empty run')
  let last = -1
  r.forks = list(varint(LIMITS.forks), () => { const at = varint(r.n_gen - 1); if (at <= last) bad('fork order'); last = at; return [at, varint(LIMITS.token)] })
  r.detail = null; r.layers = null; r.gen_ids = null; r.links = null
  if (kind === 2) {
    r.detail = u8(); r.layers = u8()
    if (r.detail > 1 || !r.layers || r.layers > LIMITS.layers) bad('trace shape')
    r.gen_ids = list(r.n_gen, () => varint(LIMITS.token))
    r.links = take((r.prompt_ids.length + r.n_gen) * (r.detail ? r.layers + 1 : 1) * 4)
  }
  r.final16 = hex(take(16))
  if (p !== end) bad('extra bytes')
  if (kind === 2 && hex(r.links.subarray(-4)) !== r.final16.slice(0, 8)) bad('trace does not end at the final hash')
  return r
}
