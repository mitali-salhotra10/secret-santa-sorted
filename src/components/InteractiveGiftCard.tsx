import type { ReactNode } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';
import SpotlightCard from './reactbits/SpotlightCard';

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

  const spotlightColor = droppedOut
    ? 'rgba(120, 155, 184, 0.14)'
    : locked
    ? 'rgba(22, 75, 59, 0.12)'
    : 'rgba(198, 161, 91, 0.16)';

  const stateClass = droppedOut
    ? 'is-dropped-out'
    : locked
    ? 'is-gift-locked'
    : selected
    ? 'is-selected'
    : '';

  if (reducedMotion || tier === 'mobile') {
    return (
      <div className={`royal-ledger-card ${stateClass} ${className}`}>
        {children}
      </div>
    );
  }

  return (
    <SpotlightCard
      className={`royal-ledger-card ${stateClass} ${className}`}
      spotlightColor={spotlightColor}
    >
      {children}
    </SpotlightCard>
  );
}
