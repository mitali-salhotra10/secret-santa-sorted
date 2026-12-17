import { useState } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

interface SantaCameoProps {
  message?: string;
}

export function SantaCameo({
  message = 'Surprise! Even if someone drops out, I will keep your gift circle safe.'
}: SantaCameoProps) {
  const [greetingOpen, setGreetingOpen] = useState(false);
  const { reducedMotion } = useMotionCapabilities();

  return (
    <aside
      className={`santa-cameo ${reducedMotion ? 'is-static' : ''}`}
      aria-label="Santa surprise note"
    >
      <button
        type="button"
        className="santa-cameo-trigger"
        onClick={() => setGreetingOpen(prev => !prev)}
        aria-expanded={greetingOpen}
        aria-label="Open Santa's holiday surprise note"
        data-cursor="OPEN"
      >
        <span className="santa-frame">
          <img
            src="/images/santa-breakout.webp"
            alt="Santa bursting through red gift paper holding a present"
            width={64}
            height={64}
            loading="lazy"
          />
        </span>
        <span className="santa-badge-text">
          <span className="mono-label">Santa&apos;s Note</span>
          <span className="santa-cta-label">
            {greetingOpen ? 'Hide note' : 'Tap Santa!'}
          </span>
        </span>
      </button>

      {greetingOpen && (
        <div className="santa-greeting-bubble" role="status">
          <div className="santa-bubble-photo">
            <img
              src="/images/santa-breakout.webp"
              alt="Santa handing out a wrapped surprise box"
              width={110}
              height={165}
            />
          </div>
          <div>
            <strong>Ho Ho Hold On!</strong>
            <p>{message}</p>
          </div>
        </div>
      )}
    </aside>
  );
}
