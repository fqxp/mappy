import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';

// MapLibre needs WebGL, which jsdom lacks; the map itself is checked in the browser.
vi.mock('./map/MapView', () => ({ default: () => <div data-testid="map" /> }));

describe('App shell', () => {
  it('switches the language from the ⋮ menu', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'More' }));
    const menu = screen.getByRole('menu');
    // jsdom reports en-US, so "Browser setting" resolves to English
    expect(
      within(menu).getByRole('menuitemradio', { name: 'Browser setting (English)' }),
    ).toHaveAttribute('aria-checked', 'true');
    await user.click(within(menu).getByRole('menuitemradio', { name: 'Deutsch' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mehr' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('de');
  });

  it('closes the menu with Escape and returns focus', async () => {
    const user = userEvent.setup();
    render(<App />);
    const button = screen.getByRole('button', { name: 'More' });
    await user.click(button);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('shows the About dialog with author, repository and licenses', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(screen.getByRole('menuitem', { name: 'About Mappy' }));
    const dialog = screen.getByRole('dialog', { name: 'Mappy' });
    expect(within(dialog).getByText('Frank Ploss')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'github.com/fqxp/mappy' })).toHaveAttribute(
      'href',
      'https://github.com/fqxp/mappy',
    );
    expect(within(dialog).getByText('MapLibre GL JS')).toBeInTheDocument();
    expect(within(dialog).getAllByText('BSD-3-Clause').length).toBeGreaterThan(0);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('toggles dark mode and remembers it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('mappy:settings') ?? '{}').theme).toBe('dark');
  });
});
