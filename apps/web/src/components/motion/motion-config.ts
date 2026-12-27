'use client';

import { useSyncExternalStore } from 'react';
import { useReducedMotion, type Transition } from 'framer-motion';

/**
 * Shared spring presets crafted for Sunbun's airy pastel physics.
 * Tuned for natural acceleration, gentle overshoot, and crisp settling.
 */
export const SUNBUN_SPRINGS = {
  /** Tactile micro-interactions (buttons, chips, bag bump) */
  tactile: { type: 'spring', stiffness: 420, damping: 26, mass: 0.7 } satisfies Transition,
  /** Content & card viewport entrances */
  gentle: { type: 'spring', stiffness: 220, damping: 24, mass: 0.9 } satisfies Transition,
  /** Interactive product showcase transitions & 3D card tilt */
  showcase: { type: 'spring', stiffness: 260, damping: 22, mass: 0.85 } satisfies Transition,
  /** Desktop magnetic CTA cursor tracking */
  magnetic: { stiffness: 260, damping: 18, mass: 0.55 },
  /** Pointer tilt tracking for product cards and hero tubes */
  tilt: { stiffness: 240, damping: 24, mass: 0.6 },
  /** Liquid blob & atmospheric parallax drift */
  liquid: { stiffness: 110, damping: 22, mass: 1.1 },
} as const;

export interface MotionCapabilities {
  isClient: boolean;
  canUseFinePointer: boolean;
  shouldReduceMotion: boolean;
  isLowPowerDevice: boolean;
  hasIntersectionObserver: boolean;
  enableRichPointerPhysics: boolean;
  enableAmbientParticles: boolean;
}

const emptySubscribe = () => () => {};

function subscribeFinePointer(callback: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mql = window.matchMedia('(pointer: fine) and (hover: hover)');
  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', callback);
    return () => mql.removeEventListener('change', callback);
  }
  mql.addListener(callback);
  return () => mql.removeListener(callback);
}

function getFinePointerSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(pointer: fine) and (hover: hover)').matches;
}

function getLowPowerSnapshot(): boolean {
  if (typeof navigator === 'undefined') {
    return false;
  }
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
  const navWithMemory = navigator as Navigator & { deviceMemory?: number };
  const memory = typeof navWithMemory.deviceMemory === 'number' ? navWithMemory.deviceMemory : 8;
  return cores <= 4 || memory <= 2;
}

function getIntersectionObserverSnapshot(): boolean {
  return typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function';
}

/**
 * Hydration-safe client check powered by useSyncExternalStore.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

/**
 * Detects user accessibility preferences, pointer hardware, and CPU tier
 * without synchronous setState in useEffect or SSR hydration mismatches.
 */
export function useCapabilities(): MotionCapabilities {
  const isClient = useIsClient();
  const prefersReduced = useReducedMotion();
  const canUseFinePointer = useSyncExternalStore(
    subscribeFinePointer,
    getFinePointerSnapshot,
    () => false,
  );
  const isLowPowerDevice = useSyncExternalStore(
    emptySubscribe,
    getLowPowerSnapshot,
    () => false,
  );
  const hasIntersectionObserver = useSyncExternalStore(
    emptySubscribe,
    getIntersectionObserverSnapshot,
    () => false,
  );

  const shouldReduceMotion = Boolean(prefersReduced);
  const enableRichPointerPhysics = isClient && canUseFinePointer && !shouldReduceMotion;
  const enableAmbientParticles = isClient && !shouldReduceMotion && !isLowPowerDevice;

  return {
    isClient,
    canUseFinePointer,
    shouldReduceMotion,
    isLowPowerDevice,
    hasIntersectionObserver,
    enableRichPointerPhysics,
    enableAmbientParticles,
  };
}
