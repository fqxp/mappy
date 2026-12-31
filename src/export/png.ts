/**
 * A PNG encoder fed strip by strip, so huge exports never need one canvas for the whole image
 * (iOS limits canvases to ~16.7 MP). Compression uses the browser's own CompressionStream.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array, crc = 0xffffffff): number {
  let c = crc;
  for (let i = 0; i < data.length; i++)
    c = (CRC_TABLE[(c ^ (data[i] as number)) & 255] as number) ^ (c >>> 8);
  return c;
}

const finishCrc = (c: number) => (c ^ 0xffffffff) >>> 0;

function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, finishCrc(crc32(out.subarray(4, 8 + data.length))));
  return out;
}

const SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

export type PngEncoder = {
  /** Adds `rows` full-width rows of RGBA pixels (alpha is dropped: maps are opaque). */
  addRows: (rgba: Uint8ClampedArray | Uint8Array, rows: number) => Promise<void>;
  finish: () => Promise<Blob>;
};

export function createPngEncoder(width: number, height: number, dpi: number): PngEncoder {
  const header = new Uint8Array(13);
  const hv = new DataView(header.buffer);
  hv.setUint32(0, width);
  hv.setUint32(4, height);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  // compression, filter and interlace methods: 0

  // Physical size, so print software picks up the dpi.
  const phys = new Uint8Array(9);
  const pv = new DataView(phys.buffer);
  const ppm = Math.round(dpi / 0.0254);
  pv.setUint32(0, ppm);
  pv.setUint32(4, ppm);
  phys[8] = 1; // unit: metre

  const stream = new CompressionStream('deflate'); // zlib format, as PNG wants
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const idats: Uint8Array<ArrayBuffer>[] = [];
  const pump = (async () => {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      idats.push(chunk('IDAT', value));
    }
  })();

  let written = 0;
  const stride = 1 + width * 3;

  return {
    async addRows(rgba, rows) {
      const out = new Uint8Array(rows * stride);
      for (let r = 0; r < rows; r++) {
        const o = r * stride;
        const i = r * width * 4;
        out[o] = 1; // "Sub" filter: each byte minus the one to its left; good for maps
        let pr = 0;
        let pg = 0;
        let pb = 0;
        for (let x = 0; x < width; x++) {
          const s = i + x * 4;
          const d = o + 1 + x * 3;
          const red = rgba[s] as number;
          const green = rgba[s + 1] as number;
          const blue = rgba[s + 2] as number;
          out[d] = (red - pr) & 255;
          out[d + 1] = (green - pg) & 255;
          out[d + 2] = (blue - pb) & 255;
          pr = red;
          pg = green;
          pb = blue;
        }
      }
      written += rows;
      await writer.write(out);
    },
    async finish() {
      if (written !== height) throw new Error(`PNG has ${written} of ${height} rows`);
      await writer.close();
      await pump;
      return new Blob(
        [
          SIGNATURE,
          chunk('IHDR', header),
          chunk('pHYs', phys),
          ...idats,
          chunk('IEND', new Uint8Array(0)),
        ],
        { type: 'image/png' },
      );
    },
  };
}
