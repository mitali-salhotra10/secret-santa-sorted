import { useEffect, useState } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

export type NavSectionId = 'portal' | 'story' | 'organizer' | 'participant' | 'benchmarks';

interface CircularNavbarProps {
  activeSection: NavSectionId;
  onNavigate: (section: NavSectionId) => void;
}

const NAV_ITEMS: Array<{ id: NavSectionId; label: string; short: string; emoji: string }> = [
  { id: 'portal', label: 'Gift Entry', short: 'Home', emoji: '🎁' },
  { id: 'story', label: 'How It Works', short: 'Story', emoji: '🦌' },
  { id: 'organizer', label: 'Host Swap', short: 'Host', emoji: '🎄' },
  { id: 'participant', label: 'My Gift Box', short: 'My Box', emoji: '✨' },
  { id: 'benchmarks', label: 'Real Proof', short: 'Proof', emoji: '🍪' }
];

export function CircularNavbar({ activeSection, onNavigate }: CircularNavbarProps) {
  const { tier, reducedMotion } = useMotionCapabilities();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrollSpin, setScrollSpin] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    const onScroll = () => {
      setScrollSpin((window.scrollY * 0.14) % 360);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [reducedMotion]);

  if (tier === 'mobile') {
    return (
      <nav className="circular-nav-mobile" aria-label="Primary navigation">
        {mobileOpen && (
          <div className="circular-mobile-ring" role="menu">
            {NAV_ITEMS.map(item => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                className={`orb-pill-btn ${activeSection === item.id ? 'is-active' : ''}`}
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
              >
                <span aria-hidden="true">{item.emoji}</span>
                <span>{item.short}</span>
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className="circular-orb-toggle"
          onClick={() => setMobileOpen(prev => !prev)}
          aria-expanded={mobileOpen}
          aria-label="Toggle festive navigation menu"
        >
          <span
            className="orb-wreath-ring"
            style={{ transform: `rotate(${scrollSpin}deg)` }}
            aria-hidden="true"
          />
          <span className="orb-toggle-core">{mobileOpen ? '✕' : '🎄'}</span>
        </button>
      </nav>
    );
  }

  return (
    <header className="circular-navbar-wrap">
      <nav className="circular-navbar-dock" aria-label="Primary navigation">
        <button
          type="button"
          className="nav-crest-orb"
          onClick={() => onNavigate('portal')}
          aria-label="Back to top gift entry"
        >
          <span
            className="orb-wreath-ring"
            style={{ transform: `rotate(${scrollSpin}deg)` }}
            aria-hidden="true"
          />
          <span className="crest-letters">SS</span>
        </button>

        <div className="nav-orb-track">
          {NAV_ITEMS.map(item => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-orb-item ${isActive ? 'is-active' : ''}`}
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <span className="nav-orb-circle" aria-hidden="true">
                  {item.emoji}
                </span>
                <span className="nav-orb-label">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
