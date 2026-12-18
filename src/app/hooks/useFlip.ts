import { useLayoutEffect, useRef } from 'react';

/**
 * Slide list items from their old position to the new one when `orderKey` changes
 * (FLIP). Positions are measured on every render, so expanding a row in between
 * doesn't throw the next animation off.
 */
export function useFlip(orderKey: string) {
  const els = useRef(new Map<string, HTMLElement>());
  const tops = useRef(new Map<string, number>());
  const lastKey = useRef(orderKey);

  useLayoutEffect(() => {
    const animate = lastKey.current !== orderKey;
    lastKey.current = orderKey;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const next = new Map<string, number>();
    els.current.forEach((el, key) => {
      const top = el.offsetTop;
      next.set(key, top);
      const before = tops.current.get(key);
      if (!animate || reduce || before == null || Math.abs(before - top) < 2) return;
      el.style.transition = 'none';
      el.style.transform = `translateY(${before - top}px)`;
      el.classList.remove('moved');
      requestAnimationFrame(() => {
        el.style.transition = 'transform 520ms cubic-bezier(.2,.8,.2,1)';
        el.style.transform = '';
        el.classList.add('moved');
      });
    });
    tops.current = next;
  });

  return (key: string) => (el: HTMLElement | null) => {
    if (el) els.current.set(key, el);
    else els.current.delete(key);
  };
}
