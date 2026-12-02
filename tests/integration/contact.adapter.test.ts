import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBrowserContactPort } from '../../src/state/adapters/contact';
import { CONTACT_REQUEST_TIMEOUT_MS } from '../../src/types/contact';

const SAMPLE_FORM = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  message: 'Interested in collaborating on a systems project.',
};

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('createBrowserContactPort integration', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sends a JSON POST request with AbortSignal and reports true on valid confirmation', async () => {
    let capturedUrl: RequestInfo | URL | undefined;
    let capturedInit: RequestInit | undefined;

    globalThis.fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = input;
        capturedInit = init;
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    ) as typeof fetch;

    const port = createBrowserContactPort();
    const completion = new Promise<boolean>((resolve) => {
      port.submit(SAMPLE_FORM, resolve);
    });

    expect(await completion).toBe(true);
    expect(capturedUrl).toBe('https://api.web3forms.com/submit');
    expect(capturedInit?.method).toBe('POST');
    expect(capturedInit?.headers).toEqual({
      'Content-Type': 'application/json',
    });
    expect(capturedInit?.signal).toBeInstanceOf(AbortSignal);
    expect(capturedInit?.signal?.aborted).toBe(false);

    const payload = JSON.parse(String(capturedInit?.body));
    expect(payload).toMatchObject(SAMPLE_FORM);
    expect(typeof payload.access_key).toBe('string');
    expect(payload.access_key.length).toBeGreaterThan(0);
  });

  it('reports false on HTTP error statuses even when body claims success', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({ success: true }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const port = createBrowserContactPort();
    const result = await new Promise<boolean>((resolve) => {
      port.submit(SAMPLE_FORM, resolve);
    });

    expect(result).toBe(false);
  });

  it('reports false on malformed JSON or non-boolean success payloads', async () => {
    const port = createBrowserContactPort();

    globalThis.fetch = vi.fn(async () => {
      return new Response('<html>Bad Gateway</html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      });
    }) as typeof fetch;
    expect(
      await new Promise<boolean>((resolve) => port.submit(SAMPLE_FORM, resolve))
    ).toBe(false);

    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({ success: 'true' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;
    expect(
      await new Promise<boolean>((resolve) => port.submit(SAMPLE_FORM, resolve))
    ).toBe(false);
  });

  it('aborts the in-flight request after the 15-second timeout and reports false', async () => {
    vi.useFakeTimers();
    let capturedSignal: AbortSignal | undefined;

    globalThis.fetch = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          capturedSignal = init?.signal ?? undefined;
          capturedSignal?.addEventListener('abort', () => {
            reject(
              new DOMException('The operation was aborted.', 'AbortError')
            );
          });
        })
    ) as typeof fetch;

    const complete = vi.fn();
    createBrowserContactPort().submit(SAMPLE_FORM, complete);

    await vi.advanceTimersByTimeAsync(CONTACT_REQUEST_TIMEOUT_MS - 1);
    expect(capturedSignal?.aborted).toBe(false);
    expect(complete).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await flushMicrotasks();

    expect(capturedSignal?.aborted).toBe(true);
    expect(complete).toHaveBeenCalledWith(false);
  });

  it('aborts the request immediately when cancel() is invoked and clears the timeout', async () => {
    vi.useFakeTimers();
    let capturedSignal: AbortSignal | undefined;

    globalThis.fetch = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          capturedSignal = init?.signal ?? undefined;
          capturedSignal?.addEventListener('abort', () => {
            reject(
              new DOMException('The operation was aborted.', 'AbortError')
            );
          });
        })
    ) as typeof fetch;

    const complete = vi.fn();
    const request = createBrowserContactPort().submit(SAMPLE_FORM, complete);

    expect(capturedSignal?.aborted).toBe(false);
    request.cancel();
    await flushMicrotasks();

    expect(capturedSignal?.aborted).toBe(true);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledWith(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
