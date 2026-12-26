// Scoring of the function-argument rows: a port of the research scorer (gram2_sum.py), modelled on BFCL's
// accepted-answer lists. It is not the official BFCL scorer. isValid covers the only keywords these schemas use.

/** The schema check: type, properties, required, additionalProperties: false, enum, maxLength, items, minItems, maxItems. */
export function isValid(value, schema) {
  const { type } = schema
  if (type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const known = schema.properties
    if ((schema.required ?? []).some(k => !Object.hasOwn(value, k))) return false
    return Object.entries(value).every(([k, v]) => Object.hasOwn(known, k) ? isValid(v, known[k]) : schema.additionalProperties !== false)
  }
  if (type === 'array') {
    return Array.isArray(value) && value.length >= (schema.minItems ?? 0) && value.length <= (schema.maxItems ?? Infinity) && value.every(v => isValid(v, schema.items))
  }
  if (type === 'integer' && !Number.isInteger(value)) return false
  if (type === 'number' && typeof value !== 'number') return false
  if (type === 'boolean' && typeof value !== 'boolean') return false
  if (type === 'string' && (typeof value !== 'string' || [...value].length > (schema.maxLength ?? Infinity))) return false
  return !schema.enum || schema.enum.includes(value)
}

/** Spacing, punctuation and case do not count in a string. */
const norm = v => typeof v === 'string' ? v.replace(/[ ,./\-_*^]/g, '').toLowerCase().replace(/'/g, '"') : Array.isArray(v) ? v.map(norm) : v

/** Equality as Python has it for these values: inside a list, true equals 1. */
function equal(a, b) {
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => equal(x, b[i]))
  if (a && b && typeof a === 'object' && typeof b === 'object') return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => Object.hasOwn(b, k) && equal(a[k], b[k]))
  if (typeof a === 'boolean' || typeof b === 'boolean') return typeof a !== 'string' && typeof b !== 'string' && a !== null && b !== null && Number(a) === Number(b)
  return a === b
}

/** truth maps each argument to its accepted answers. An argument that accepts "" may be left out. */
export function argsRight(object, truth) {
  if (!object || typeof object !== 'object' || Array.isArray(object)) return false
  if (Object.keys(object).some(k => !Object.hasOwn(truth, k))) return false
  return Object.entries(truth).every(([k, accepted]) => {
    if (!Object.hasOwn(object, k)) return accepted.includes('')
    const value = object[k]
    return accepted.some(a => equal(norm(value), norm(a)) && (typeof value === 'boolean') === (typeof a === 'boolean'))
  })
}

/** The first JSON object in a text, whatever follows it. */
export function firstObject(text) {
  const start = text.indexOf('{')
  if (start < 0) return null
  for (let end = text.indexOf('}', start); end >= 0; end = text.indexOf('}', end + 1)) {
    try { return JSON.parse(text.slice(start, end + 1)) } catch { /* not closed yet */ }
  }
  return null
}

/**
 * The rule with no model: numbers from the request in order, an enum value it names (else the first), capitalised
 * words for strings. Required arguments only.
 */
export function copyRule(question, schema) {
  const numbers = (question.replace(/,/g, '').match(/-?\p{Nd}+(?:\.\p{Nd}+)?/gu) ?? []).map(Number)
  // Capitalised words that do not start the text or a sentence.
  const word = '[\\p{L}\\p{N}_\']', capital = new RegExp(`(?<!^)(?<![.?!] )(?<![\\p{L}\\p{N}_])[A-Z]${word}*(?: [A-Z]${word}*)*`, 'gu')
  const capitals = question.match(capital) ?? []
  const out = {}
  for (const key of schema.required) {
    const s = schema.properties[key]
    if (s.enum) out[key] = s.enum.find(e => question.toLowerCase().includes(String(e).toLowerCase())) ?? s.enum[0]
    else if (s.type === 'integer' || s.type === 'number') {
      const n = numbers.length ? numbers.shift() : 0
      out[key] = s.type === 'integer' ? Math.trunc(n) : n
    } else if (s.type === 'boolean') out[key] = true
    else if (s.type === 'array') {
      if (s.items.type === 'integer' || s.items.type === 'number') {
        const list = numbers.map(n => s.items.type === 'number' ? n : Math.trunc(n)).slice(0, 6)
        out[key] = list.length ? list : [0]
      } else out[key] = capitals.length ? capitals.slice(0, 6) : ['']
    } else out[key] = capitals.length ? capitals.shift() : ''
  }
  return out
}
