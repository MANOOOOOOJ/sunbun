'use client';

import { motion } from 'framer-motion';
import { useCapabilities } from '@/components/motion';

interface CurvedDividerProps {
  variant?: 'pink' | 'blue' | 'lavender' | 'canvas';
  flip?: boolean;
  className?: string;
}

/**
 * Liquid organic wave divider providing soft breathing transitions between sections
 * across Sunbun's pastel pink, sky blue, lavender, and canvas surfaces.
 */
export function CurvedDivider({
  variant = 'canvas',
  flip = false,
  className = '',
}: CurvedDividerProps) {
  const { isClient, shouldReduceMotion, isLowPowerDevice } = useCapabilities();

  const fillColor =
    variant === 'pink'
      ? 'rgba(255, 209, 220, 0.36)'
      : variant === 'blue'
        ? 'rgba(186, 230, 253, 0.4)'
        : variant === 'lavender'
          ? 'rgba(221, 214, 254, 0.34)'
          : 'var(--bg-canvas)';

  const secondaryFill =
    variant === 'pink'
      ? 'rgba(186, 230, 253, 0.2)'
      : variant === 'blue'
        ? 'rgba(255, 209, 220, 0.2)'
        : variant === 'lavender'
          ? 'rgba(255, 209, 220, 0.22)'
          : 'rgba(186, 230, 253, 0.14)';

  const animateWave = isClient && !shouldReduceMotion && !isLowPowerDevice;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative w-full overflow-hidden leading-none ${flip ? 'rotate-180' : ''} ${className}`}
    >
      <motion.svg
        viewBox="0 0 1440 96"
        fill="none"
        preserveAspectRatio="none"
        animate={animateWave ? { x: [0, -18, 0] } : undefined}
        transition={
          animateWave ? { duration: 11, repeat: Infinity, ease: 'easeInOut' } : undefined
        }
        className="block h-12 w-[104%] -ml-[2%] will-change-transform sm:h-16"
      >
        <path
          d="M0,56 C360,12 720,92 1080,44 C1260,20 1360,36 1440,54 L1440,96 L0,96 Z"
          fill={secondaryFill}
        />
        <path
          d="M0,48 C320,96 640,0 960,48 C1180,82 1340,66 1440,36 L1440,96 L0,96 Z"
          fill={fillColor}
        />
      </motion.svg>
    </div>
  );
}
