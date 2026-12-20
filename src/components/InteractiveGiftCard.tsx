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
    ? 'rgba(126, 212, 255, 0.12)'
    : locked
    ? 'rgba(240, 196, 107, 0.28)'
    : 'rgba(126, 212, 255, 0.24)';

  return (
    <SpotlightCard
      spotlightColor={spotlightColor}
      borderGlow={selected ? 0.55 : 0.22}
      intensity={reducedMotion ? 0 : 0.75}
      className={[
        'world-villager-card',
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
      <div className="villager-card-body">{children}</div>
    </SpotlightCard>
  );
}
