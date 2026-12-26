// CPython's random.Random, as far as the item selection needs it (PLAN.md 7.4, seed 20261226): MT19937, seeding from
// an int or a str, sample() and shuffle(). The items were first chosen in Python; this keeps the same choice.
import { createHash } from 'node:crypto'

function mt19937(key) {
  const N = 624, M = 397, s = new Uint32Array(N)
  s[0] = 19650218
  for (let i = 1; i < N; i++) s[i] = Math.imul(1812433253, s[i - 1] ^ (s[i - 1] >>> 30)) + i
  let i = 1, j = 0
  for (let k = Math.max(N, key.length); k; k--) {
    s[i] = (s[i] ^ Math.imul(s[i - 1] ^ (s[i - 1] >>> 30), 1664525)) + key[j] + j
    if (++i >= N) { s[0] = s[N - 1]; i = 1 }
    if (++j >= key.length) j = 0
  }
  for (let k = N - 1; k; k--) {
    s[i] = (s[i] ^ Math.imul(s[i - 1] ^ (s[i - 1] >>> 30), 1566083941)) - i
    if (++i >= N) { s[0] = s[N - 1]; i = 1 }
  }
  s[0] = 0x80000000
  let at = N
  return () => {
    if (at >= N) {
      for (let k = 0; k < N; k++) {
        const y = (s[k] & 0x80000000) | (s[(k + 1) % N] & 0x7fffffff)
        s[k] = s[(k + M) % N] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0)
      }
      at = 0
    }
    let y = s[at++]
    y ^= y >>> 11
    y ^= (y << 7) & 0x9d2c5680
    y ^= (y << 15) & 0xefc60000
    return (y ^ (y >>> 18)) >>> 0
  }
}

/** The seed as CPython turns it into words: a str is followed by its SHA-512 and read as one big integer. */
function keyOf(seed) {
  let n
  if (typeof seed === 'string') {
    const bytes = Buffer.from(seed, 'utf8')
    n = BigInt(`0x${Buffer.concat([bytes, createHash('sha512').update(bytes).digest()]).toString('hex')}`)
  } else n = BigInt(Math.abs(seed))
  const key = []
  for (; n > 0n; n >>= 32n) key.push(Number(n & 0xffffffffn))
  return key.length ? key : [0]
}

export function pyRandom(seed) {
  const next = mt19937(keyOf(seed))
  const below = n => {
    const bits = n.toString(2).length
    let r = next() >>> (32 - bits)
    while (r >= n) r = next() >>> (32 - bits)
    return r
  }
  return {
    /** random.sample(range(n), k) */
    sample(n, k) {
      const size = k > 5 ? 21 + 4 ** Math.ceil(Math.log(k * 3) / Math.log(4)) : 21
      if (n <= size) {
        const pool = [...Array(n).keys()]
        return Array.from({ length: k }, (_, i) => {
          const j = below(n - i), picked = pool[j]
          pool[j] = pool[n - i - 1]
          return picked
        })
      }
      const selected = new Set()
      while (selected.size < k) selected.add(below(n))
      return [...selected]
    },
    /** random.shuffle(list), in place. */
    shuffle(list) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = below(i + 1);
        [list[i], list[j]] = [list[j], list[i]]
      }
      return list
    },
  }
}
