/* QR Code em SVG puro (ISO/IEC 18004, modo byte, ECC M, versões 1-20) — adaptado para navegador */
/**
 * Gerador de QR Code em SVG puro (sem dependências).
 * Modo byte, ECC nível M, versões 1 a 20, seleção automática de máscara.
 * Implementação baseada na ISO/IEC 18004.
 */

const TOTAL_CODEWORDS = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346, 404, 466, 532, 581, 655, 733, 815, 901, 991, 1085];
// Nível M
const ECC_PER_BLOCK_M = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
const BLOCKS_M = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
const ALIGN_POS = [
  [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
  [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54],
  [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70],
  [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90],
];
const ECC_BITS_M = 0; // 00 = M

// GF(256)
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(function initGF() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, eccLen) {
  const gen = rsGeneratorPoly(eccLen);
  const res = new Array(eccLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.shift();
    res.push(0);
    for (let i = 0; i < eccLen; i++) res[i] ^= gfMul(gen[i + 1], factor);
  }
  return res;
}

function chooseVersion(byteLen) {
  for (let v = 1; v <= 20; v++) {
    const dataCodewords = TOTAL_CODEWORDS[v - 1] - ECC_PER_BLOCK_M[v - 1] * BLOCKS_M[v - 1];
    const countBits = v <= 9 ? 8 : 16;
    const capacityBits = dataCodewords * 8 - 4 - countBits;
    if (byteLen * 8 <= capacityBits) return v;
  }
  return -1;
}

function buildCodewords(bytes, version) {
  const totalData = TOTAL_CODEWORDS[version - 1] - ECC_PER_BLOCK_M[version - 1] * BLOCKS_M[version - 1];
  const bits = [];
  const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(0b0100, 4); // modo byte
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);
  // terminador
  const capBits = totalData * 8;
  for (let i = 0; i < 4 && bits.length < capBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data.push(b);
  }
  const padBytes = [0xEC, 0x11];
  let pi = 0;
  while (data.length < totalData) data.push(padBytes[pi++ % 2]);

  // Divide em blocos
  const numBlocks = BLOCKS_M[version - 1];
  const eccLen = ECC_PER_BLOCK_M[version - 1];
  const shortLen = Math.floor(totalData / numBlocks);
  const longCount = totalData % numBlocks;
  const dataBlocks = [];
  const eccBlocks = [];
  let offset = 0;
  for (let i = 0; i < numBlocks; i++) {
    const len = shortLen + (i >= numBlocks - longCount ? 1 : 0);
    const block = data.slice(offset, offset + len);
    offset += len;
    dataBlocks.push(block);
    eccBlocks.push(rsEncode(block, eccLen));
  }
  // Intercala dados
  const result = [];
  const maxDataLen = shortLen + (longCount > 0 ? 1 : 0);
  for (let i = 0; i < maxDataLen; i++) {
    for (let b = 0; b < numBlocks; b++) {
      if (i < dataBlocks[b].length) result.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < eccLen; i++) {
    for (let b = 0; b < numBlocks; b++) result.push(eccBlocks[b][i]);
  }
  return result;
}

function makeMatrix(version, codewords, mask) {
  const size = 17 + version * 4;
  const m = Array.from({ length: size }, () => new Uint8Array(size)); // 0 = claro, 1 = escuro
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));

  const set = (r, c, v, res = true) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    m[r][c] = v ? 1 : 0;
    if (res) reserved[r][c] = 1;
  };

  // Finder + separador
  const finder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        let dark = false;
        if (r >= 0 && r <= 6 && c >= 0 && c <= 6) {
          if (r === 0 || r === 6 || c === 0 || c === 6) dark = true;
          else if (r >= 2 && r <= 4 && c >= 2 && c <= 4) dark = true;
        }
        set(rr, cc, dark, true);
      }
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);

  // Timing
  for (let i = 8; i < size - 8; i++) {
    set(6, i, i % 2 === 0, true);
    set(i, 6, i % 2 === 0, true);
  }

  // Alignment
  const pos = ALIGN_POS[version - 1];
  for (const r of pos) {
    for (const c of pos) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          set(r + dr, c + dc, dark, true);
        }
      }
    }
  }

  // Reserva format info
  for (let i = 0; i < 9; i++) {
    if (i !== 6) { set(8, i, 0, true); set(i, 8, 0, true); }
  }
  set(8, 8, 0, true);
  for (let i = 0; i < 8; i++) { set(8, size - 1 - i, 0, true); set(size - 1 - i, 8, 0, true); }
  // Dark module
  set(size - 8, 8, 1, true);

  // Version info
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = (bits >> i) & 1;
      const a = Math.floor(i / 3), b = size - 11 + (i % 3);
      set(a, b, bit, true);
      set(b, a, bit, true);
    }
  }

  // Coloca dados em zigue-zague
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  const getBit = (i) => i < totalBits ? (codewords[i >> 3] >> (7 - (i & 7))) & 1 : 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let k = 0; k < 2; k++) {
        const c = col - k;
        if (reserved[r][c]) continue;
        m[r][c] = getBit(bitIndex++);
      }
    }
    upward = !upward;
  }

  // Aplica máscara
  const maskFn = (r, c) => {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  };
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!reserved[r][c] && maskFn(r, c)) m[r][c] ^= 1;
    }
  }

  // Format info
  const data5 = (ECC_BITS_M << 3) | mask;
  let rem = data5;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
  const formatBits = ((data5 << 10) | rem) ^ 0x5412;
  const fbit = (i) => (formatBits >> i) & 1;
  // Posições padrão
  const formatPos1 = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  for (let i = 0; i < 15; i++) {
    const [r, c] = formatPos1[i];
    m[r][c] = fbit(14 - i);
  }
  const formatPos2 = [[size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8], [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1]];
  for (let i = 0; i < 15; i++) {
    const [r, c] = formatPos2[i];
    m[r][c] = fbit(14 - i);
  }
  // dark module é fixo
  m[size - 8][8] = 1;

  return m;
}

function penalty(m) {
  const n = m.length;
  let score = 0;
  // Regra 1: sequências
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (m[r][c] === m[r][c - 1]) run++;
      else { if (run >= 5) score += 3 + (run - 5); run = 1; }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (m[r][c] === m[r - 1][c]) run++;
      else { if (run >= 5) score += 3 + (run - 5); run = 1; }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  // Regra 2: blocos 2x2
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
    }
  }
  // Regra 3: padrões semelhantes ao finder
  const pat1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const pat2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  const matchPat = (get, start) => {
    let a = true, b = true;
    for (let k = 0; k < 11; k++) {
      if (get(start + k) !== pat1[k]) a = false;
      if (get(start + k) !== pat2[k]) b = false;
    }
    return a || b;
  };
  for (let r = 0; r < n; r++) {
    for (let c = 0; c <= n - 11; c++) if (matchPat((x) => m[r][x], c)) score += 40;
  }
  for (let c = 0; c < n; c++) {
    for (let r = 0; r <= n - 11; r++) if (matchPat((x) => m[x][c], r)) score += 40;
  }
  // Regra 4: proporção de escuros
  let dark = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) dark += m[r][c];
  const ratio = (dark * 100) / (n * n);
  const k = Math.floor(Math.abs(ratio - 50) / 5);
  score += k * 10;
  return score;
}

function encode(text) {
  const bytes = new TextEncoder().encode(String(text));
  const version = chooseVersion(bytes.length);
  if (version < 0) throw new Error('Texto muito longo para QR Code');
  const codewords = buildCodewords(bytes, version);
  let best = null, bestScore = Infinity, bestMask = 0;
  for (let mask = 0; mask < 8; mask++) {
    const m = makeMatrix(version, codewords, mask);
    const s = penalty(m);
    if (s < bestScore) { bestScore = s; best = m; bestMask = mask; }
  }
  return { version, mask: bestMask, size: best.length, matrix: best };
}

function toSVG(text, opts = {}) {
  const qr = encode(text);
  const margin = opts.margin !== undefined ? opts.margin : 4;
  const dim = qr.size + margin * 2;
  const dark = opts.dark || '#0b1020';
  const light = opts.light || '#ffffff';
  let path = '';
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.matrix[r][c]) path += `M${c + margin},${r + margin}h1v1h-1z`;
    }
  }
  const size = opts.size || 240;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges" role="img" aria-label="QR Code"><rect width="${dim}" height="${dim}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
}

window.IPTVQR = { encode, toSVG };
