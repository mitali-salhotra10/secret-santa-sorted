// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExchangeView, RepairOutcomeView } from '../client/api';
import { WorldExperienceShell } from '../components/WorldExperienceShell';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? false : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  });
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: 1280
  });
  if (typeof window.IntersectionObserver === 'undefined') {
    class MockIntersectionObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    Object.defineProperty(window, 'IntersectionObserver', {
      configurable: true,
      writable: true,
      value: MockIntersectionObserver
    });
  }
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.restoreAllMocks();
});

function buildLiveExchange(status: ExchangeView['status']): ExchangeView {
  return {
    id: 'ex-village-1',
    version: 3,
    name: 'Winter Village Test',
    details: 'Holiday 2026',
    status,
    rulesValid: true,
    validationReason: null,
    participants: [
      { id: 'p1', name: 'Alice', status: 'active', giftLocked: true, giftLockedAt: '2026-12-18T10:00:00Z' },
      {
        id: 'p2',
        name: 'Bob',
        status:
          status === 'participant_dropped_out' || status === 'repair_completed' || status === 'completed'
            ? 'dropped_out'
            : 'active',
        giftLocked: false,
        giftLockedAt: null
      },
      { id: 'p3', name: 'Carol', status: 'active', giftLocked: false, giftLockedAt: null },
      { id: 'p4', name: 'David', status: 'active', giftLocked: true, giftLockedAt: '2026-12-18T11:00:00Z' }
    ],
    exclusions: [],
    hasAssignments: status !== 'draft' && status !== 'ready_for_draw',
    drawMetadata: null,
    events: [],
    createdAt: '2026-12-18T09:00:00Z',
    updatedAt: '2026-12-18T12:00:00Z'
  };
}

describe('Virtual Christmas World Acts 2–6', () => {
  it('navigates Acts 2–6 cleanly in story mode', () => {
    act(() => {
      root.render(
        <WorldExperienceShell
          exchange={null}
          repairOutcome={null}
          isWorldActive={false}
        />
      );
    });

    expect(container.querySelector('#village-stage-heading')?.textContent).toContain('Christmas Village');

    const tabs = [...container.querySelectorAll('.world-chapter-pill')] as HTMLButtonElement[];
    expect(tabs).toHaveLength(5);

    act(() => {
      tabs[2].click();
    });
    expect(container.textContent).toContain('One elf just left the workshop.');

    act(() => {
      tabs[3].click();
    });
    expect(container.textContent).toContain('HO HO, FIXED!');
    expect(container.textContent).toContain("One friend dropped out. Christmas isn't cancelled.");

    act(() => {
      tabs[4].click();
    });
    expect(container.textContent).toContain('Christmas is back on track.');
  });

  it('tracks live repair outcome cleanly and refuses to fake blocked repairs', () => {
    const outcome: RepairOutcomeView = {
      success: true,
      dropoutId: 'p2',
      dropoutName: 'Bob',
      changedGiversCount: 1,
      changedGiverNames: ['Alice']
    };

    act(() => {
      root.render(
        <WorldExperienceShell
          exchange={buildLiveExchange('repair_completed')}
          repairOutcome={outcome}
          isWorldActive={false}
        />
      );
    });

    expect(container.textContent).toContain('HO HO, FIXED!');
    expect(container.textContent).toContain('1 giver(s) (Alice)');

    act(() => {
      root.render(
        <WorldExperienceShell
          exchange={buildLiveExchange('repair_failed')}
          repairOutcome={null}
          isWorldActive={false}
        />
      );
    });
    expect(container.textContent).toContain('Automatic detour blocked.');
    expect(container.textContent).not.toContain('HO HO, FIXED!');
  });

  it('caps rendered 3D houses on large exchanges cleanly', () => {
    const largeExchange = buildLiveExchange('active');
    largeExchange.participants = Array.from({ length: 16 }, (_, idx) => ({
      id: `p-${idx + 1}`,
      name: `Elf ${idx + 1}`,
      status: 'active',
      giftLocked: idx % 3 === 0,
      giftLockedAt: null
    }));

    act(() => {
      root.render(
        <WorldExperienceShell
          exchange={largeExchange}
          repairOutcome={null}
          isWorldActive={false}
        />
      );
    });

    expect(container.textContent).toContain('12 of 16 in 3D');
  });
});
