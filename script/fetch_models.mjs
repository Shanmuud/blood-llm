// Downloads the test models, pinned by commit and SHA-256. Usage: node script/fetch_models.mjs [key ...]   (default: all)
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { MODELS } from './models.mjs'
const want = process.argv.slice(2), sha = b => createHash('sha256').update(b).digest('hex')
await Promise.all(MODELS.filter(m => !want.length || want.includes(m.key)).map(async m => {
  if (fs.existsSync(m.path) && sha(fs.readFileSync(m.path)) === m.sha256) return console.log('have', m.path)
  const r = await fetch(m.source)
  if (!r.ok) throw new Error(`${m.source}: HTTP ${r.status}`)
  const b = Buffer.from(await r.arrayBuffer())
  if (sha(b) !== m.sha256) throw new Error(`${m.key}: SHA-256 is ${sha(b)}, expected ${m.sha256}`)
  fs.mkdirSync(m.path.replace(/\/[^/]*$/, ''), { recursive: true })
  fs.writeFileSync(m.path, b); console.log('got', m.path, b.length)
}))
