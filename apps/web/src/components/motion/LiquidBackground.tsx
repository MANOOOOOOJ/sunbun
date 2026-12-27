'use client';

import { useRef, type PointerEvent, type ReactNode } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { SUNBUN_SPRINGS, useCapabilities } from './motion-config';

export interface LiquidBackgroundProps {
  children: ReactNode;
  className?: string;
  variant?: 'hero' | 'banner' | 'subtle';
  /** Dynamic tint mode (matches active product showcase mood) */
  mood?: 'pink' | 'sky' | 'lavender' | 'aqua';
  /** Desktop-only subtle ambient radial light following pointer */
  enableCursorGlow?: boolean;
}

const MOOD_GLOW: Record<
  NonNullable<LiquidBackgroundProps['mood']>,
  { primary: string; secondary: string; tertiary: string; cursor: string }
> = {
  pink: {
    primary: 'rgba(255, 182, 200, 0.42)',
    secondary: 'rgba(186, 230, 253, 0.44)',
    tertiary: 'rgba(237, 233, 254, 0.34)',
    cursor: 'rgba(255, 158, 187, 0.24)',
  },
  sky: {
    primary: 'rgba(147, 213, 255, 0.46)',
    secondary: 'rgba(255, 209, 220, 0.36)',
    tertiary: 'rgba(224, 242, 254, 0.44)',
    cursor: 'rgba(147, 213, 255, 0.26)',
  },
  lavender: {
    primary: 'rgba(221, 214, 254, 0.44)',
    secondary: 'rgba(255, 182, 200, 0.38)',
    tertiary: 'rgba(186, 230, 253, 0.34)',
    cursor: 'rgba(221, 214, 254, 0.28)',
  },
  aqua: {
    primary: 'rgba(186, 230, 253, 0.48)',
    secondary: 'rgba(216, 243, 255, 0.42)',
    tertiary: 'rgba(255, 209, 220, 0.32)',
    cursor: 'rgba(186, 230, 253, 0.28)',
  },
};

const AMBIENT_BUBBLES = [
  { id: 'b1', top: '14%', left: '8%', size: 22, delay: 0, duration: 7.5, tint: 'pink' },
  { id: 'b2', top: '22%', right: '11%', size: 28, delay: 1.1, duration: 8.6, tint: 'blue' },
  { id: 'b3', top: '62%', left: '16%', size: 16, delay: 2.0, duration: 6.8, tint: 'lavender' },
  { id: 'b4', bottom: '18%', right: '18%', size: 20, delay: 0.6, duration: 7.9, tint: 'pink' },
  { id: 'b5', top: '42%', left: '48%', size: 14, delay: 1.7, duration: 8.2, tint: 'blue' },
] as const;

/**
 * Pastel liquid atmosphere layer combining zero-filter radial gradients,
 * slowly morphing translucent blobs, optional low-count ambient bubbles, and
 * a GPU-accelerated cursor ambient glow on desktop devices.
 */
export function LiquidBackground({
  children,
  className = '',
  variant = 'hero',
  mood = 'pink',
  enableCursorGlow = false,
}: LiquidBackgroundProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const { isClient, shouldReduceMotion, enableRichPointerPhysics, enableAmbientParticles } =
    useCapabilities();

  const cursorX = useMotionValue(-999);
  const cursorY = useMotionValue(-999);
  const cursorOpacity = useMotionValue(0);

  const smoothX = useSpring(cursorX, SUNBUN_SPRINGS.liquid);
  const smoothY = useSpring(cursorY, SUNBUN_SPRINGS.liquid);
  const smoothOpacity = useSpring(cursorOpacity, SUNBUN_SPRINGS.tactile);

  const palette = MOOD_GLOW[mood];

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!enableCursorGlow || !enableRichPointerPhysics) {
      return;
    }
    const element = hostRef.current;
    if (!element) {
      return;
    }
    const rect = element.getBoundingClientRect();
    cursorX.set(event.clientX - rect.left - 210);
    cursorY.set(event.clientY - rect.top - 210);
    cursorOpacity.set(1);
  };

  const handlePointerLeave = () => {
    cursorOpacity.set(0);
  };

  const showFloatingBlobs = isClient && !shouldReduceMotion;
  const bubbleList = variant === 'hero' ? AMBIENT_BUBBLES : AMBIENT_BUBBLES.slice(0, 3);

  return (
    <div
      ref={hostRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative isolate overflow-hidden ${className}`}
    >
      {/* Decorative liquid layers (pointer-events-none so interactions pass cleanly through) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden select-none"
      >
        <motion.div
          animate={
            showFloatingBlobs
              ? {
                  x: [0, 26, -12, 0],
                  y: [0, -18, 14, 0],
                  scale: [1, 1.08, 0.96, 1],
                }
              : undefined
          }
          transition={
            showFloatingBlobs
              ? { duration: 15, repeat: Infinity, ease: 'easeInOut' }
              : undefined
          }
          style={{
            background: `radial-gradient(circle, ${palette.primary} 0%, rgba(255, 209, 220, 0.14) 52%, transparent 74%)`,
          }}
          className="absolute -top-24 -left-24 h-[380px] w-[380px] rounded-full transition-colors duration-700 md:h-[480px] md:w-[480px] dark:opacity-35"
        />

        <motion.div
          animate={
            showFloatingBlobs
              ? {
                  x: [0, -24, 16, 0],
                  y: [0, 20, -14, 0],
                  scale: [1, 1.06, 0.95, 1],
                }
              : undefined
          }
          transition={
            showFloatingBlobs
              ? { duration: 17, delay: 1.5, repeat: Infinity, ease: 'easeInOut' }
              : undefined
          }
          style={{
            background: `radial-gradient(circle, ${palette.secondary} 0%, rgba(186, 230, 253, 0.14) 54%, transparent 74%)`,
          }}
          className="absolute -top-16 -right-24 h-[360px] w-[360px] rounded-full transition-colors duration-700 md:h-[460px] md:w-[460px] dark:opacity-35"
        />

        {variant !== 'subtle' ? (
          <motion.div
            animate={
              showFloatingBlobs
                ? {
                    x: [0, 18, -20, 0],
                    y: [0, -14, 18, 0],
                    scale: [0.98, 1.06, 0.98],
                  }
                : undefined
            }
            transition={
              showFloatingBlobs
                ? { duration: 19, delay: 0.8, repeat: Infinity, ease: 'easeInOut' }
                : undefined
            }
            style={{
              background: `radial-gradient(circle, ${palette.tertiary} 0%, rgba(237, 233, 254, 0.12) 50%, transparent 72%)`,
            }}
            className="absolute bottom-[-120px] left-1/3 h-[340px] w-[340px] rounded-full transition-colors duration-700 md:h-[420px] md:w-[420px] dark:opacity-30"
          />
        ) : null}

        {/* Low-count floating translucent droplets & sun petals */}
        {enableAmbientParticles && variant !== 'subtle'
          ? bubbleList.map((bubble) => {
              const bgTint =
                bubble.tint === 'pink'
                  ? 'from-[#FFD1DC]/70 to-[#FFF9FB]/40 border-[#FFB6C8]/50'
                  : bubble.tint === 'blue'
                    ? 'from-[#BAE6FD]/70 to-[#FFF9FB]/40 border-[#93D5FF]/50'
                    : 'from-[#EDE9FE]/75 to-[#FFF9FB]/45 border-[#DDD6FE]/50';

              return (
                <motion.span
                  key={bubble.id}
                  animate={{
                    y: [-10, 12, -10],
                    x: [-5, 6, -5],
                    opacity: [0.35, 0.72, 0.35],
                  }}
                  transition={{
                    duration: bubble.duration,
                    delay: bubble.delay,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  style={{
                    width: bubble.size,
                    height: bubble.size,
                    top: 'top' in bubble ? bubble.top : undefined,
                    bottom: 'bottom' in bubble ? bubble.bottom : undefined,
                    left: 'left' in bubble ? bubble.left : undefined,
                    right: 'right' in bubble ? bubble.right : undefined,
                  }}
                  className={`absolute rounded-full border bg-gradient-to-br shadow-xs ${bgTint} dark:opacity-25`}
                />
              );
            })
          : null}

        {/* Subtle desktop cursor ambient glow (GPU transform + opacity only) */}
        {enableCursorGlow && enableRichPointerPhysics ? (
          <motion.div
            style={{
              x: smoothX,
              y: smoothY,
              opacity: smoothOpacity,
              background: `radial-gradient(circle, ${palette.cursor} 0%, transparent 68%)`,
            }}
            className="pointer-events-none absolute top-0 left-0 h-[420px] w-[420px] rounded-full will-change-transform dark:opacity-20"
          />
        ) : null}
      </div>

      {children}
    </div>
  );
}
