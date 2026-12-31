import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { initialProjectState, useProject } from '../state/project';
import { FramesStrip } from './FramesStrip';

describe('FramesStrip', () => {
  beforeEach(() => useProject.setState(initialProjectState()));

  it('adds, selects and deletes frames', async () => {
    const user = userEvent.setup();
    render(<FramesStrip />);
    expect(screen.queryByRole('button', { name: 'Delete current frame' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add frame (copy of the current one)' }));
    expect(screen.getByRole('button', { name: 'Frame 2' })).toHaveAttribute('aria-current', 'true');
    await user.click(screen.getByRole('button', { name: 'Frame 1' }));
    expect(useProject.getState().current).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Delete current frame' }));
    expect(useProject.getState().frames).toHaveLength(1);
  });

  it('"Keep map cutout" is on by default', async () => {
    const user = userEvent.setup();
    render(<FramesStrip />);
    const box = screen.getByRole('checkbox', { name: 'Keep map cutout' });
    expect(box).toBeChecked();
    await user.click(box);
    expect(useProject.getState().keepCut).toBe(false);
  });
});
