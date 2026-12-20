import { motion } from 'motion/react';
import {
  BarChart3,
  Bookmark,
  Gift,
  Menu,
  Sparkles,
  Trees,
  Volume2,
  VolumeX,
  X
} from 'lucide-react';
import { useState } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

export type NavSectionId = 'portal' | 'story' | 'organizer' | 'participant' | 'benchmarks';

interface CircularNavbarProps {
  activeSection: NavSectionId;
  onNavigate: (section: NavSectionId) => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  activeExchangeName?: string | null;
  savedCount?: number;
  theme?: 'story' | 'cream';
  onOpenSaved?: () => void;
}

const PRIMARY_NAV_ITEMS: Array<{
  id: NavSectionId;
  label: string;
  short: string;
}> = [
  { id: 'portal', label: 'Unwrap', short: 'Unwrap' },
  { id: 'story', label: 'Village', short: 'Village' },
  { id: 'organizer', label: 'Host a Swap', short: 'Host' },
  { id: 'participant', label: 'My Gift Box', short: 'Gift Box' },
  { id: 'benchmarks', label: 'Proof', short: 'Proof' }
];

function NavIcon({ id }: { id: NavSectionId }) {
  const size = 15;
  const strokeWidth = 1.85;
  switch (id) {
    case 'portal':
      return <Gift size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'story':
      return <Trees size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'organizer':
      return <Sparkles size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'participant':
      return <Gift size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
    case 'benchmarks':
      return <BarChart3 size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
  }
}

export function CircularNavbar({
  activeSection,
  onNavigate,
  soundEnabled = true,
  onToggleSound,
  activeExchangeName,
  savedCount = 0,
  theme = 'story',
  onOpenSaved
}: CircularNavbarProps) {
  const { tier, reducedMotion } = useMotionCapabilities();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (tier === 'mobile') {
    return (
      <header className={`mobile-nav-shell theme-${theme}`}>
        <nav className="mobile-nav-bar" aria-label="Primary navigation">
          <button
            type="button"
            className="nav-brand-link"
            onClick={() => {
              onNavigate('portal');
              setMobileOpen(false);
            }}
            aria-label="Back to homepage"
          >
            <span className="brand-seal" aria-hidden="true">S</span>
            <span className="brand-wordmark">
              Secret Santa, <em>Sorted</em>
            </span>
          </button>

          <div className="mobile-nav-actions">
            {onToggleSound && (
              <button
                type="button"
                className="nav-icon-btn"
                onClick={onToggleSound}
                aria-label={soundEnabled ? 'Mute holiday sound effects' : 'Enable holiday sound effects'}
              >
                {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
              </button>
            )}
            <button
              type="button"
              className="world-orb-toggle mobile-menu-trigger"
              onClick={() => setMobileOpen(prev => !prev)}
              aria-expanded={mobileOpen}
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </nav>

        {mobileOpen && (
          <div className="world-mobile-ring mobile-nav-drawer" role="menu">
            {activeExchangeName && (
              <div className="mobile-active-swap">
                <span className="mono-label">Active Exchange</span>
                <strong>{activeExchangeName}</strong>
              </div>
            )}

            {PRIMARY_NAV_ITEMS.map(item => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  className={`world-mobile-pill mobile-drawer-link ${
                    item.id === 'organizer' ? 'is-cta' : ''
                  } ${isActive ? 'is-active' : ''}`}
                  onClick={() => {
                    onNavigate(item.id);
                    setMobileOpen(false);
                  }}
                >
                  <NavIcon id={item.id} />
                  <span>{item.label}</span>
                </button>
              );
            })}

            {onOpenSaved && (
              <button
                type="button"
                role="menuitem"
                className="world-mobile-pill mobile-drawer-link"
                onClick={() => {
                  onOpenSaved();
                  setMobileOpen(false);
                }}
              >
                <Bookmark size={15} aria-hidden="true" />
                <span>Saved Swaps ({savedCount})</span>
              </button>
            )}
          </div>
        )}
      </header>
    );
  }

  return (
    <header className={`world-topbar-wrap editorial-nav-wrap theme-${theme}`}>
      <nav className="world-topbar editorial-topbar" aria-label="Primary navigation">
        <button
          type="button"
          className="nav-brand-link"
          onClick={() => onNavigate('portal')}
          aria-label="Back to gift portal"
        >
          <span className="brand-seal" aria-hidden="true">S</span>
          <span className="brand-wordmark">
            Secret Santa, <em>Sorted</em>
          </span>
        </button>

        <div className="world-nav-track editorial-nav-center">
          {PRIMARY_NAV_ITEMS.map(item => {
            const isActive = activeSection === item.id;
            const isPrimaryCta = item.id === 'organizer';
            return (
              <button
                key={item.id}
                type="button"
                className={`world-nav-item editorial-nav-link ${
                  isPrimaryCta ? 'is-host-cta' : ''
                } ${isActive ? 'is-active' : ''}`}
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                {isPrimaryCta && <NavIcon id={item.id} />}
                <span>{item.label}</span>
                {isActive && !isPrimaryCta && (
                  <motion.span
                    layoutId={reducedMotion ? undefined : 'nav-active-underline'}
                    className="nav-active-bar"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="editorial-nav-utility">
          {onOpenSaved && (
            <button
              type="button"
              className="nav-saved-link"
              onClick={onOpenSaved}
              title={activeExchangeName ? `Active: ${activeExchangeName}` : 'View saved and reopened swaps'}
            >
              <Bookmark size={14} aria-hidden="true" />
              <span>Saved</span>
              {savedCount > 0 && <span className="nav-count-dot">{savedCount}</span>}
            </button>
          )}

          {onToggleSound && (
            <button
              type="button"
              className="nav-icon-btn"
              onClick={onToggleSound}
              aria-label={soundEnabled ? 'Mute holiday sound effects' : 'Enable holiday sound effects'}
              title={soundEnabled ? 'Sound On' : 'Muted'}
            >
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
          )}
        </div>
      </nav>
    </header>
  );
}
