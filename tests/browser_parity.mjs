// Opens web/parity.html in a real browser and compares what it computed with golden/engine.json.
// Usage: node tests/browser_parity.mjs <chromium|firefox|webkit|safari>   Exit: 0 match, 1 mismatch, 2 could not run.
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { serve } from './serve.mjs'
import { MODELS } from '../script/models.mjs'

const NAMES = ['chromium', 'firefox', 'webkit', 'safari']
const TIMEOUT = 15 * 60_000
const name = process.argv[2]
const die = m => { console.error('browser_parity: could not run: ' + m); process.exit(2) }
if (!NAMES.includes(name)) die(`usage: node tests/browser_parity.mjs <${NAMES.join('|')}>`)

const json = f => JSON.parse(fs.readFileSync(f, 'utf8'))
const GOLD = json('golden/engine.json'), MANIFEST = json('web/wasm/manifest.json')
const big = MODELS.find(m => m.key.startsWith('stories15M'))
if (!fs.existsSync(big.path)) die(`${big.path} is missing: node script/fetch_models.mjs stories260K stories15M-q4_0`)

/** Every hash the page must report, keyed by "model build run". */
function expected() {
  const want = new Map()
  for (const key of ['stories260K', big.key]) for (const build of ['simd', 'scalar']) {
    want.set(`${key} ${build} self-test`, MANIFEST.models.find(m => m.key === key).selftest.final)
    GOLD[key].cases.forEach((c, i) => {
      want.set(`${key} ${build} case ${i} greedy`, c.greedy_final)
      want.set(`${key} ${build} case ${i} sampled`, c.sampled_final)
    })
  }
  return want
}

// web/ cannot reach models/, so the 15M file gets its own small server. The page only accepts this address when it is local itself.
async function serveModel() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': fs.statSync(big.path).size, 'access-control-allow-origin': '*' })
    fs.createReadStream(big.path).pipe(res)
  })
  await new Promise(ok => server.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${server.address().port}/15m.gguf`, close: () => { server.closeAllConnections(); server.close() } }
}

// The same 3,900-character fragment the page builds, so it can also check the one it arrives with.
const LONG = '#' + Array.from({ length: 3899 }, (_, i) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[(i * 37 + 11) % 64]).join('')

async function playwright(url) {
  let type, browser
  try {
    type = (await import('playwright'))[name]
    browser = await type.launch()
  } catch (e) { die(e.message) }
  try {
    const page = await browser.newPage()
    page.on('console', m => { if (m.type() === 'error') console.log('page console:', m.text()) })
    page.on('pageerror', e => console.log('page error:', e.message))
    await page.goto(url)
    await page.waitForFunction(() => window.__parity?.done, null, { timeout: TIMEOUT, polling: 1000 })
    return { version: browser.version(), ...await page.evaluate(() => window.__parity) }
  } finally { await browser.close() }
}

/** Real Safari, over plain WebDriver: Playwright cannot drive it, and this needs no dependency. */
async function safari(url) {
  const port = await new Promise(ok => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)) }) })
  const driver = spawn('safaridriver', ['-p', `${port}`], { stdio: 'inherit' })
  const stop = () => driver.kill()
  process.on('exit', stop)
  driver.on('error', e => die('safaridriver: ' + e.message))
  const call = async (method, path, body) => {
    const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(120_000) })
    const { value } = await r.json()
    if (!r.ok) throw new Error(`${method} ${path}: ${value?.error} ${value?.message}`)
    return value
  }
  const pause = ms => new Promise(ok => setTimeout(ok, ms))
  let session
  try {
    for (let i = 0; ; i++) {
      try { await call('GET', '/status'); break } catch (e) { if (i > 40) die('safaridriver did not answer: ' + e.message); await pause(500) }
    }
    try { session = await call('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } }) } catch (e) { die(e.message) }
    const at = `/session/${session.sessionId}`
    await call('POST', at + '/url', { url })
    const end = Date.now() + TIMEOUT
    for (;;) {
      const got = await call('POST', at + '/execute/sync', { script: 'return window.__parity && window.__parity.done ? window.__parity : null', args: [] })
      if (got) return { version: session.capabilities.browserVersion, ...got }
      if (Date.now() > end) throw new Error('the page did not finish in time')
      await pause(2000)
    }
  } finally {
    if (session) await call('DELETE', `/session/${session.sessionId}`).catch(e => console.log('closing the session failed:', e.message))
    stop()
  }
}

const site = await serve(), model = await serveModel()
let got
try {
  const url = `${site.url}parity.html?m15=${encodeURIComponent(model.url)}${LONG}`
  got = await (name === 'safari' ? safari(url) : playwright(url))
} catch (e) {
  console.log('FAIL  ' + e.message)
  process.exitCode = 1
} finally { site.close(); model.close() }

if (got) {
  console.log(`browser     ${name} ${got.version}`)
  console.log(`user agent  ${got.userAgent}`)
  console.log(`CPU         ${os.cpus()[0]?.model} (${process.platform}-${process.arch}), page sees ${got.cores} threads`)
  const want = expected(), seen = new Map(got.results.map(r => [`${r.model} ${r.build} ${r.name}`, r.got]))
  let bad = 0
  for (const [k, hash] of want) {
    const h = seen.get(k), ok = h === hash
    if (!ok) bad++
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${k.padEnd(48)} ${h?.slice(0, 8) ?? 'missing'}${ok ? '' : `  expected ${hash}  got ${h}`}`)
  }
  const hashOk = got.hash.set === true && got.hash.arrived === true
  console.log(`${hashOk ? 'PASS' : 'FAIL'}  ${LONG.length}-character location.hash (arrived ${got.hash.arrived}, set ${got.hash.set})`)
  if (got.error) console.log('FAIL  page error: ' + got.error)
  const pass = bad === 0 && hashOk && got.pass === true && !got.error && seen.size === want.size
  console.log(pass ? `PASS  all ${want.size} hashes match golden` : `FAIL  ${bad} of ${want.size} hashes wrong or missing; page verdict ${got.pass}`)
  process.exitCode = pass ? 0 : 1
}
