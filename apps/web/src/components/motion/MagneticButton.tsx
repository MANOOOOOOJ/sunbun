'use client';

import { useRef, type MouseEvent, type ReactNode } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { SUNBUN_SPRINGS, useCapabilities } from './motion-config';

export interface MagneticButtonProps {
  children: ReactNode;
  className?: string;
  /** Maximum magnetic pull distance in pixels on desktop fine pointers */
  strength?: number;
  /** Hover scale multiplier on fine pointers */
  hoverScale?: number;
  /** Disables magnetic attraction (e.g. disabled buttons) */
  disabled?: boolean;
}

/**
 * Wraps any button or link with spring-physics magnetic attraction on desktop
 * pointers and tactile spring compression on touchscreens.
 * Never blocks click, keyboard, or focus navigation on its children.
 */
export function MagneticButton({
  children,
  className = 'inline-flex',
  strength = 10,
  hoverScale = 1.03,
  disabled = false,
}: MagneticButtonProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const { enableRichPointerPhysics, shouldReduceMotion } = useCapabilities();

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const smoothX = useSpring(rawX, SUNBUN_SPRINGS.magnetic);
  const smoothY = useSpring(rawY, SUNBUN_SPRINGS.magnetic);

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (!enableRichPointerPhysics || disabled) {
      return;
    }
    const element = wrapperRef.current;
    if (!element) {
      return;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }
    const offsetX = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const offsetY = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const clampedX = Math.max(-1, Math.min(1, offsetX));
    const clampedY = Math.max(-1, Math.min(1, offsetY));
    rawX.set(clampedX * strength);
    rawY.set(clampedY * (strength * 0.72));
  };

  const handleMouseLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  if (shouldReduceMotion || disabled) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={wrapperRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={enableRichPointerPhysics ? { x: smoothX, y: smoothY } : undefined}
      whileHover={enableRichPointerPhysics ? { scale: hoverScale } : undefined}
      whileTap={{ scale: 0.96 }}
      transition={SUNBUN_SPRINGS.tactile}
      className={className}
    >
      {children}
    </motion.div>
  );
}
