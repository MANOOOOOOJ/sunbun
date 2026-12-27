'use client';

import { useRef, type ReactNode } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { useCapabilities } from './motion-config';

export interface ParallaxSectionProps {
  children: ReactNode;
  className?: string;
  /** Vertical scroll offset travel in pixels (negative scrolls up, positive down) */
  offset?: number;
}

/**
 * Adds subtle scroll-linked vertical depth to visual layers and product frames
 * using GPU-composited transforms without interfering with native scroll cadence.
 * Preserves explicit sizing/positioning (including Next.js `Image fill` wrappers).
 */
export function ParallaxSection({
  children,
  className = '',
  offset = 28,
}: ParallaxSectionProps) {
  const targetRef = useRef<HTMLDivElement>(null);
  const { isClient, shouldReduceMotion, isLowPowerDevice } = useCapabilities();

  const { scrollYProgress } = useScroll({
    target: targetRef,
    offset: ['start end', 'end start'],
  });

  const y = useTransform(scrollYProgress, [0, 1], [-offset, offset]);
  const enableParallax = isClient && !shouldReduceMotion && !isLowPowerDevice;
  const hasExplicitPosition = /(^|\s)(absolute|fixed|sticky|relative)(\s|$)/.test(className);

  return (
    <div ref={targetRef} className={`${hasExplicitPosition ? '' : 'relative'} ${className}`.trim()}>
      <motion.div
        style={enableParallax ? { y } : undefined}
        className="relative h-full w-full will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}
