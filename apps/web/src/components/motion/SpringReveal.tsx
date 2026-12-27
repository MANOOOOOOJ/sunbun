'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { animate, motion, useInView } from 'framer-motion';
import { SUNBUN_SPRINGS, useCapabilities } from './motion-config';

export interface SpringRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  direction?: 'up' | 'down' | 'left' | 'right' | 'none';
  distance?: number;
  scale?: number;
}

/**
 * Physics-based viewport entrance that brings elements in with natural spring
 * deceleration while automatically simplifying for reduced-motion preferences
 * or environments lacking IntersectionObserver.
 */
export function SpringReveal({
  children,
  className = '',
  delay = 0,
  direction = 'up',
  distance = 22,
  scale = 0.985,
}: SpringRevealProps) {
  const { isClient, shouldReduceMotion, hasIntersectionObserver } = useCapabilities();

  if (shouldReduceMotion || (isClient && !hasIntersectionObserver)) {
    return <div className={className}>{children}</div>;
  }

  const offset =
    direction === 'up'
      ? { y: distance, x: 0 }
      : direction === 'down'
        ? { y: -distance, x: 0 }
        : direction === 'left'
          ? { x: distance, y: 0 }
          : direction === 'right'
            ? { x: -distance, y: 0 }
            : { x: 0, y: 0 };

  if (!isClient) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, ...offset, scale }}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ ...SUNBUN_SPRINGS.gentle, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface StatCounterProps {
  value: number;
  from?: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
  className?: string;
}

function LiveStatCounter({
  value,
  from,
  prefix = '',
  suffix = '',
  decimals = 0,
  duration = 1.15,
  className = '',
}: StatCounterProps) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const inView = useInView(spanRef, { once: true, amount: 0.4 });
  const formattedTarget = `${prefix}${value.toFixed(decimals)}${suffix}`;

  useEffect(() => {
    const node = spanRef.current;
    if (!node || !inView) {
      return;
    }

    const startValue = typeof from === 'number' ? from : Math.max(0, Math.round(value * 0.35));
    const controls = animate(startValue, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate(latest) {
        if (spanRef.current) {
          spanRef.current.textContent = `${prefix}${latest.toFixed(decimals)}${suffix}`;
        }
      },
      onComplete() {
        if (spanRef.current) {
          spanRef.current.textContent = formattedTarget;
        }
      },
    });

    return () => {
      controls.stop();
    };
  }, [decimals, duration, formattedTarget, from, inView, prefix, suffix, value]);

  return (
    <span ref={spanRef} className={className}>
      {formattedTarget}
    </span>
  );
}

/**
 * Smooth GPU-friendly numeric counter that counts up when scrolled into view.
 * Renders final text directly during SSR, reduced-motion, or environments without IntersectionObserver.
 */
export function StatCounter(props: StatCounterProps) {
  const { isClient, shouldReduceMotion, hasIntersectionObserver } = useCapabilities();
  const formattedTarget = `${props.prefix ?? ''}${props.value.toFixed(props.decimals ?? 0)}${props.suffix ?? ''}`;

  if (!isClient || shouldReduceMotion || !hasIntersectionObserver) {
    return <span className={props.className}>{formattedTarget}</span>;
  }

  return <LiveStatCounter {...props} />;
}
