'use client';

import { motion, useScroll, useSpring } from 'framer-motion';

/**
 * Smooth pastel scroll progress indicator running across the top edge on mobile & desktop.
 */
export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 26,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-50 h-[3px] origin-left bg-gradient-to-r from-[#FF9EBB] via-[#93D5FF] to-[#D15680]"
    />
  );
}
