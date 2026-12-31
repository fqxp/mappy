import { useEffect, useRef, useState } from 'react';
import { CSS_DPI, type ExportSize } from '../export/layout';
import { useT } from '../i18n';
import { currentFrame, useProject } from '../state/project';

const BOX_HEIGHT = 220;
const DEBOUNCE_MS = 400;

type State = 'loading' | 'ready' | 'error';

/**
 * The middle of the export at its printed size (1 CSS px = 1/96 in), with every setting applied.
 * What is drawn only depends on the physical size and the detail, not on the dpi, so the preview
 * is rendered at this screen's pixel density: much faster, same content.
 */
export function ExportPreview({ size, detail }: { size: ExportSize; detail: number }) {
  const { t, lang } = useT();
  const boxRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>('loading');
  const project = useProject();
  const frame = currentFrame(project);
  // Everything that changes the picture, as one key.
  const key = JSON.stringify([
    size.width / size.pixelRatio,
    size.height / size.pixelRatio,
    detail,
    frame,
    project.objects,
    project.renderer,
    project.baseNames,
    project.basePois,
    project.credit,
    project.windRose,
    lang,
  ]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` covers project, frame and size
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const controller = new AbortController();
    setState('loading');
    const timer = setTimeout(async () => {
      try {
        const { renderPreview } = await import('../export/render');
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const dpi = Math.round(CSS_DPI * dpr);
        const scale = dpi / size.dpi;
        const previewSize: ExportSize = {
          width: Math.max(1, Math.round(size.width * scale)),
          height: Math.max(1, Math.round(size.height * scale)),
          dpi,
          pixelRatio: dpi / CSS_DPI,
        };
        const canvas = await renderPreview(
          { project, frame, size: previewSize, detail, lang, signal: controller.signal },
          box.clientWidth * dpr,
          BOX_HEIGHT * dpr,
        );
        if (controller.signal.aborted) return;
        canvas.className = 'export-preview-canvas';
        canvas.style.width = `${canvas.width / dpr}px`;
        canvas.style.height = `${canvas.height / dpr}px`;
        box.querySelector('canvas')?.remove();
        box.append(canvas);
        setState('ready');
      } catch {
        if (!controller.signal.aborted) setState('error');
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key]);

  return (
    <figure className="export-preview">
      <div ref={boxRef} className="export-preview-box" style={{ height: BOX_HEIGHT }}>
        {state !== 'ready' && (
          <span className="export-preview-status muted small" role="status">
            {state === 'loading' ? t.exportDialog.previewLoading : t.exportDialog.previewError}
          </span>
        )}
      </div>
      <figcaption className="muted small">{t.exportDialog.previewCaption}</figcaption>
    </figure>
  );
}
