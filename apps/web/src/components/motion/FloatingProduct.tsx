'use client';

import { useRef, type MouseEvent, type ReactNode } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { SUNBUN_SPRINGS, useCapabilities } from './motion-config';

export interface FloatingProductProps {
  children: ReactNode;
  className?: string;
  /** Vertical drift amplitude in pixels */
  floatDistance?: number;
  /** Rotation amplitude in degrees */
  rotateAmplitude?: number;
  /** Full cycle duration in seconds */
  duration?: number;
  /** Initial phase delay in seconds for multi-object variety */
  delay?: number;
  /** Enables desktop cursor pointer depth/tilt response */
  interactive?: boolean;
  /** Maximum pointer travel in pixels */
  pointerDepth?: number;
}

/**
 * Suspends skincare product tubes and bottles in soft pastel space with
 * continuous weightless levitation, subtle roll, and spring pointer parallax.
 */
export function FloatingProduct({
  children,
  className = '',
  floatDistance = 9,
  rotateAmplitude = 1.6,
  duration = 5.4,
  delay = 0,
  interactive = true,
  pointerDepth = 12,
}: FloatingProductProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { isClient, shouldReduceMotion, enableRichPointerPhysics, isLowPowerDevice } =
    useCapabilities();

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const rotateYVal = useMotionValue(0);
  const rotateXVal = useMotionValue(0);

  const smoothX = useSpring(pointerX, SUNBUN_SPRINGS.tilt);
  const smoothY = useSpring(pointerY, SUNBUN_SPRINGS.tilt);
  const smoothRotateY = useSpring(rotateYVal, SUNBUN_SPRINGS.tilt);
  const smoothRotateX = useSpring(rotateXVal, SUNBUN_SPRINGS.tilt);

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (!interactive || !enableRichPointerPhysics || isLowPowerDevice) {
      return;
    }
    const element = containerRef.current;
    if (!element) {
      return;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }
    const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    const cx = Math.max(-1, Math.min(1, nx));
    const cy = Math.max(-1, Math.min(1, ny));

    pointerX.set(cx * pointerDepth);
    pointerY.set(cy * (pointerDepth * 0.7));
    rotateYVal.set(cx * 5.5);
    rotateXVal.set(-cy * 4.5);
  };

  const handleMouseLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
    rotateYVal.set(0);
    rotateXVal.set(0);
  };

  const shouldFloat = isClient && !shouldReduceMotion;

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`[perspective:900px] ${className}`}
    >
      <motion.div
        style={
          interactive && enableRichPointerPhysics && !isLowPowerDevice
            ? {
                x: smoothX,
                y: smoothY,
                rotateX: smoothRotateX,
                rotateY: smoothRotateY,
                transformStyle: 'preserve-3d',
              }
            : undefined
        }
      >
        <motion.div
          animate={
            shouldFloat
              ? {
                  y: [-floatDistance * 0.45, -floatDistance, -floatDistance * 0.35, 0],
                  rotate: [-rotateAmplitude * 0.5, rotateAmplitude, -rotateAmplitude * 0.4, 0],
                }
              : undefined
          }
          transition={
            shouldFloat
              ? {
                  duration,
                  delay,
                  repeat: Infinity,
                  repeatType: 'mirror',
                  ease: 'easeInOut',
                }
              : undefined
          }
          className="will-change-transform"
        >
          {children}
        </motion.div>
      </motion.div>
    </div>
  );
}
