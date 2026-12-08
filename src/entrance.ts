import { useLayoutEffect, useRef } from 'react';
import { waapi } from 'animejs';

export function usePageEntrance(key: string) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const page = ref.current?.querySelector<HTMLElement>('.screen-content');
    if (!page || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const entrance = waapi.animate(page, {
      opacity: [0.72, 1],
      y: [8, 0],
      scale: [0.994, 1],
      ease: 'outCubic',
      duration: 235,
    });
    return () => { entrance.cancel(); };
  }, [key]);
  return ref;
}
