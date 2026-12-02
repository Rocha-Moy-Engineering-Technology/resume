import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBrowserNavigationPort } from '../../src/state/adapters/navigation';
import { ResumeTab } from '../../src/types/navigation';

describe('createBrowserNavigationPort integration', () => {
  beforeEach(() => {
    history.replaceState(null, '', '/');
    document.body.innerHTML = '';
  });

  afterEach(() => {
    history.replaceState(null, '', '/');
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('reads and replaces the browser URL hash without duplicating history entries', () => {
    const port = createBrowserNavigationPort();
    const initialLength = history.length;
    history.replaceState({ preserved: true }, '', '/#experience');

    expect(port.readHash()).toBe('#experience');

    port.replaceHash(ResumeTab.Portfolio);

    expect(window.location.hash).toBe('#portfolio');
    expect(port.readHash()).toBe('#portfolio');
    expect(history.length).toBe(initialLength);
    expect(history.state).toEqual({ preserved: true });
  });

  it('notifies subscribers on hashchange and popstate and stops after unsubscribe', () => {
    const port = createBrowserNavigationPort();
    const listener = vi.fn();

    const unsubscribe = port.watchHash(listener);

    window.dispatchEvent(new Event('hashchange'));
    expect(listener).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();

    window.dispatchEvent(new Event('hashchange'));
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('scrolls the registered start element into view only when scrolled past its scroll margin', () => {
    const port = createBrowserNavigationPort();

    // Safe no-op before start registration.
    expect(() => port.revealStart()).not.toThrow();

    const start = document.createElement('section');
    start.style.scrollMarginTop = '64px';
    const scrollIntoView = vi.fn();
    start.scrollIntoView = scrollIntoView;
    document.body.appendChild(start);

    const handle = port.registerStart(start);

    // Already visible below scroll-margin-top -> no scroll reset.
    vi.spyOn(start, 'getBoundingClientRect').mockReturnValue({
      top: 80,
      bottom: 400,
      left: 0,
      right: 600,
      width: 600,
      height: 320,
      x: 0,
      y: 80,
      toJSON: () => ({}),
    });
    port.revealStart();
    expect(scrollIntoView).not.toHaveBeenCalled();

    // Scrolled past top (top < scrollMarginTop) -> instant scroll reset.
    vi.spyOn(start, 'getBoundingClientRect').mockReturnValue({
      top: 20,
      bottom: 340,
      left: 0,
      right: 600,
      width: 600,
      height: 320,
      x: 0,
      y: 20,
      toJSON: () => ({}),
    });
    port.revealStart();
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: 'start',
      behavior: 'instant',
    });

    // Unset scrollMarginTop defaults to 0.
    scrollIntoView.mockClear();
    start.style.scrollMarginTop = '';
    vi.spyOn(start, 'getBoundingClientRect').mockReturnValue({
      top: -10,
      bottom: 310,
      left: 0,
      right: 600,
      width: 600,
      height: 320,
      x: 0,
      y: -10,
      toJSON: () => ({}),
    });
    port.revealStart();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);

    // Destroy unregisters the start element.
    scrollIntoView.mockClear();
    handle.destroy();
    port.revealStart();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('registers, focuses, and unregisters tab buttons safely', () => {
    const port = createBrowserNavigationPort();
    const first = document.createElement('button');
    const second = document.createElement('button');
    document.body.append(first, second);

    const firstHandle = port.registerTab(first, 0);
    const secondHandle = port.registerTab(second, 1);

    port.focusTab(1);
    expect(document.activeElement).toBe(second);

    port.focusTab(0);
    expect(document.activeElement).toBe(first);

    // Unknown index is a safe no-op.
    expect(() => port.focusTab(99)).not.toThrow();

    firstHandle.destroy();
    second.focus();
    port.focusTab(0);
    expect(document.activeElement).toBe(second);

    secondHandle.destroy();
  });
});
