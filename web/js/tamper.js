// Draws one flipped bit, the same way every time for the same seed. Pure. PLAN.md section 5.4 is the contract.
export function mulberry32(a) {
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) >>> 0 }
}

/** tensor(index) returns bl_tensor's { type, rows, cols, offset }. The order of the rand() calls is part of the contract. */
export function drawTamper(rand, { layers, promptLen, nGen, tensor }) {
  const layer = rand() % layers, index = 3 + layer * 9 + 2 + rand() % 7, { type, rows, cols, offset } = tensor(index)
  let at, flip
  if (type === 0) { // F32: a low byte of one value, never the exponent
    const byte = rand() % 3
    at = offset + 4 * (rand() % (rows * cols)) + byte
    flip = 1 << rand() % (byte === 2 ? 7 : 8)
  } else { // Q4_0 (2), Q4_1 (3), Q8_0 (8): a payload byte, never a block's scale
    const data = type === 8 ? 32 : 16, block = type === 3 ? 20 : type === 2 ? 18 : 34
    at = offset + block * (rand() % (rows * cols / 32)) + (block - data) + rand() % data
    flip = type === 8 ? 1 : rand() % 2 ? 16 : 1
  }
  return { tensor: index, layer, at, flip, step: promptLen + rand() % (nGen - 1) }
}
