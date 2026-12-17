import type { ReactNode } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

interface InteractiveGiftCardProps {
  children: ReactNode;
  selected?: boolean;
  locked?: boolean;
  droppedOut?: boolean;
  className?: string;
}

export function InteractiveGiftCard({
  children,
  selected = false,
  locked = false,
  droppedOut = false,
  className = ''
}: InteractiveGiftCardProps) {
  const { reducedMotion, tier } = useMotionCapabilities();

  return (
    <div
      className={[
        'interactive-gift-card',
        selected ? 'is-selected' : '',
        locked ? 'is-locked' : '',
        droppedOut ? 'is-dropped-out' : '',
        tier === 'mobile' ? 'is-touch' : 'is-pointer',
        reducedMotion ? 'is-static' : '',
        className
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="gift-card-ribbon" aria-hidden="true" />
      <div className="gift-card-body">{children}</div>
    </div>
  );
}
