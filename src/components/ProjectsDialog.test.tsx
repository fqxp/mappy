import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { objectFromPlace } from '../objects/actions';
import { loadIndex, saveProject } from '../state/persistence';
import { initialProjectState, useProject } from '../state/project';
import { useUi } from '../state/ui';
import { ProjectsDialog } from './ProjectsDialog';

vi.mock('../objects/outlines', () => ({ loadOutlines: vi.fn(async () => {}) }));

const park = objectFromPlace(
  {
    osm: { type: 'W', id: 42 },
    name: 'Park',
    displayName: 'Park',
    category: 'park',
    geometry: { type: 'Point', coordinates: [0, 0] },
  },
  0,
);

describe('Projects dialog', () => {
  beforeEach(() => {
    localStorage.clear();
    useProject.setState(initialProjectState());
    useUi.setState({ toast: null });
  });

  it('saves the current project under a name', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ProjectsDialog onClose={onClose} />);
    const name = screen.getByRole('textbox', { name: 'Save current project as' });
    await user.type(name, 'Walking tour');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(loadIndex().map((e) => e.name)).toEqual(['Walking tour']);
    expect(useProject.getState().name).toBe('Walking tour');
    expect(useUi.getState().toast?.text).toBe('Saved “Walking tour”');
    expect(onClose).toHaveBeenCalled();
  });

  it('asks before discarding unsaved work, then opens the saved project', async () => {
    const user = userEvent.setup();
    saveProject({ ...initialProjectState(), id: 'other', name: 'Other map' });
    useProject.setState({ ...initialProjectState(), objects: [park] });
    render(<ProjectsDialog onClose={() => {}} />);
    const row = screen.getByText('Other map').closest('li') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: 'Open' }));
    expect(useProject.getState().name).toBe('');
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(useProject.getState()).toMatchObject({ id: 'other', name: 'Other map' });
  });

  it('deletes a saved project after confirming', async () => {
    const user = userEvent.setup();
    saveProject({ ...initialProjectState(), id: 'x', name: 'Old map' });
    render(<ProjectsDialog onClose={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Delete Old map' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(loadIndex()).toEqual([]);
    expect(screen.getByText('No saved projects yet.')).toBeInTheDocument();
  });

  it('opens a downloaded file and rejects other files', async () => {
    const user = userEvent.setup();
    render(<ProjectsDialog onClose={() => {}} />);
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    await user.upload(input, new File(['{"nope":1}'], 'x.json', { type: 'application/json' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This file is not a Mappy project.');

    const { toFile } = await import('../state/persistence');
    const file = toFile({ ...initialProjectState(), id: 'imp', name: 'Imported' });
    await user.upload(
      input,
      new File([JSON.stringify(file)], 'm.json', { type: 'application/json' }),
    );
    await vi.waitFor(() => expect(useProject.getState().name).toBe('Imported'));
  });
});
