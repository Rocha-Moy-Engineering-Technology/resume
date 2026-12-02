import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBrowserThemePort } from '../../src/state/adapters/theme';
import {
  DARK_SCHEME_QUERY,
  SystemScheme,
  THEME_ATTRIBUTE,
  THEME_STORAGE_KEY,
  Theme,
  ThemePreference,
} from '../../src/types/theme';
import { installLocalStorage, type StorageFixture } from './helpers/browserDom';

function createControllableMediaQuery(initialMatches: boolean) {
  const target = new EventTarget();
  const query = {
    matches: initialMatches,
    media: DARK_SCHEME_QUERY,
    onchange: null,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  };

  function emitChange(matches: boolean): void {
    query.matches = matches;
    const event = new Event('change');
    Object.defineProperty(event, 'matches', { value: matches });
    target.dispatchEvent(event);
  }

  return { query, emitChange };
}

describe('createBrowserThemePort integration', () => {
  const originalMatchMedia = window.matchMedia;
  let storageFixture: StorageFixture;

  beforeEach(() => {
    storageFixture = installLocalStorage();
    document.documentElement.removeAttribute(THEME_ATTRIBUTE);
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    storageFixture.restore();
    document.documentElement.removeAttribute(THEME_ATTRIBUTE);
    vi.restoreAllMocks();
  });

  it('reads and writes theme preferences using localStorage', () => {
    const port = createBrowserThemePort();

    expect(port.readPreference()).toBe(ThemePreference.System);

    port.writePreference(ThemePreference.Dark);
    expect(storageFixture.storage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(port.readPreference()).toBe(ThemePreference.Dark);

    port.writePreference(ThemePreference.Light);
    expect(storageFixture.storage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(port.readPreference()).toBe(ThemePreference.Light);

    storageFixture.storage.setItem(THEME_STORAGE_KEY, 'corrupted-value');
    expect(port.readPreference()).toBe(ThemePreference.System);
  });

  it('falls back gracefully when localStorage methods or getter throw SecurityError', () => {
    vi.spyOn(storageFixture.storage, 'getItem').mockImplementation(() => {
      throw new DOMException('Storage blocked', 'SecurityError');
    });
    vi.spyOn(storageFixture.storage, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage blocked', 'SecurityError');
    });

    const port = createBrowserThemePort();

    expect(port.readPreference()).toBe(ThemePreference.System);
    expect(() => port.writePreference(ThemePreference.Dark)).not.toThrow();

    // Also verify when accessing window.localStorage itself throws (strict privacy mode).
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Storage access denied', 'SecurityError');
      },
    });
    expect(port.readPreference()).toBe(ThemePreference.System);
    expect(() => port.writePreference(ThemePreference.Light)).not.toThrow();
  });

  it('reads and watches OS color-scheme changes through matchMedia', () => {
    const { query, emitChange } = createControllableMediaQuery(true);
    const matchMediaSpy = vi
      .fn()
      .mockReturnValue(query as unknown as MediaQueryList);
    window.matchMedia = matchMediaSpy;

    const port = createBrowserThemePort();

    expect(matchMediaSpy).toHaveBeenCalledWith(DARK_SCHEME_QUERY);
    expect(port.readSystemScheme()).toBe(SystemScheme.Dark);

    const observed: SystemScheme[] = [];
    const unsubscribe = port.watchSystemScheme((scheme) =>
      observed.push(scheme)
    );

    emitChange(false);
    expect(port.readSystemScheme()).toBe(SystemScheme.Light);
    expect(observed).toEqual([SystemScheme.Light]);

    emitChange(true);
    expect(observed).toEqual([SystemScheme.Light, SystemScheme.Dark]);

    unsubscribe();
    emitChange(false);
    expect(observed).toEqual([SystemScheme.Light, SystemScheme.Dark]);
  });

  it('applies the active theme to the document root attribute', () => {
    const port = createBrowserThemePort();

    port.applyTheme(Theme.Dark);
    expect(document.documentElement.getAttribute(THEME_ATTRIBUTE)).toBe('dark');

    port.applyTheme(Theme.Light);
    expect(document.documentElement.getAttribute(THEME_ATTRIBUTE)).toBe(
      'light'
    );
  });
});
