import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { useGeometries } from '../state/geometries';
import { initialProjectState, useProject } from '../state/project';
import { useSearch } from '../state/search';
import { useUi } from '../state/ui';
import { ObjectEditor } from './ObjectEditor';
import { ObjectsPanel } from './ObjectsPanel';

const park = {
  osm: { type: 'W' as const, id: 42 },
  name: 'City Park',
  displayName: 'City Park, Mitte, Town',
  category: 'park',
  geometry: {
    type: 'Polygon' as const,
    coordinates: [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
      ],
    ],
  },
};

describe('Objects tab', () => {
  beforeEach(() => {
    useProject.setState(initialProjectState());
    useGeometries.setState({ byId: {} });
    useUi.setState({ editing: null, pickMode: false, drawMode: false, hover: null });
    useSearch.setState({ status: 'done', source: 'search', results: [park], query: 'park' });
  });

  it('adds a result, edits it and switches it off', async () => {
    const user = userEvent.setup();
    render(
      <>
        <ObjectsPanel />
        <ObjectEditor />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(useProject.getState().objects.map((o) => o.id)).toEqual(['W42']);
    expect(screen.getByRole('button', { name: 'On the map' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Edit City Park' }));
    const dialog = screen.getByRole('dialog', { name: 'City Park' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Dashed' }));
    expect(within(dialog).queryByRole('button', { name: 'Star' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Show as a point' }));
    expect(useProject.getState().objects[0]?.asPoint).toBe(true);
    await user.click(within(dialog).getByRole('button', { name: 'Star' }));
    expect(useProject.getState().objects[0]?.style.symbol).toBe('star');
    expect(within(dialog).queryByRole('checkbox', { name: 'Dashed' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Show as a point' }));
    expect(useProject.getState().objects[0]?.style.dash).toBe(true);
    const label = within(dialog).getByRole('textbox', { name: 'Label text' });
    await user.clear(label);
    await user.type(label, 'The park');
    expect(useProject.getState().objects[0]?.label.text).toBe('The park');
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Hide in this frame' }));
    expect(useProject.getState().frames[0]?.hidden).toEqual(['W42']);
  });

  it('adds a free label and opens its editor', async () => {
    const user = userEvent.setup();
    render(
      <>
        <ObjectsPanel />
        <ObjectEditor />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'Free label' }));
    const [label] = useProject.getState().objects;
    expect(label?.kind).toBe('label');
    expect(screen.getByRole('dialog', { name: 'New label' })).toBeInTheDocument();
  });

  it('previews a result and brightens an added object while hovering', async () => {
    const user = userEvent.setup();
    render(<ObjectsPanel />);
    await user.hover(screen.getByText('City Park'));
    expect(useUi.getState().hover).toMatchObject({ kind: 'place', place: { name: 'City Park' } });
    await user.unhover(screen.getByText('City Park'));
    expect(useUi.getState().hover).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Add' }));
    const row = screen.getByRole('button', { name: 'Edit City Park' }).closest('li') as HTMLElement;
    await user.hover(row);
    expect(useUi.getState().hover).toEqual({ kind: 'object', id: 'W42' });
  });

  it('toggles pick mode', async () => {
    const user = userEvent.setup();
    render(<ObjectsPanel />);
    await user.click(screen.getByRole('button', { name: 'Pick from the map' }));
    expect(useUi.getState().pickMode).toBe(true);
  });
});
