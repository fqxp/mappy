import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Frame, initialProjectState, useProject } from '../state/project';
import { ExportDialog } from './ExportDialog';

const exportFrames = vi.fn(async (_req: unknown) => ({
  blob: new Blob(['png']),
  filename: 'map.png',
}));
const downloadBlob = vi.fn();
vi.mock('../export/render', () => ({
  renderPreview: vi.fn(async () => document.createElement('canvas')),
}));

vi.mock('../export/actions', () => ({
  exportFrames: (req: unknown) => exportFrames(req),
  downloadBlob: (...a: unknown[]) => downloadBlob(...a),
}));

function setup(frames = 1) {
  const s = initialProjectState();
  const f = s.frames[0] as Frame;
  // 2:1 cutout
  const frame: Frame = { ...f, cut: { ...f.cut, w: 0.002, h: 0.001 } };
  useProject.setState({
    ...s,
    exportSettings: {
      target: 'a4l',
      printDpi: 300,
      width: 254,
      unit: 'mm',
      dpi: 300,
      allFrames: false,
      detail: 0,
    },
    frames: Array.from({ length: frames }, (_, i) => ({ ...frame, id: `f${i}` })),
  });
}

const target = () => screen.getByRole('combobox', { name: 'Export for' });

describe('Export dialog', () => {
  beforeEach(() => {
    exportFrames.mockClear();
    downloadBlob.mockClear();
  });

  it('shows size, resolution and megapixels for a print target', async () => {
    setup();
    const user = userEvent.setup();
    render(<ExportDialog onClose={() => {}} />);
    expect(screen.getByText('297 × 149 mm (3508 × 1754 px)')).toBeInTheDocument();
    expect(screen.getByText('300 dpi')).toBeInTheDocument();
    expect(screen.getByText('6.2 MP')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /600 dpi/ }));
    expect(screen.getByText('297 × 149 mm (7016 × 3508 px)')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Width' })).not.toBeInTheDocument();
  });

  it('has a fixed presentation size without dpi choice', async () => {
    setup();
    const user = userEvent.setup();
    render(<ExportDialog onClose={() => {}} />);
    await user.selectOptions(target(), 'presentation');
    expect(screen.getByText('1920 × 960 px')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /dpi/ })).not.toBeInTheDocument();
  });

  it('asks for width and dpi only for a custom size', async () => {
    setup();
    const user = userEvent.setup();
    render(<ExportDialog onClose={() => {}} />);
    await user.selectOptions(target(), 'custom');
    expect(screen.getByText('254 × 127 mm (3000 × 1500 px)')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unit' }), 'in');
    expect(screen.getByRole('textbox', { name: 'Width' })).toHaveValue('10');
    const width = screen.getByRole('textbox', { name: 'Width' });
    await user.clear(width);
    await user.type(width, '200');
    expect(screen.getByRole('alert')).toHaveTextContent('Too large');
    expect(screen.getByRole('button', { name: 'Export PNG' })).toBeDisabled();
  });

  it('exports all frames as a ZIP when asked', async () => {
    setup(3);
    const user = userEvent.setup();
    render(<ExportDialog onClose={() => {}} />);
    await user.click(screen.getByRole('radio', { name: 'All 3 frames (ZIP of PNGs)' }));
    await user.click(screen.getByRole('button', { name: 'Export ZIP' }));
    await vi.waitFor(() => expect(downloadBlob).toHaveBeenCalled());
    const req = exportFrames.mock.calls[0]?.[0] as {
      frames: unknown[];
      size: { target: string; printDpi: number };
    };
    expect(req.frames).toHaveLength(3);
    expect(req.size).toMatchObject({ target: 'a4l', printDpi: 300 });
  });

  it('passes the detail level and shows a preview', async () => {
    setup();
    const user = userEvent.setup();
    render(<ExportDialog onClose={() => {}} />);
    expect(screen.getByText('The middle of the export at printed size.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'More' }));
    await user.click(screen.getByRole('button', { name: 'Export PNG' }));
    await vi.waitFor(() => expect(downloadBlob).toHaveBeenCalled());
    expect(exportFrames.mock.calls[0]?.[0]).toMatchObject({ detail: 1 });
  });
});

describe('Export settings', () => {
  it('belong to the project and start with the screen size', async () => {
    useProject.setState(initialProjectState());
    expect(useProject.getState().exportSettings.target).toBe('presentation');
    useProject.getState().setExportSettings({ target: 'a3p' });
    const { toFile, parseFile } = await import('../state/persistence');
    const back = parseFile(JSON.parse(JSON.stringify(toFile(useProject.getState()))));
    expect(back?.exportSettings.target).toBe('a3p');
    // Files from before keep working, with the defaults.
    const old = toFile(useProject.getState()) as { project: Record<string, unknown> };
    delete old.project.exportSettings;
    expect(parseFile(old)?.exportSettings.target).toBe('presentation');
  });
});
