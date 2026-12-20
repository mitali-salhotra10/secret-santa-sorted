// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { createApiHandler } from '../server/app.ts';
import { MemoryExchangeStore } from '../server/store.ts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function submitForm(form: HTMLFormElement) {
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  });
  Object.defineProperty(window, 'scrollTo', {
    configurable: true,
    writable: true,
    value: vi.fn()
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.restoreAllMocks();
});

describe('Product cleanup and double-submit safety regressions', () => {
  it('excludes the evaluator Proof page from user navigation and does not query benchmark APIs on mount', async () => {
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false
    });
    const requestedUrls: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      requestedUrls.push(url);
      const parsed = new URL(url, 'http://localhost');
      const headers: Record<string, string | undefined> = {};
      if (init?.headers) {
        for (const [k, v] of new Headers(init.headers).entries()) headers[k] = v;
      }
      const res = await api({
        method: (init?.method ?? 'GET').toUpperCase(),
        path: parsed.pathname,
        headers,
        body: typeof init?.body === 'string' && init.body.length > 0 ? JSON.parse(init.body) : undefined
      });
      return new Response(res.body === null ? null : JSON.stringify(res.body), {
        status: res.status,
        headers: res.headers
      });
    });

    await act(async () => {
      root.render(<App />);
    });

    const navLabels = [...container.querySelectorAll('.world-nav-item')].map(el =>
      el.textContent?.trim()
    );
    expect(navLabels).toEqual(['Courtyard', 'Village', 'Host Atelier', 'Gift Chamber']);

    const workspaceTabs = [...container.querySelectorAll('[role="tab"]')].map(el =>
      el.textContent?.trim()
    );
    expect(workspaceTabs).toEqual(['Host a Swap', 'Open My Gift Box']);
    expect(requestedUrls.some(url => url.includes('benchmarks'))).toBe(false);
  });

  it('prevents duplicate POST /api/exchanges requests when Create New Swap is submitted twice while pending', async () => {
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false
    });

    let resolveCreateHold!: () => void;
    const createHold = new Promise<void>(resolve => {
      resolveCreateHold = resolve;
    });
    let createCallCount = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      const parsed = new URL(url, 'http://localhost');
      if (parsed.pathname === '/api/exchanges' && (init?.method ?? 'GET').toUpperCase() === 'POST') {
        createCallCount += 1;
        await createHold;
      }
      const headers: Record<string, string | undefined> = {};
      if (init?.headers) {
        for (const [k, v] of new Headers(init.headers).entries()) headers[k] = v;
      }
      const res = await api({
        method: (init?.method ?? 'GET').toUpperCase(),
        path: parsed.pathname,
        headers,
        body: typeof init?.body === 'string' && init.body.length > 0 ? JSON.parse(init.body) : undefined
      });
      return new Response(res.body === null ? null : JSON.stringify(res.body), {
        status: res.status,
        headers: res.headers
      });
    });

    await act(async () => {
      root.render(<App />);
    });

    const nameInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="e.g. Cozy House Swap"]'
    )!;
    const form = nameInput.closest('form')!;
    const submitBtn = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;

    await act(async () => {
      setInputValue(nameInput, 'Single Swap Test');
    });

    await act(async () => {
      submitForm(form);
    });
    expect(submitBtn.disabled).toBe(true);

    await act(async () => {
      submitForm(form);
    });
    expect(createCallCount).toBe(1);

    await act(async () => {
      resolveCreateHold();
    });
    expect(createCallCount).toBe(1);
    expect(container.textContent).toContain('Created "Single Swap Test"!');
  });
});
