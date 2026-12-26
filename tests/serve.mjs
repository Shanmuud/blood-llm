// Shared by every browser test: serves the repo's web/ folder under /blood-llm/, the way GitHub Pages does, on a free port.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.gguf': 'application/octet-stream' }
const ROOT = path.resolve('web'), BASE = '/blood-llm/'
export async function serve() {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(ROOT, p.startsWith(BASE) ? p.slice(BASE.length) || 'index.html' : '\0')
    if (!f.startsWith(ROOT + path.sep) || f.includes('\0') || !fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(res)
  })
  await new Promise(ok => server.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${server.address().port}${BASE}`, close: () => { server.closeAllConnections(); server.close() } }
}
