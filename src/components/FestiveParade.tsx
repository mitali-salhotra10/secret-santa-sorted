import { useEffect, useRef, useState } from 'react';
import { useMotionCapabilities } from '../client/useMotionCapabilities';

const ORBIT_STEPS = [
  { step: '01', title: 'Add Friends', detail: 'Pop in everyone’s name in 10 seconds.' },
  { step: '02', title: 'Block Pairs', detail: 'Keep couples or roommates from getting each other.' },
  { step: '03', title: 'Smart Draw', detail: 'We pick a circle that is easy to fix later.' },
  { step: '04', title: 'Lock Gifts', detail: 'Bought yours? Lock it so it never changes.' }
];

export function FestiveParade() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const { reducedMotion, tier } = useMotionCapabilities();
  const [progress, setProgress] = useState(0.35);

  useEffect(() => {
    if (reducedMotion) {
      setProgress(0.4);
      return;
    }

    const onScroll = () => {
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewH = window.innerHeight || 800;
      const raw = (viewH - rect.top) / (viewH + rect.height);
      setProgress(Math.min(Math.max(raw, 0), 1));
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reducedMotion]);

  const travelRange = tier === 'mobile' ? 42 : 76;
  const walkX = -10 + progress * travelRange;
  const stepWave = reducedMotion ? 0 : Math.sin(progress * Math.PI * 10);
  const wheelAngle = reducedMotion ? 0 : progress * 48 - 18;

  return (
    <section
      ref={sectionRef}
      className={`festive-parade-band ${reducedMotion ? 'is-static' : ''}`}
      aria-label="Scroll-animated Christmas parade"
    >
      {/* Scroll-driven Walking Cartoon Parade */}
      <div className="parade-garland-stage">
        <div className="parade-header">
          <span className="stitched-eyebrow">Scroll &amp; Watch Them March</span>
          <h2>Your holiday crew keeps the circle moving</h2>
        </div>

        <div className="parade-track-container">
          <div className="parade-stitched-path" aria-hidden="true" />
          <div
            className="parade-march-group"
            style={{ transform: `translate3d(${walkX}%, 0, 0)` }}
          >
            <div
              className="parade-walker walker-santa"
              style={{
                transform: `translateY(${Math.abs(stepWave) * -8}px) rotate(${stepWave * 3}deg)`
              }}
            >
              <img
                src="/images/santa-cartoon.webp"
                alt="Cartoon Santa carrying a red gift box"
                width={110}
                height={206}
              />
            </div>

            <div
              className="parade-walker walker-reindeer"
              style={{
                transform: `translateY(${Math.abs(Math.cos(progress * Math.PI * 10)) * -10}px) rotate(${
                  -stepWave * 4
                }deg)`
              }}
            >
              <img
                src="/images/reindeer.webp"
                alt="Cartoon reindeer in a red scarf walking"
                width={116}
                height={184}
              />
            </div>

            <div
              className="parade-walker walker-ginger"
              style={{
                transform: `translateY(${Math.abs(stepWave) * -9}px) rotate(${stepWave * 5}deg)`
              }}
            >
              <img
                src="/images/gingerbread.webp"
                alt="Cartoon gingerbread character waving"
                width={104}
                height={135}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Circular Orbital Step Carousel */}
      <div className="circular-orbit-showcase">
        <div className="orbit-dial-wrapper">
          <div
            className="orbit-rotating-ring"
            style={{ transform: `rotate(${wheelAngle}deg)` }}
            aria-hidden="true"
          >
            <span className="orbit-bead bead-red" />
            <span className="orbit-bead bead-gold" />
            <span className="orbit-bead bead-green" />
            <span className="orbit-bead bead-cream" />
          </div>

          <div className="orbit-center-seal">
            <img src="/images/gift-box.webp" alt="" width={84} height={92} aria-hidden="true" />
            <span>4 Easy Steps</span>
          </div>
        </div>

        <div className="orbit-cards-grid">
          {ORBIT_STEPS.map((item, idx) => (
            <article
              key={item.step}
              className={`orbit-step-card tone-${idx % 3}`}
              data-cursor="STEP"
            >
              <span className="step-medallion">{item.step}</span>
              <h3>{item.title}</h3>
              <p>{item.detail}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
