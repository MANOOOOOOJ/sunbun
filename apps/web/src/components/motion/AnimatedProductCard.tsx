'use client';

import { useRef, type MouseEvent, type ReactNode } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { SUNBUN_SPRINGS, useCapabilities } from './motion-config';

export interface AnimatedProductCardProps {
  children: ReactNode;
  className?: string;
}

/**
 * Gives skincare cards responsive 3D pointer tilt, gentle elevation, and
 * spring return on desktop, while simplifying cleanly to a crisp spring tap
 * interaction on touchscreens and low-power devices.
 */
export function AnimatedProductCard({
  children,
  className = 'h-full',
}: AnimatedProductCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const { enableRichPointerPhysics, shouldReduceMotion, isLowPowerDevice } = useCapabilities();

  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);

  const smoothRotateX = useSpring(rotateX, SUNBUN_SPRINGS.tilt);
  const smoothRotateY = useSpring(rotateY, SUNBUN_SPRINGS.tilt);

  const allowTilt = enableRichPointerPhysics && !isLowPowerDevice;

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (!allowTilt) {
      return;
    }
    const element = cardRef.current;
    if (!element) {
      return;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }
    const xRatio = (event.clientX - rect.left) / rect.width - 0.5;
    const yRatio = (event.clientY - rect.top) / rect.height - 0.5;
    rotateY.set(Math.max(-0.5, Math.min(0.5, xRatio)) * 8);
    rotateX.set(Math.max(-0.5, Math.min(0.5, -yRatio)) * 7);
  };

  const handleMouseLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`[perspective:1000px] ${className}`}
    >
      <motion.div
        style={
          allowTilt
            ? {
                rotateX: smoothRotateX,
                rotateY: smoothRotateY,
                transformStyle: 'preserve-3d',
              }
            : undefined
        }
        whileHover={allowTilt ? { y: -6 } : undefined}
        whileTap={{ scale: 0.985 }}
        transition={SUNBUN_SPRINGS.showcase}
        className="h-full will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}
