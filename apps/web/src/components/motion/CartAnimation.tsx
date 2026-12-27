'use client';

import Image from 'next/image';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { SUNBUN_SPRINGS, useCapabilities } from './motion-config';

interface FlyingToken {
  id: number;
  imageSrc: string;
  alt: string;
  startX: number;
  startY: number;
  midX: number;
  midY: number;
  endX: number;
  endY: number;
}

interface CartAnimationContextValue {
  bagPulseKey: number;
  flyToBag: (sourceEl: HTMLElement | null, imageSrc: string, alt?: string) => void;
  pulseBag: () => void;
}

const CartAnimationContext = createContext<CartAnimationContextValue | undefined>(undefined);

function findVisibleBagTarget(): HTMLElement | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const candidates = document.querySelectorAll<HTMLElement>('[data-sunbun-bag-target="true"]');
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

/**
 * Coordinates flying thumbnail arcs from Add-to-Bag actions into whichever
 * navbar/mobile bag target is currently visible, plus bag badge bump events.
 */
export function CartAnimationProvider({ children }: { children: ReactNode }) {
  const { isClient, shouldReduceMotion } = useCapabilities();
  const [tokens, setTokens] = useState<FlyingToken[]>([]);
  const [bagPulseKey, setBagPulseKey] = useState(0);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      for (const timer of activeTimers) {
        clearTimeout(timer);
      }
      activeTimers.clear();
    };
  }, []);

  const pulseBag = useCallback(() => {
    setBagPulseKey((prev) => prev + 1);
  }, []);

  const removeToken = useCallback((id: number) => {
    setTokens((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const flyToBag = useCallback(
    (sourceEl: HTMLElement | null, imageSrc: string, alt = 'Sunbun item') => {
      pulseBag();

      if (!isClient || shouldReduceMotion || !sourceEl) {
        return;
      }

      const targetEl = findVisibleBagTarget();
      if (!targetEl) {
        return;
      }

      const sourceRect = sourceEl.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      if (sourceRect.width === 0 || targetRect.width === 0) {
        return;
      }

      const startX = sourceRect.left + sourceRect.width / 2 - 24;
      const startY = sourceRect.top + sourceRect.height / 2 - 24;
      const endX = targetRect.left + targetRect.width / 2 - 24;
      const endY = targetRect.top + targetRect.height / 2 - 24;
      const midX = (startX + endX) / 2;
      const midY = Math.min(startY, endY) - Math.max(48, Math.abs(endX - startX) * 0.18);

      const id = nextIdRef.current++;
      setTokens((prev) => [
        ...prev.slice(-3),
        { id, imageSrc, alt, startX, startY, midX, midY, endX, endY },
      ]);

      const safetyTimer = setTimeout(() => {
        timersRef.current.delete(safetyTimer);
        removeToken(id);
      }, 950);
      timersRef.current.add(safetyTimer);
    },
    [isClient, pulseBag, removeToken, shouldReduceMotion],
  );

  return (
    <CartAnimationContext.Provider value={{ bagPulseKey, flyToBag, pulseBag }}>
      {children}

      {/* Lightweight GPU-accelerated portal layer for flying bag items */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
      >
        <AnimatePresence>
          {tokens.map((token) => (
            <motion.div
              key={token.id}
              initial={{
                x: token.startX,
                y: token.startY,
                scale: 1,
                rotate: -6,
                opacity: 0.95,
              }}
              animate={{
                x: [token.startX, token.midX, token.endX],
                y: [token.startY, token.midY, token.endY],
                scale: [1, 1.12, 0.34],
                rotate: [-6, 8, 14],
                opacity: [0.95, 1, 0.25],
              }}
              exit={{ opacity: 0, scale: 0.2 }}
              transition={{
                duration: 0.56,
                ease: [0.22, 1, 0.36, 1],
              }}
              onAnimationComplete={() => {
                removeToken(token.id);
                pulseBag();
              }}
              className="fixed top-0 left-0 flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#FFD1DC] bg-[#FFF9FB]/95 p-1.5 shadow-[0_12px_28px_rgba(255,158,187,0.38)]"
            >
              <Image
                src={token.imageSrc}
                alt={token.alt}
                width={38}
                height={38}
                className="h-9 w-9 object-contain"
              />
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Subtle confirmation ripple around active bag trigger when updated */}
        <AnimatePresence mode="popLayout">
          {bagPulseKey > 0 && !shouldReduceMotion ? (
            <motion.span
              key={bagPulseKey}
              initial={{ opacity: 0 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={SUNBUN_SPRINGS.tactile}
              className="hidden"
            />
          ) : null}
        </AnimatePresence>
      </div>
    </CartAnimationContext.Provider>
  );
}

const NOOP_CONTEXT: CartAnimationContextValue = {
  bagPulseKey: 0,
  flyToBag: () => {},
  pulseBag: () => {},
};

/**
 * Safely returns cart animation helpers. Falls back to no-op handlers if used
 * inside isolated tests that mount a component outside CartAnimationProvider.
 */
export function useCartAnimation(): CartAnimationContextValue {
  const ctx = useContext(CartAnimationContext);
  return ctx ?? NOOP_CONTEXT;
}
