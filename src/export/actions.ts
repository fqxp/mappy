import type { Frame, ProjectState } from '../state/project';
import { exportSize, type Unit } from './layout';
import { renderFrame } from './render';
import { zipStore } from './zip';

export type ExportRequest = {
  project: ProjectState;
  frames: { frame: Frame; name: string }[];
  width: number;
  unit: Unit;
  dpi: number;
  lang: string;
  /** Base of the file name, e.g. the project name. */
  baseName: string;
  signal?: AbortSignal;
  onProgress?: (share: number, frameIndex: number) => void;
};

/** Letters, digits, dashes: safe on every file system. */
export function fileSafe(name: string): string {
  const s = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return s || 'map';
}

/** One frame as a PNG, several frames as a ZIP of PNGs (numbered, in frame order). */
export async function exportFrames(req: ExportRequest): Promise<{ blob: Blob; filename: string }> {
  const base = fileSafe(req.baseName);
  const pngs: { name: string; data: Blob }[] = [];
  for (const [i, { frame, name }] of req.frames.entries()) {
    const blob = await renderFrame({
      project: req.project,
      frame,
      size: exportSize(frame.cut, req.width, req.unit, req.dpi),
      lang: req.lang,
      signal: req.signal,
      onProgress: (share) => req.onProgress?.((i + share) / req.frames.length, i),
    });
    const num = String(i + 1).padStart(2, '0');
    pngs.push({ name: `${base}-${num}-${fileSafe(name)}.png`, data: blob });
  }
  const only = pngs[0];
  if (pngs.length === 1 && only) return { blob: only.data, filename: `${base}.png` };
  return { blob: await zipStore(pngs), filename: `${base}.zip` };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
