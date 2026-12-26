// Machine-code gate. Fails if a fused multiply-add, an undecodable opcode, a libm symbol or a WASM import reaches a shipped build.
// Usage: node script/gate FILE...   Exit: 0 clean, 1 a check failed, 2 the gate could not run (never treated as a pass).
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const LIBM = /^_?(expf?|exp2f?|expm1f?|logf?|log2f?|log10f?|log1pf?|powf?|sinf?|cosf?|tanf?|sincosf?|tanhf?|fmaf?|sqrtf?|cbrtf?|hypotf?)$/
const FUSED = { x64: /\bvfn?m(add|sub)[0-9a-z]*/, arm64: /\bfn?m(add|sub)\b|\bfml[as]l?2?\b|\bbfml[a-z]*\b/, wasm: /relaxed|f(32|64)(x[24])?\.q?fn?ma/ }
const die = m => { console.error('gate: could not run: ' + m); process.exit(2) }
const run = (t, a) => { try { return execFileSync(t, a, { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e) { die(`${t} ${a.join(' ')}: ${e.message.split('\n')[0]}`) } }
function kind(f) {
  const b = fs.readFileSync(f), m = b.readUInt32LE(0)
  if (m === 0x6d736100) return { fmt: 'wasm', cpu: 'wasm' }
  if (m === 0x464c457f) return { fmt: 'elf', cpu: b.readUInt16LE(18) === 0xb7 ? 'arm64' : 'x64' }
  if (m === 0xfeedfacf) return { fmt: 'macho', cpu: b.readUInt32LE(4) === 0x0100000c ? 'arm64' : 'x64' }
  if ((m & 0xffff) === 0x5a4d) return { fmt: 'pe', cpu: 'x64' }
  if ((m & 0xffff) === 0x8664) return { fmt: 'coff', cpu: 'x64' }
  die('unknown file format: ' + f)
}
function scan(f) {
  const k = kind(f), dis = run('llvm-objdump', ['-d', f]).split('\n').filter(l => /^\s*[0-9a-f]+:/.test(l))
  // llvm-objdump prints relaxed SIMD as <unknown>, so an unknown opcode counts as fused.
  const fused = dis.filter(l => FUSED[k.cpu].test(l) || l.includes('<unknown>')).length
  let syms = []
  if (k.fmt === 'wasm') { if (!f.endsWith('.o')) syms = WebAssembly.Module.imports(new WebAssembly.Module(fs.readFileSync(f))).map(i => i.name) }
  else if (k.fmt === 'pe') syms = [...run('llvm-readobj', ['--coff-imports', f]).matchAll(/Symbol: (\S+)/g)].map(m => m[1])
  else syms = run('llvm-nm', k.fmt === 'elf' && !f.endsWith('.o') ? ['-D', '--undefined-only', f] : ['-u', f]).split('\n').map(l => l.trim().split(/\s+/).pop().replace(/@.*/, '')).filter(Boolean)
  return { ...k, total: dis.length, fused, syms, libm: syms.filter(s => LIBM.test(s)) }
}
const files = process.argv.slice(2); if (!files.length) die('no files given')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-')); let bad = 0
const row = (ok, name, r) => { if (!ok) bad = 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(34)} ${r.fmt}/${r.cpu}  fused ${r.fused} of ${r.total}  libm [${r.libm}]  symbols ${r.syms.length}`) }
try {
  // Positive controls: code that DOES fuse and DOES call libm, in every format. If one does not fire, the gate is blind.
  fs.writeFileSync(path.join(tmp, 'c.c'), 'float expf(float);\nfloat control(float a, float b, float c) { return __builtin_fmaf(a, b, c) + expf(a); }\n')
  fs.writeFileSync(path.join(tmp, 'w.c'), 'typedef float v __attribute__((vector_size(16)));\nv control(v a, v b, v c) { return __builtin_wasm_relaxed_madd_f32x4(a, b, c); }\n')
  for (const [name, args] of [['coff', ['--target=x86_64-pc-windows-msvc', '-mfma']], ['elf-x64', ['--target=x86_64-unknown-linux-gnu', '-mfma']], ['elf-arm64', ['--target=aarch64-unknown-linux-gnu']], ['macho-arm64', ['--target=arm64-apple-macos15']]]) {
    const o = path.join(tmp, name + '.o'); run('clang', [...args, '-O2', '-c', path.join(tmp, 'c.c'), '-o', o]); const r = scan(o); row(r.fused > 0 && r.libm.length > 0, `control ${name} (must fire)`, r)
  }
  const o = path.join(tmp, 'w.o'); run('clang', ['--target=wasm32-unknown-unknown', '-O2', '-mrelaxed-simd', '-c', path.join(tmp, 'w.c'), '-o', o]); const r = scan(o); row(r.fused > 0, 'control wasm (must fire)', r)
  for (const f of files) {
    if (!fs.existsSync(f)) die('missing file ' + f)
    const r = scan(f); row(r.total > 1000 && r.fused === 0 && r.libm.length === 0 && (r.fmt === 'wasm' ? r.syms.length === 0 : r.syms.length > 0), path.basename(f), r)
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
process.exit(bad)
