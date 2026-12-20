import { Bookmark, Menu, Volume2, VolumeX, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';

export type NavSectionId = 'portal' | 'story' | 'organizer' | 'participant';

interface CircularNavbarProps {
  activeSection: NavSectionId;
  onNavigate: (section: NavSectionId) => void;
  soundEnabled?: boolean;
  onToggleSound?: () => void;
  activeExchangeName?: string | null;
  savedCount?: number;
  theme?: 'story' | 'cream' | 'velvet';
  onOpenSaved?: () => void;
}

const NAV_ITEMS: Array<{ id: NavSectionId; label: string }> = [
  { id: 'portal', label: 'Courtyard' },
  { id: 'story', label: 'Village' },
  { id: 'organizer', label: 'Host Atelier' },
  { id: 'participant', label: 'Gift Chamber' }
];

export function CircularNavbar({
  activeSection,
  onNavigate,
  soundEnabled = true,
  onToggleSound,
  activeExchangeName,
  savedCount = 0,
  theme = 'velvet',
  onOpenSaved
}: CircularNavbarProps) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 940 : false
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 940);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  function navigateTo(section: NavSectionId) {
    setMobileMenuOpen(false);
    onNavigate(section);
  }

  return (
    <header className={`world-topbar-wrap theme-${theme}`} role="banner">
      <div className={`world-topbar circular-pill-nav theme-${theme}`}>
        <div className="world-topbar-inner">
          <button
            type="button"
            className="world-brand-btn"
            onClick={() => navigateTo('portal')}
            aria-label="Return to Royal Courtyard home"
          >
            <span className="royal-wax-seal" aria-hidden="true">
              S·S
            </span>
            <span className="world-brand-text">
              <strong>Secret Santa, Sorted</strong>
              <span className="world-brand-sub">Royal Exchange</span>
            </span>
          </button>

          {!isMobile && (
            <nav className="world-nav-links" aria-label="Primary sections">
              {NAV_ITEMS.map(item => {
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`world-nav-item ${active ? 'is-active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigateTo(item.id)}
                  >
                    <span>{item.label}</span>
                    {active && (
                      <motion.span
                        layoutId="royalNavPill"
                        className="world-nav-underline"
                        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="world-topbar-actions">
            {!isMobile && onOpenSaved && (activeExchangeName || savedCount > 0) && (
              <button
                type="button"
                className="world-saved-trigger"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSaved();
                }}
                title="Browse saved exchanges"
              >
                <Bookmark size={13} aria-hidden="true" />
                <span>
                  {activeExchangeName
                    ? activeExchangeName.length > 16
                      ? `${activeExchangeName.slice(0, 16)}…`
                      : activeExchangeName
                    : `Saved (${savedCount})`}
                </span>
              </button>
            )}

            {onToggleSound && (
              <button
                type="button"
                className="world-sound-btn"
                onClick={onToggleSound}
                aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                aria-pressed={soundEnabled}
                title={soundEnabled ? 'Sound On' : 'Sound Off'}
              >
                {soundEnabled ? (
                  <Volume2 size={16} aria-hidden="true" />
                ) : (
                  <VolumeX size={16} aria-hidden="true" />
                )}
              </button>
            )}

            {!isMobile && activeSection !== 'organizer' && (
              <button
                type="button"
                className="world-cta-chip"
                onClick={() => navigateTo('organizer')}
              >
                Host a Swap
              </button>
            )}

            {isMobile && (
              <button
                type="button"
                className="world-orb-toggle"
                onClick={() => setMobileMenuOpen(prev => !prev)}
                aria-expanded={mobileMenuOpen}
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              >
                {mobileMenuOpen ? (
                  <X size={20} aria-hidden="true" />
                ) : (
                  <Menu size={20} aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>

        <AnimatePresence>
          {isMobile && mobileMenuOpen && (
            <motion.nav
              className="world-mobile-ring"
              aria-label="Mobile navigation"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="world-mobile-grid">
                {NAV_ITEMS.map((item, idx) => {
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`world-mobile-item ${active ? 'is-active' : ''}`}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => navigateTo(item.id)}
                    >
                      <span className="mobile-numeral">0{idx + 1}</span>
                      <span className="mobile-title">{item.label}</span>
                    </button>
                  );
                })}

                {onOpenSaved && (activeExchangeName || savedCount > 0) && (
                  <button
                    type="button"
                    className="world-mobile-item is-saved"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenSaved();
                    }}
                  >
                    <span className="mobile-numeral">
                      <Bookmark size={14} aria-hidden="true" />
                    </span>
                    <span className="mobile-title">Saved Swaps ({savedCount})</span>
                  </button>
                )}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
