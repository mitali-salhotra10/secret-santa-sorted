// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { createApiHandler } from '../server/app';
import { MemoryExchangeStore } from '../server/store';
import type { ExchangeView } from '../server/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

type PropertySnapshot = {
  target: object;
  key: PropertyKey;
  descriptor: PropertyDescriptor | undefined;
};

const savedDescriptors: PropertySnapshot[] = [];

function overrideProperty(target: object, key: PropertyKey, value: unknown) {
  savedDescriptors.push({
    target,
    key,
    descriptor: Object.getOwnPropertyDescriptor(target, key)
  });
  Object.defineProperty(target, key, {
    configurable: true,
    writable: true,
    value
  });
}

function restoreOverriddenProperties() {
  while (savedDescriptors.length > 0) {
    const entry = savedDescriptors.pop()!;
    if (entry.descriptor) {
      Object.defineProperty(entry.target, entry.key, entry.descriptor);
    } else {
      Reflect.deleteProperty(entry.target, entry.key);
    }
  }
}

function mockBrowserGlobals() {
  overrideProperty(
    window,
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  );

  if (typeof window.IntersectionObserver === 'undefined') {
    class MockIntersectionObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    overrideProperty(window, 'IntersectionObserver', MockIntersectionObserver);
  }

  overrideProperty(window, 'innerWidth', 1280);
  overrideProperty(Element.prototype, 'scrollIntoView', vi.fn());
}

function extractHeaders(rawHeaders: RequestInit['headers']): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!rawHeaders) return headers;
  if (rawHeaders instanceof Headers) {
    rawHeaders.forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });
    return headers;
  }
  if (Array.isArray(rawHeaders)) {
    for (const [k, v] of rawHeaders) {
      headers[k.toLowerCase()] = v;
    }
    return headers;
  }
  for (const [k, v] of Object.entries(rawHeaders)) {
    if (v !== undefined) headers[k.toLowerCase()] = String(v);
  }
  return headers;
}

function mockApiFetch(
  api: ReturnType<typeof createApiHandler>,
  hooks?: {
    onBeforeResponse?: (method: string, path: string, res: { status: number; body: unknown }) => Promise<void> | void;
  }
) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url =
      typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = extractHeaders(init?.headers);
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const res = await api({ method, path, headers, body });
    if (hooks?.onBeforeResponse) {
      await hooks.onBeforeResponse(method, path, res);
    }
    return new Response(JSON.stringify(res.body), {
      status: res.status,
      headers: { 'Content-Type': 'application/json' }
    });
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function submitForm(form: HTMLFormElement) {
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

function findReopenForm(): {
  form: HTMLFormElement;
  idInput: HTMLInputElement;
  tokenInput: HTMLInputElement;
} {
  const idInput = container.querySelector<HTMLInputElement>('input[placeholder="Paste swap ID"]');
  const tokenInput = container.querySelector<HTMLInputElement>(
    'input[placeholder="Paste organizer host token"]'
  );
  expect(idInput).not.toBeNull();
  expect(tokenInput).not.toBeNull();
  const form = idInput!.closest('form');
  expect(form).not.toBeNull();
  return { form: form!, idInput: idInput!, tokenInput: tokenInput! };
}

function findCreateForm(): {
  form: HTMLFormElement;
  nameInput: HTMLInputElement;
} {
  const nameInput = container.querySelector<HTMLInputElement>(
    'input[placeholder="e.g. Cozy House Swap"]'
  );
  expect(nameInput).not.toBeNull();
  const form = nameInput!.closest('form');
  expect(form).not.toBeNull();
  return { form: form!, nameInput: nameInput! };
}

function findSavedSwapOpenButton(swapName: string): HTMLButtonElement {
  const items = Array.from(container.querySelectorAll<HTMLLIElement>('.exchange-list-item'));
  const match = items.find(li => li.textContent?.includes(swapName));
  expect(match).toBeDefined();
  const btn = match!.querySelector<HTMLButtonElement>('button');
  expect(btn).not.toBeNull();
  return btn!;
}

async function seedExchange(
  api: ReturnType<typeof createApiHandler>,
  name: string,
  participantNames: string[],
  options?: { draw?: boolean }
) {
  const created = await api({
    method: 'POST',
    path: '/api/exchanges',
    headers: {},
    body: { name, details: '$25 limit' }
  });
  expect(created.status).toBe(201);
  const { exchange, organizerToken } = (
    created.body as { data: { exchange: ExchangeView; organizerToken: string } }
  ).data;

  const participantTokens: Record<string, string> = {};
  for (const participantName of participantNames) {
    const added = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/participants`,
      headers: { 'x-organizer-token': organizerToken },
      body: { name: participantName }
    });
    expect(added.status).toBe(201);
    const addedData = (
      added.body as { data: { participant: { id: string }; participantToken: string } }
    ).data;
    participantTokens[participantName] = addedData.participantToken;
  }

  if (options?.draw) {
    const drawn = await api({
      method: 'POST',
      path: `/api/exchanges/${exchange.id}/draw`,
      headers: { 'x-organizer-token': organizerToken },
      body: { candidateSamples: 25 }
    });
    expect(drawn.status).toBe(200);
  }

  return { exchangeId: exchange.id, organizerToken, participantTokens };
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  mockBrowserGlobals();
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.restoreAllMocks();
  restoreOverriddenProperties();
});

describe('Open Existing Swap organizer flow', () => {
  it('reopens an existing exchange cleanly without exposing assignments or touching storage', async () => {
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false
    });
    const { exchangeId, organizerToken } = await seedExchange(
      api,
      'Cozy Reopen Party',
      ['Alice', 'Bob', 'Carol'],
      { draw: true }
    );

    let lastGetExchangeResponseBody: unknown = null;
    const fetchSpy = mockApiFetch(api, {
      onBeforeResponse: (method, path, res) => {
        if (method === 'GET' && path === `/api/exchanges/${exchangeId}`) {
          lastGetExchangeResponseBody = res.body;
        }
      }
    });

    const storageSetItem = vi.spyOn(Storage.prototype, 'setItem');

    await act(async () => {
      root.render(<App />);
    });

    const { form, idInput, tokenInput } = findReopenForm();
    expect(tokenInput.type).toBe('password');

    await act(async () => {
      setInputValue(idInput, ` ${exchangeId} `);
      setInputValue(tokenInput, ` ${organizerToken} `);
    });

    await act(async () => {
      submitForm(form);
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining(`/api/exchanges/${exchangeId}`),
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-Organizer-Token': organizerToken })
      })
    );
    expect(lastGetExchangeResponseBody).not.toBeNull();
    expect(JSON.stringify(lastGetExchangeResponseBody)).not.toContain('"assignments"');
    expect(idInput.value).toBe('');
    expect(tokenInput.value).toBe('');
    expect(container.textContent).toContain('Opened "Cozy Reopen Party".');
    expect(container.textContent).toContain('Cozy Reopen Party');
    expect(container.textContent).toContain('Alice');
    expect(container.textContent).toContain('Bob');
    expect(container.textContent).toContain('Carol');
    expect(container.textContent).toContain('Saved Swaps');
    expect(container.textContent).not.toContain('assigned to');
    expect(storageSetItem).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });

  it('shows a clear error when reopening with an invalid organizer host token', async () => {
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false
    });
    const { exchangeId } = await seedExchange(
      api,
      'Cozy Reopen Party',
      ['Alice', 'Bob', 'Carol'],
      { draw: true }
    );

    mockApiFetch(api);
    const storageSetItem = vi.spyOn(Storage.prototype, 'setItem');

    await act(async () => {
      root.render(<App />);
    });

    const { form, idInput, tokenInput } = findReopenForm();
    await act(async () => {
      setInputValue(idInput, exchangeId);
      setInputValue(tokenInput, 'wrong-host-token');
    });

    await act(async () => {
      submitForm(form);
    });

    const alert = container.querySelector('.banner.error[role="alert"]');
    expect(alert?.textContent).toContain('Invalid organizer token.');
    expect(container.textContent).not.toContain('Cozy Reopen Party');
    expect(storageSetItem).not.toHaveBeenCalled();
  });

  it('shows a clear error when reopening a nonexistent exchange', async () => {
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false
    });

    mockApiFetch(api);

    await act(async () => {
      root.render(<App />);
    });

    const { form, idInput, tokenInput } = findReopenForm();
    await act(async () => {
      setInputValue(idInput, 'nonexistent-swap-id');
      setInputValue(tokenInput, 'any-host-token');
    });

    await act(async () => {
      submitForm(form);
    });

    const alert = container.querySelector('.banner.error[role="alert"]');
    expect(alert?.textContent).toContain('Exchange not found.');
  });

  it('shows a clear error message when reopening fails due to a network error', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const url =
        typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url.includes('/api/benchmarks/latest')) {
        return new Response(
          JSON.stringify({
            data: { source: 'static', report: null },
            requestId: 'req-bench'
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new TypeError('Failed to fetch');
    });

    await act(async () => {
      root.render(<App />);
    });

    const { form, idInput, tokenInput } = findReopenForm();
    await act(async () => {
      setInputValue(idInput, 'swap-123');
      setInputValue(tokenInput, 'token-123');
    });

    await act(async () => {
      submitForm(form);
    });

    const alert = container.querySelector('.banner.error[role="alert"]');
    expect(alert?.textContent).toContain(
      'Could not reach the server. Check your connection and try again.'
    );
  });

  it('clears stale session data when switching swaps, while preserving state when reopening the same swap', async () => {
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false
    });
    const swapB = await seedExchange(api, 'Winter Swap B', ['BobB', 'CarolB', 'DaveB'], {
      draw: true
    });

    mockApiFetch(api);

    await act(async () => {
      root.render(<App />);
    });

    // 1. Create Swap A in the UI and add a friend so issuedTokens & draft state exist
    const { form: createForm, nameInput } = findCreateForm();
    await act(async () => {
      setInputValue(nameInput, 'Summer Swap A');
    });
    await act(async () => {
      submitForm(createForm);
    });
    expect(container.textContent).toContain('Created "Summer Swap A"!');

    const addFriendInput = container.querySelector<HTMLInputElement>(
      'input[aria-label="Friend\'s name"]'
    )!;
    const addFriendForm = addFriendInput.closest('form')!;
    await act(async () => {
      setInputValue(addFriendInput, 'AliceA');
    });
    await act(async () => {
      submitForm(addFriendForm);
    });
    expect(container.textContent).toContain('AliceA');
    expect(container.textContent).toContain('Open gift box');

    // Type an unsaved friend draft, then test reopening the SAME swap preserves issuedTokens & draft
    await act(async () => {
      setInputValue(addFriendInput, 'SameSwapDraft');
    });
    const openSameSwapBtn = findSavedSwapOpenButton('Summer Swap A');
    await act(async () => {
      openSameSwapBtn.click();
    });
    expect(container.textContent).toContain('Open gift box');
    expect(
      container.querySelector<HTMLInputElement>('input[aria-label="Friend\'s name"]')!.value
    ).toBe('SameSwapDraft');

    // Populate Participant-tab token via "Open gift box ->" before switching swaps
    const openGiftBoxLink = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
      b => b.textContent?.includes('Open gift box')
    )!;
    await act(async () => {
      openGiftBoxLink.click();
    });
    const participantTokenInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Paste your private token"]'
    )!;
    expect(participantTokenInput.value).not.toBe('');

    // Switch back to Host tab and open Swap B via Open Existing Swap
    const hostTab = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
      b => b.textContent?.includes('Host a Swap')
    )!;
    await act(async () => {
      hostTab.click();
    });

    const { form: reopenForm, idInput, tokenInput } = findReopenForm();
    await act(async () => {
      setInputValue(idInput, swapB.exchangeId);
      setInputValue(tokenInput, swapB.organizerToken);
    });
    await act(async () => {
      submitForm(reopenForm);
    });

    expect(container.textContent).toContain('Opened "Winter Swap B".');
    expect(container.textContent).toContain('BobB');
    expect(container.textContent).toContain('CarolB');
    expect(container.textContent).not.toContain('AliceA');
    expect(container.textContent).not.toContain('Open gift box');

    // Verify Participant tab state for Swap A was cleared while Swap ID updated to Swap B
    const participantTab = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    ).find(b => b.textContent?.includes('Open My Gift Box'))!;
    await act(async () => {
      participantTab.click();
    });
    const lookupIdInput = container.querySelector<HTMLInputElement>('input[placeholder="Swap ID"]')!;
    const clearedParticipantTokenInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Paste your private token"]'
    )!;
    expect(lookupIdInput.value).toBe(swapB.exchangeId);
    expect(clearedParticipantTokenInput.value).toBe('');
  });

  it('keeps inline Host Secret Key edits synchronized when switching between saved swaps', async () => {
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false
    });
    const swapA = await seedExchange(api, 'Sync Swap A', ['Alice', 'Bob', 'Carol']);
    const swapB = await seedExchange(api, 'Sync Swap B', ['Dan', 'Eve', 'Fay']);

    const fetchSpy = mockApiFetch(api);

    await act(async () => {
      root.render(<App />);
    });

    // Open Swap A, then Swap B, so both exist in Saved Swaps
    const reopen1 = findReopenForm();
    await act(async () => {
      setInputValue(reopen1.idInput, swapA.exchangeId);
      setInputValue(reopen1.tokenInput, swapA.organizerToken);
    });
    await act(async () => {
      submitForm(reopen1.form);
    });

    await act(async () => {
      setInputValue(reopen1.idInput, swapB.exchangeId);
      setInputValue(reopen1.tokenInput, swapB.organizerToken);
    });
    await act(async () => {
      submitForm(reopen1.form);
    });

    // Switch back to Swap A
    await act(async () => {
      findSavedSwapOpenButton('Sync Swap A').click();
    });

    // Rotate Swap A's organizer token on the server so old token becomes invalid (403)
    const rotated = await api({
      method: 'POST',
      path: `/api/exchanges/${swapA.exchangeId}/rotate-organizer-token`,
      headers: { 'x-organizer-token': swapA.organizerToken }
    });
    expect(rotated.status).toBe(200);
    const rotatedTokenA = (rotated.body as { data: { organizerToken: string } }).data.organizerToken;

    // Update the inline Host Secret Key input while Swap A is active
    const inlineHostInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Paste host token to manage"]'
    )!;
    await act(async () => {
      setInputValue(inlineHostInput, rotatedTokenA);
    });

    // Switch to Swap B, then back to Swap A via Saved Swaps -> Open
    await act(async () => {
      findSavedSwapOpenButton('Sync Swap B').click();
    });
    expect(container.textContent).toContain('Dan');

    await act(async () => {
      findSavedSwapOpenButton('Sync Swap A').click();
    });

    expect(container.textContent).toContain('Alice');
    expect(container.querySelector('.banner.error[role="alert"]')).toBeNull();
    expect(fetchSpy).toHaveBeenLastCalledWith(
      expect.stringContaining(`/api/exchanges/${swapA.exchangeId}`),
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-Organizer-Token': rotatedTokenA })
      })
    );
  });

  it('prevents an older slower swap request from overwriting a newer swap selection', async () => {
    const api = createApiHandler({
      store: new MemoryExchangeStore(),
      storageName: 'memory',
      isProduction: false
    });
    const slowSwap = await seedExchange(api, 'Slow Swap', ['SlowOne', 'SlowTwo', 'SlowThree']);
    const fastSwap = await seedExchange(api, 'Fast Swap', ['FastOne', 'FastTwo', 'FastThree']);

    let delaySlowSwap = false;
    let releaseSlowSwap: (() => void) | null = null;
    const slowSwapGate = new Promise<void>(resolve => {
      releaseSlowSwap = resolve;
    });

    mockApiFetch(api, {
      onBeforeResponse: async (method, path) => {
        if (delaySlowSwap && method === 'GET' && path === `/api/exchanges/${slowSwap.exchangeId}`) {
          await slowSwapGate;
        }
      }
    });

    await act(async () => {
      root.render(<App />);
    });

    // Populate both swaps in Saved Swaps first
    const reopenForm = findReopenForm();
    await act(async () => {
      setInputValue(reopenForm.idInput, slowSwap.exchangeId);
      setInputValue(reopenForm.tokenInput, slowSwap.organizerToken);
    });
    await act(async () => {
      submitForm(reopenForm.form);
    });
    await act(async () => {
      setInputValue(reopenForm.idInput, fastSwap.exchangeId);
      setInputValue(reopenForm.tokenInput, fastSwap.organizerToken);
    });
    await act(async () => {
      submitForm(reopenForm.form);
    });

    // Now delay Slow Swap, trigger Slow Swap then immediately click Fast Swap
    delaySlowSwap = true;
    const slowBtn = findSavedSwapOpenButton('Slow Swap');
    const fastBtn = findSavedSwapOpenButton('Fast Swap');

    await act(async () => {
      slowBtn.click();
      fastBtn.click();
    });

    expect(container.textContent).toContain('FastOne');

    // Resolve the delayed Slow Swap response after Fast Swap already won
    await act(async () => {
      releaseSlowSwap?.();
      await Promise.resolve();
    });

    expect(container.textContent).toContain('FastOne');
    expect(container.textContent).not.toContain('SlowOne');
    const inlineHostInput = container.querySelector<HTMLInputElement>(
      'input[placeholder="Paste host token to manage"]'
    )!;
    expect(inlineHostInput.value).toBe(fastSwap.organizerToken);
  });
});
