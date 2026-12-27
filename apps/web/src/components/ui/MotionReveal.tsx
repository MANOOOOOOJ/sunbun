'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { SUNBUN_SPRINGS, useCapabilities } from '@/components/motion';

interface MotionRevealProps {
  children: ReactNode;
  delay?: number;
  className?: string;
}

export function MotionReveal({ children, delay = 0, className = '' }: MotionRevealProps) {
  const { isClient, shouldReduceMotion, hasIntersectionObserver } = useCapabilities();

  if (!isClient || shouldReduceMotion || !hasIntersectionObserver) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ ...SUNBUN_SPRINGS.gentle, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
