// Writes web/wasm/manifest.json from the files on disk. known_engines only ever grows: an old link must not become a lie.
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { MODELS } from './models.mjs'
const OUT = 'web/wasm/manifest.json', old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { known_engines: {} }
const builds = [['onebitliar_simd.wasm', true], ['onebitliar_scalar.wasm', false]].map(([file, simd]) => {
  const b = fs.readFileSync('web/wasm/' + file), x = new WebAssembly.Instance(new WebAssembly.Module(b), {}).exports
  const sha256 = createHash('sha256').update(b).digest('hex')
  return { file, simd, abi: x.bl_abi(), bytes: b.length, sha256, engine_id: sha256.slice(0, 8) }
})
const abi = builds[0].abi, known = { ...old.known_engines }
known[abi] = [...new Set([...(known[abi] ?? []), ...builds.map(b => b.engine_id)])]
const models = MODELS.map(({ path, source, ...m }) => m)
fs.writeFileSync(OUT, JSON.stringify({ receipt_version: 1, abi, scoring_mode: 2, builds, known_engines: known, models }, null, 2) + '\n')
console.log(OUT, 'abi', abi, builds.map(b => `${b.file} ${b.engine_id} ${b.bytes} B`).join(', '))
