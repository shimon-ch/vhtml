// PNG を読み、指定した所の色を返す（8 bit の RGB か RGBA だけ）
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
export const readPng = (path) => {
  const file = readFileSync(path); let at = 8; let width = 0, height = 0, type = 0, depth = 0; const parts = [];
  while (at < file.length) {
    const length = file.readUInt32BE(at), name = file.toString("latin1", at + 4, at + 8), data = file.subarray(at + 8, at + 8 + length);
    if (name === "IHDR") { width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8]; type = data[9]; }
    if (name === "IDAT") parts.push(data);
    at += 12 + length;
  }
  const bytes = { 2: 3, 6: 4 }[type] * (depth / 8); const step = depth / 8;
  if (!bytes) throw new Error(`読めない形式 ${type} ${depth}`);
  const raw = inflateSync(Buffer.concat(parts)), stride = width * bytes; const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)], from = y * (stride + 1) + 1, to = y * stride;
    for (let i = 0; i < stride; i += 1) {
      const a = i >= bytes ? out[to + i - bytes] : 0, b = y > 0 ? out[to + i - stride] : 0, c = i >= bytes && y > 0 ? out[to + i - stride - bytes] : 0;
      let guess = 0;
      if (filter === 1) guess = a; else if (filter === 2) guess = b; else if (filter === 3) guess = (a + b) >> 1;
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[to + i] = (raw[from + i] + guess) & 255;
    }
  }
  /** 左上からの割合で場所を渡す。明るさ（0〜255）を返す */
  return { width, height, light: (fx, fy) => { const x = Math.round(fx * (width - 1)), y = Math.round(fy * (height - 1)), k = y * stride + x * bytes; return Math.round((out[k] + out[k + step] + out[k + 2 * step]) / 3); } };
};
