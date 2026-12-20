// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExchangeView, ParticipantAssignmentView } from '../client/api';
import { Act1GiftPortal } from '../components/Act1GiftPortal';
import { CircularNavbar } from '../components/CircularNavbar';
import { ExchangeHUD } from '../components/ExchangeHUD';
import { GiftReveal } from '../components/GiftReveal';
import { NameShuffle } from '../components/NameShuffle';
import { Snowfall } from '../components/Snowfall';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

function mockMatchMedia(reducedMotion: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  });
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  mockMatchMedia(false);
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1280 });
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

describe('Virtual Christmas World UI components & accessibility', () => {
  it('renders Act1GiftPortal full-screen hero and invokes unwrap transition', () => {
    mockMatchMedia(true);
    const onEnterWorld = vi.fn();

    act(() => {
      root.render(<Act1GiftPortal soundEnabled={false} onEnterWorld={onEnterWorld} />);
    });

    const heading = container.querySelector('#portal-heading');
    expect(heading?.textContent).toContain('Make Christmas');

    const cta = container.querySelector('.portal-primary-cta') as HTMLButtonElement;
    act(() => {
      cta.click();
    });
    expect(onEnterWorld).toHaveBeenCalledWith('story');
  });

  it('renders CircularNavbar on desktop and mobile radial toggle with sound toggle', () => {
    const onNavigate = vi.fn();
    const onToggleSound = vi.fn();
    act(() => {
      root.render(
        <CircularNavbar
          activeSection="portal"
          onNavigate={onNavigate}
          soundEnabled={true}
          onToggleSound={onToggleSound}
          activeExchangeName="North Pole"
        />
      );
    });
    expect(container.querySelector('.world-topbar')).not.toBeNull();
    const buttons = container.querySelectorAll('.world-nav-item');
    act(() => {
      (buttons[2] as HTMLButtonElement).click();
    });
    expect(onNavigate).toHaveBeenCalledWith('organizer');

    // Mobile toggle
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 });
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    const toggle = container.querySelector('.world-orb-toggle') as HTMLButtonElement;
    expect(toggle).not.toBeNull();
    act(() => {
      toggle.click();
    });
    expect(container.querySelector('.world-mobile-ring')).not.toBeNull();
  });

  it('respects prefers-reduced-motion by disabling Snowfall and keeping GiftReveal immediately readable', () => {
    mockMatchMedia(true);

    const assignment: ParticipantAssignmentView = {
      exchangeId: 'ex-1',
      exchangeName: 'Winter Swap',
      exchangeStatus: 'active',
      participant: {
        id: 'p1',
        name: 'Alice',
        status: 'active',
        giftLocked: false,
        giftLockedAt: null
      },
      recipient: { id: 'p2', name: 'Carol' }
    };

    act(() => {
      root.render(
        <div>
          <Snowfall />
          <GiftReveal assignment={assignment} onToggleLock={vi.fn()} lockBusy={false} />
        </div>
      );
    });

    expect(container.querySelector('.snowfall-layer')).toBeNull();
    expect(container.querySelector('.gift-recipient-name')?.textContent).toBe('Carol');
  });

  it('unwraps GiftReveal on click and invokes real gift lock callback', async () => {
    const onToggleLock = vi.fn().mockResolvedValue(undefined);
    const assignment: ParticipantAssignmentView = {
      exchangeId: 'ex-1',
      exchangeName: 'Winter Swap',
      exchangeStatus: 'active',
      participant: {
        id: 'p1',
        name: 'Alice',
        status: 'active',
        giftLocked: false,
        giftLockedAt: null
      },
      recipient: { id: 'p2', name: 'Carol' }
    };

    act(() => {
      root.render(<GiftReveal assignment={assignment} onToggleLock={onToggleLock} lockBusy={false} />);
    });

    expect(container.querySelector('.gift-recipient-name')).toBeNull();

    const boxButton = container.querySelector('.gift-box-interactive') as HTMLButtonElement;
    act(() => {
      boxButton.click();
    });

    expect(container.querySelector('.gift-recipient-name')?.textContent).toBe('Carol');

    const lockButton = container.querySelector('.gift-lock-bar button') as HTMLButtonElement;
    await act(async () => {
      lockButton.click();
    });
    expect(onToggleLock).toHaveBeenCalledWith(true);
  });

  it('handles both real draw completion and honest API error in NameShuffle', async () => {
    mockMatchMedia(true);
    const participants = [
      { id: '1', name: 'Alice', status: 'active' as const, giftLocked: false, giftLockedAt: null },
      { id: '2', name: 'Bob', status: 'active' as const, giftLocked: false, giftLockedAt: null }
    ];

    const failingDraw = vi.fn().mockRejectedValue(new Error('Rules impossible'));
    act(() => {
      root.render(
        <NameShuffle
          participants={participants}
          samples={200}
          onSamplesChange={vi.fn()}
          canDraw={true}
          drawMetadata={null}
          onExecuteDraw={failingDraw}
        />
      );
    });

    const drawBtn = container.querySelector('.shuffle-controls-row button') as HTMLButtonElement;
    await act(async () => {
      drawBtn.click();
    });
    expect(container.querySelector('.banner.error')?.textContent).toContain('Rules impossible');

    const succeedingDraw = vi.fn().mockResolvedValue(undefined);
    act(() => {
      root.render(
        <NameShuffle
          participants={participants}
          samples={200}
          onSamplesChange={vi.fn()}
          canDraw={true}
          drawMetadata={{
            generatedAt: new Date().toISOString(),
            samplesRequested: 200,
            sampledValidDraws: 200,
            blockedHandovers: 0,
            heuristicNote: 'Heuristic note'
          }}
          onExecuteDraw={succeedingDraw}
        />
      );
    });
    expect(container.querySelector('.draw-complete-card')?.textContent).toContain('Draw Sorted');
  });

  it('renders ExchangeHUD real metrics without errors', () => {
    const exchange: ExchangeView = {
      id: 'ex-1',
      version: 1,
      name: 'Cozy Swap',
      details: '',
      status: 'active',
      rulesValid: true,
      validationReason: null,
      participants: [
        { id: '1', name: 'Alice', status: 'active', giftLocked: true, giftLockedAt: '2026-12-17T00:00:00Z' },
        { id: '2', name: 'Bob', status: 'active', giftLocked: false, giftLockedAt: null },
        { id: '3', name: 'Carol', status: 'dropped_out', giftLocked: false, giftLockedAt: null }
      ],
      exclusions: [{ giverId: '1', recipientId: '2' }],
      hasAssignments: true,
      drawMetadata: null,
      events: [],
      createdAt: '2026-12-17T00:00:00Z',
      updatedAt: '2026-12-17T00:00:00Z'
    };

    act(() => {
      root.render(<ExchangeHUD exchange={exchange} />);
    });

    expect(container.querySelector('[data-testid="hud-roster-count"]')?.textContent).toBe('2 / 3');
    expect(container.querySelector('.hud-progress-track')?.getAttribute('aria-valuenow')).toBe('1');
  });
});
