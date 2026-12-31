import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { crc32, createPngEncoder } from './png';
import { zipStore } from './zip';

/** Splits a PNG into its chunks. */
function chunks(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const out: { type: string; data: Uint8Array }[] = [];
  for (let o = 8; o < bytes.length; ) {
    const len = view.getUint32(o);
    const type = String.fromCharCode(...bytes.subarray(o + 4, o + 8));
    out.push({ type, data: bytes.subarray(o + 8, o + 8 + len) });
    o += 12 + len;
  }
  return out;
}

describe('PNG encoder', () => {
  it('computes the standard CRC-32', () => {
    expect((crc32(new TextEncoder().encode('123456789')) ^ 0xffffffff) >>> 0).toBe(0xcbf43926);
  });

  it('writes an RGB PNG fed in strips, with the dpi', async () => {
    const w = 3;
    const h = 2;
    const rgba = new Uint8Array([
      ...[255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255],
      ...[10, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 255],
    ]);
    const png = createPngEncoder(w, h, 300);
    await png.addRows(rgba.subarray(0, w * 4), 1);
    await png.addRows(rgba.subarray(w * 4), 1);
    const bytes = new Uint8Array(await (await png.finish()).arrayBuffer());

    expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const parts = chunks(bytes);
    expect(parts.map((c) => c.type)[0]).toBe('IHDR');
    expect(parts.at(-1)?.type).toBe('IEND');
    const phys = parts.find((c) => c.type === 'pHYs')?.data as Uint8Array;
    expect(new DataView(phys.buffer, phys.byteOffset).getUint32(0)).toBe(11811); // 300 dpi

    const zlib = Buffer.concat(parts.filter((c) => c.type === 'IDAT').map((c) => c.data));
    const raw = inflateSync(zlib);
    // Undo the "Sub" filter and compare with the input without alpha.
    const rows: number[][] = [];
    for (let y = 0; y < h; y++) {
      const line = raw.subarray(y * (1 + w * 3), (y + 1) * (1 + w * 3));
      expect(line[0]).toBe(1);
      const px: number[] = [];
      for (let i = 1; i < line.length; i++) {
        px.push(((line[i] as number) + (i > 3 ? (px[i - 4] as number) : 0)) & 255);
      }
      rows.push(px);
    }
    expect(rows).toEqual([
      [255, 0, 0, 0, 255, 0, 0, 0, 255],
      [10, 20, 30, 40, 50, 60, 70, 80, 90],
    ]);
  });

  it('refuses to finish with missing rows', async () => {
    const png = createPngEncoder(1, 2, 96);
    await png.addRows(new Uint8Array(4), 1);
    await expect(png.finish()).rejects.toThrow();
  });
});

describe('ZIP', () => {
  it('stores files with their names and a central directory', async () => {
    const zip = await zipStore([
      { name: 'a.png', data: new Blob(['hello']) },
      { name: 'b-ä.png', data: new Blob(['world!']) },
    ]);
    const bytes = new Uint8Array(await zip.arrayBuffer());
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    const end = bytes.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('hello');
    expect(text).toContain('b-ä.png');
    // CRC of "hello" in the first local header.
    expect(view.getUint32(14, true)).toBe(0x3610a686);
  });
});
