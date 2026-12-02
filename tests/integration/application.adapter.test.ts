import { fireEvent, screen } from '@testing-library/svelte';
import { unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startBrowserApplication } from '../../src/state/adapters/application';
import { THEME_ATTRIBUTE, THEME_STORAGE_KEY } from '../../src/types/theme';
import {
  installDialogPolyfill,
  installLocalStorage,
  type DialogFixture,
  type StorageFixture,
} from './helpers/browserDom';

describe('startBrowserApplication integration', () => {
  let dialogFixture: DialogFixture;
  let storageFixture: StorageFixture;
  let instance: ReturnType<typeof startBrowserApplication> | undefined;

  beforeEach(() => {
    instance = undefined;
    document.body.innerHTML = '';
    document.body.style.overflow = '';
    document.documentElement.removeAttribute(THEME_ATTRIBUTE);
    document.documentElement.removeAttribute('lang');
    storageFixture = installLocalStorage();
    dialogFixture = installDialogPolyfill();
    history.replaceState(null, '', '/');
  });

  afterEach(async () => {
    if (instance) {
      await unmount(instance);
      instance = undefined;
    }
    dialogFixture.restore();
    storageFixture.restore();
    document.body.innerHTML = '';
    document.body.style.overflow = '';
    document.documentElement.removeAttribute(THEME_ATTRIBUTE);
    document.documentElement.removeAttribute('lang');
    history.replaceState(null, '', '/');
    vi.restoreAllMocks();
  });

  it('throws when the #app mount point is missing', () => {
    expect(() => startBrowserApplication()).toThrow(
      'Missing application mount point'
    );
  });

  it('wires all production browser adapters for English and handles theme, tab, and modal interactions', async () => {
    const root = document.createElement('div');
    root.id = 'app';
    document.body.appendChild(root);

    instance = startBrowserApplication();

    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.getAttribute(THEME_ATTRIBUTE)).toBe(
      'light'
    );

    // Real clock adapter formats dated download filename.
    const download = screen.getByRole('link', { name: 'Download Resume' });
    expect(download).toHaveAttribute('href', '/resume.pdf');
    expect(download).toHaveAttribute(
      'download',
      expect.stringMatching(/^PHRMOY_RESUME_rev\d{8}\.pdf$/)
    );

    // Real theme adapter persists preference to localStorage and updates <html>.
    await fireEvent.click(
      screen.getByRole('button', { name: 'Switch to dark theme' })
    );
    expect(storageFixture.storage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement.getAttribute(THEME_ATTRIBUTE)).toBe('dark');

    // Real navigation adapter updates URL hash when switching tabs.
    await fireEvent.click(screen.getByRole('tab', { name: 'Portfolio' }));
    expect(window.location.hash).toBe('#portfolio');

    // Real modal adapter activates dialog, locks scroll, and restores focus on close.
    const contactButton = screen.getByRole('button', { name: 'Contact' });
    contactButton.focus();
    await fireEvent.click(contactButton);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');

    await fireEvent.click(
      screen.getByRole('button', { name: 'Close contact form' })
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(contactButton);
  });

  it('selects Portuguese from ?lang=pt-BR and falls back to English for unsupported values', async () => {
    const root = document.createElement('div');
    root.id = 'app';
    document.body.appendChild(root);

    history.replaceState(null, '', '/?lang=pt-BR');
    instance = startBrowserApplication();

    expect(document.documentElement.lang).toBe('pt-BR');
    expect(
      screen.getByRole('link', { name: 'Baixar currículo' })
    ).toHaveAttribute('href', '/resume-pt.pdf');
    expect(screen.getByRole('button', { name: 'Contato' })).toBeInTheDocument();

    await unmount(instance);
    instance = undefined;

    history.replaceState(null, '', '/?lang=fr');
    instance = startBrowserApplication();

    expect(document.documentElement.lang).toBe('en');
    expect(
      screen.getByRole('link', { name: 'Download Resume' })
    ).toHaveAttribute('href', '/resume.pdf');
  });
});
