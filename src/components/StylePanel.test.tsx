import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { initialProjectState, useProject } from '../state/project';
import { StylePanel } from './StylePanel';

describe('StylePanel', () => {
  beforeEach(() => useProject.setState(initialProjectState()));

  it('selects a map style', async () => {
    const user = userEvent.setup();
    render(<StylePanel />);
    expect(screen.getByRole('button', { name: 'Print calm' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Liberty' }));
    expect(useProject.getState().renderer).toBe('ofm-liberty');
    expect(screen.getByRole('button', { name: 'Liberty' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches names, POIs and the credit', async () => {
    const user = userEvent.setup();
    render(<StylePanel />);
    await user.click(screen.getByRole('checkbox', { name: 'Place and street names' }));
    await user.click(screen.getByRole('checkbox', { name: 'Points of interest' }));
    await user.click(screen.getByRole('checkbox', { name: /Show map credits/ }));
    expect(useProject.getState()).toMatchObject({
      baseNames: false,
      basePois: false,
      credit: false,
    });
  });
});
