import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useExportSettings } from '../state/exportSettings';
import { type Frame, initialProjectState, useProject } from '../state/project';
import { ExportDialog } from './ExportDialog';

const exportFrames = vi.fn(async (_req: unknown) => ({
  blob: new Blob(['png']),
  filename: 'map.png',
}));
const downloadBlob = vi.fn();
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
    frames: Array.from({ length: frames }, (_, i) => ({ ...frame, id: `f${i}` })),
  });
}

describe('Export dialog', () => {
  beforeEach(() => {
    useExportSettings.setState({
      width: 254,
      unit: 'mm',
      dpi: 300,
      customDpi: false,
      allFrames: false,
    });
    exportFrames.mockClear();
    downloadBlob.mockClear();
  });

  it('shows the pixel size from width, dpi and the cutout shape', async () => {
    setup();
    const user = userEvent.setup();
    render(<ExportDialog onClose={() => {}} />);
    expect(screen.getByText(/3000 × 1500 px/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '600' }));
    expect(screen.getByText(/6000 × 3000 px/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Screen (150)' }));
    expect(screen.getByText(/1500 × 750 px/)).toBeInTheDocument();
  });

  it('converts the width when the unit changes and fits paper', async () => {
    setup();
    const user = userEvent.setup();
    render(<ExportDialog onClose={() => {}} />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unit' }), 'in');
    expect(screen.getByRole('textbox', { name: 'Width' })).toHaveValue('10');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unit' }), 'mm');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Fit to paper…' }), 'a4');
    expect(screen.getByRole('textbox', { name: 'Width' })).toHaveValue('277');
  });

  it('refuses sizes that are too large', async () => {
    setup();
    const user = userEvent.setup();
    render(<ExportDialog onClose={() => {}} />);
    const width = screen.getByRole('textbox', { name: 'Width' });
    await user.clear(width);
    await user.type(width, '2000');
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
    const req = exportFrames.mock.calls[0]?.[0] as { frames: unknown[]; dpi: number };
    expect(req.frames).toHaveLength(3);
    expect(req.dpi).toBe(300);
  });
});
