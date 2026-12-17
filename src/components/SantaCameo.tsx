import { useState } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

interface SantaCameoProps {
  message?: string;
}

export function SantaCameo({
  message = 'No scrambled lists this year — every gift stays sorted.'
}: SantaCameoProps) {
  const [greetingOpen, setGreetingOpen] = useState(false);
  const { reducedMotion } = useMotionCapabilities();

  return (
    <aside
      className={`santa-cameo ${reducedMotion ? 'is-static' : ''}`}
      aria-label="Seasonal host note"
    >
      <button
        type="button"
        className="santa-cameo-trigger"
        onClick={() => setGreetingOpen(prev => !prev)}
        aria-expanded={greetingOpen}
        aria-label="Toggle Santa seasonal greeting"
      >
        <span className="santa-frame">
          <img
            src="/images/santa-portrait.jpg"
            alt="Santa Claus smiling in warm candlelight"
            width={64}
            height={64}
            loading="lazy"
          />
        </span>
        <span className="santa-badge-text">
          <span className="mono-label">North Post Note</span>
          <span className="santa-cta-label">
            {greetingOpen ? 'Close greeting' : 'A word from Santa'}
          </span>
        </span>
      </button>

      {greetingOpen && (
        <div className="santa-greeting-bubble" role="status">
          <p>{message}</p>
        </div>
      )}
    </aside>
  );
}
