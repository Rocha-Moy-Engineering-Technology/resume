import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeContactPort } from '../../src/__tests__/fakes/contact';
import ContactModal from '../../src/state/adapters/inbound/ContactModal.svelte';
import { createBrowserModalPort } from '../../src/state/adapters/modal';
import { ModalState } from '../../src/types/modal';
import {
  installDialogPolyfill,
  type DialogFixture,
} from './helpers/browserDom';

describe('createBrowserModalPort integration', () => {
  let dialogFixture: DialogFixture;

  beforeEach(() => {
    document.body.innerHTML = '';
    document.body.style.overflow = '';
    dialogFixture = installDialogPolyfill();
  });

  afterEach(() => {
    dialogFixture.restore();
    document.body.innerHTML = '';
    document.body.style.overflow = '';
  });

  it('returns early on Tab and Shift+Tab when dialog has no focusable controls', () => {
    const dialog = document.createElement('dialog');
    const disabledButton = document.createElement('button');
    disabledButton.disabled = true;
    dialog.appendChild(disabledButton);
    document.body.appendChild(dialog);

    const handle = createBrowserModalPort().activate(dialog);
    const tabEvent = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    dialog.dispatchEvent(tabEvent);
    expect(tabEvent.defaultPrevented).toBe(false);

    const shiftTabEvent = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    dialog.dispatchEvent(shiftTabEvent);
    expect(shiftTabEvent.defaultPrevented).toBe(false);

    handle.destroy();
  });

  it('cycles Tab and Shift+Tab cleanly across enabled focusable controls and wraps at ends', () => {
    const dialog = document.createElement('dialog');
    const first = document.createElement('button');
    const disabled = document.createElement('input');
    disabled.disabled = true;
    const second = document.createElement('input');
    const third = document.createElement('a');
    third.href = 'https://example.com';
    const fourth = document.createElement('div');
    fourth.tabIndex = 0;
    dialog.append(first, disabled, second, third, fourth);
    document.body.appendChild(dialog);

    const handle = createBrowserModalPort().activate(dialog);
    first.focus();

    const pressTab = (shiftKey = false) => {
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey,
        bubbles: true,
        cancelable: true,
      });
      dialog.dispatchEvent(event);
      return event;
    };

    expect(pressTab().defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(second);

    pressTab();
    expect(document.activeElement).toBe(third);

    pressTab();
    expect(document.activeElement).toBe(fourth);

    // Wraps from last back to first.
    pressTab();
    expect(document.activeElement).toBe(first);

    // Shift+Tab wraps from first back to last.
    expect(pressTab(true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(fourth);

    pressTab(true);
    expect(document.activeElement).toBe(third);

    handle.destroy();
  });

  it('focuses first control on Tab and last control on Shift+Tab when focus starts outside controls', () => {
    const dialog = document.createElement('dialog');
    const first = document.createElement('button');
    const middle = document.createElement('input');
    const last = document.createElement('textarea');
    dialog.append(first, middle, last);
    document.body.appendChild(dialog);

    const handle = createBrowserModalPort().activate(dialog);

    // Focus sits outside controls (on body).
    document.body.focus();
    const tabEvent = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    dialog.dispatchEvent(tabEvent);
    expect(tabEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    // Move focus back outside controls (blur to body).
    first.blur();
    const shiftTabEvent = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    dialog.dispatchEvent(shiftTabEvent);
    expect(shiftTabEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    handle.destroy();
  });

  it('leaves non-Tab keys such as Escape unprevented and restores overflow and opener focus on destroy', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    document.body.style.overflow = 'auto';

    const dialog = document.createElement('dialog');
    const inner = document.createElement('button');
    dialog.appendChild(inner);
    document.body.appendChild(dialog);

    const handle = createBrowserModalPort().activate(dialog);
    expect(dialogFixture.showModal).toHaveBeenCalledOnce();
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    inner.focus();
    const escapeEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    dialog.dispatchEvent(escapeEvent);
    expect(escapeEvent.defaultPrevented).toBe(false);

    handle.destroy();
    expect(dialogFixture.close).toHaveBeenCalledOnce();
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.body.style.overflow).toBe('auto');
    expect(document.activeElement).toBe(opener);

    // Listener was removed so Tab no longer prevents default after destroy.
    const postDestroyTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    dialog.dispatchEvent(postDestroyTab);
    expect(postDestroyTab.defaultPrevented).toBe(false);
  });

  it('does not throw or move focus if opener was removed before destroy', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();

    const dialog = document.createElement('dialog');
    document.body.appendChild(dialog);

    const handle = createBrowserModalPort().activate(dialog);
    opener.remove();

    expect(() => handle.destroy()).not.toThrow();
    expect(document.activeElement).not.toBe(opener);
  });

  it('closes ContactModal on Escape cancel and restores opener focus through the real browser modal adapter', async () => {
    const opener = document.createElement('button');
    opener.textContent = 'Open';
    document.body.appendChild(opener);
    opener.focus();

    let closed = false;
    const { rerender } = render(ContactModal, {
      props: {
        state: ModalState.Open,
        onclose: () => {
          closed = true;
        },
        contactPort: new FakeContactPort(),
        modalPort: createBrowserModalPort(),
      },
    });

    const dialog = screen.getByRole('dialog');
    expect(document.body.style.overflow).toBe('hidden');

    // Native modal dialogs emit a cancelable 'cancel' event on Escape.
    const cancelEvent = new Event('cancel', { cancelable: true });
    await fireEvent(dialog, cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(closed).toBe(true);

    await rerender({
      state: ModalState.Closed,
      onclose: () => {
        closed = true;
      },
      contactPort: new FakeContactPort(),
      modalPort: createBrowserModalPort(),
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(opener);
  });
});
