// Which items are scored and what the model is asked, as the research fixed it before any result was seen
// (blimp.py, gram_items.py and gram2.mjs, seed 20261226).
import fs from 'node:fs'
import path from 'node:path'
import { pyRandom } from './pyrandom.mjs'

export const SEED = 20261226
const lines = file => fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))

/** 30 pairs from each BLiMP paradigm, in file order. dir holds the repository's data/*.jsonl. */
export function blimpItems(dir) {
  return fs.readdirSync(dir).filter(f => f.endsWith('.jsonl')).sort().flatMap(file => {
    const rows = lines(path.join(dir, file))
    return pyRandom(`${SEED}${file}`).sample(rows.length, 30).sort((a, b) => a - b)
      .map(index => ({ paradigm: file.slice(0, -6), index, good: rows[index].sentence_good, bad: rows[index].sentence_bad }))
  })
}

const TYPES = { string: 'string', integer: 'integer', float: 'number', boolean: 'boolean' }

function property(p) {
  if (TYPES[p.type]) return { type: TYPES[p.type], ...(p.enum ? { enum: p.enum } : p.type === 'string' ? { maxLength: 48 } : {}) }
  if (p.type === 'array' && TYPES[p.items?.type]) return { type: 'array', items: property(p.items), minItems: 1, maxItems: 6 }
  return null
}

/** A BFCL parameter list as a JSON schema, or null if it is not flat. */
export function toSchema(parameters) {
  const entries = Object.entries(parameters.properties).map(([name, p]) => [name, property(p)])
  if (entries.some(([, schema]) => !schema)) return null
  return { type: 'object', properties: Object.fromEntries(entries), required: parameters.required ?? [], additionalProperties: false }
}

/** 100 of the BFCL v3 "simple" items whose parameters are flat, chosen by the seed. */
export function argItems(questionsFile, answersFile) {
  const truth = new Map(lines(answersFile).map(a => [a.id, Object.values(a.ground_truth[0])[0]]))
  const eligible = lines(questionsFile).map(x => {
    const fn = x.function[0], schema = toSchema(fn.parameters)
    return schema && { id: x.id, question: x.question[0].at(-1).content, fn, schema, truth: truth.get(x.id) }
  }).filter(Boolean)
  return { eligible: eligible.length, items: pyRandom(SEED).shuffle(eligible).slice(0, 100) }
}

const SYSTEM = 'You turn a request into the JSON arguments of one function. Reply with only one JSON object and nothing else.'
const ask = (fn, request) => `Function: ${fn.name} - ${fn.description}\nParameters: ${JSON.stringify(fn.parameters.properties)}\nRequired: ${(fn.parameters.required ?? []).join(', ')}\nRequest: ${request}`
const EXAMPLE = {
  name: 'set_alarm', description: 'Set an alarm.',
  parameters: { required: ['hour', 'label'], properties: { hour: { type: 'integer', description: 'Hour, 0-23.' }, label: { type: 'string', description: 'Name of the alarm.' } } },
}
const turn = (role, text) => `<|im_start|>${role}\n${text}<|im_end|>\n`

/** The chat prompt with one worked example. */
export const buildPrompt = (fn, question) => turn('system', SYSTEM) + turn('user', ask(EXAMPLE, 'Wake me at 7 for the gym.')) +
  turn('assistant', '{"hour": 7, "label": "gym"}') + turn('user', ask(fn, question)) + '<|im_start|>assistant\n'
