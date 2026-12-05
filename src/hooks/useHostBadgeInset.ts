import { useEffect, useState } from 'react';

/**
 * The hosting provider pins a small badge (an iframe) to the bottom of the
 * screen. When the phone keyboard opens, the badge rides up with it and lands
 * right on top of the message bar. This measures how many pixels of the
 * *visible* screen the badge covers, so the message bar can sit just above it
 * whether the keyboard is open or not. Returns 0 when there's no badge or the
 * user has hidden it.
 */
export function useHostBadgeInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    let frame = 0;

    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const vv = window.visualViewport;
        const visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
        let cover = 0;
        document.querySelectorAll('iframe').forEach((el) => {
          if (el.closest('#root')) return;
          const style = getComputedStyle(el);
          if (style.position !== 'fixed' || style.display === 'none' || style.visibility === 'hidden') return;
          const r = el.getBoundingClientRect();
          if (r.width < 4 || r.height < 4) return;
          // Only badges anchored to the bottom edge, and only while small (not an opened panel).
          if (r.height > 160 || r.bottom < visibleBottom - 24) return;
          // The badge frame is clipped down to the pill that's actually drawn
          // ("M left top H right V bottom ..."). Use the top of what's visible;
          // a frame clipped to nothing hasn't appeared yet.
          const clip = style.clipPath || '';
          let top = 0;
          if (clip.startsWith('path(')) {
            const tops = [...clip.matchAll(/M\s*([\d.]+)[ ,]+([\d.]+)\s*H/g)].map((m) => Number(m[2]));
            if (!tops.length) return;
            top = Math.min(...tops);
          }
          cover = Math.max(cover, visibleBottom - (r.top + top));
        });
        const next = Math.max(0, Math.min(160, Math.round(cover)));
        setInset((prev) => (Math.abs(prev - next) < 2 ? prev : next));
      });
    };

    measure();
    // The badge loads late and can be dismissed at any time, so check now and then.
    const timer = window.setInterval(measure, 1200);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', measure);
    vv?.addEventListener('scroll', measure);
    window.addEventListener('resize', measure);
    window.addEventListener('focusin', measure);
    window.addEventListener('focusout', measure);
    return () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      vv?.removeEventListener('resize', measure);
      vv?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      window.removeEventListener('focusin', measure);
      window.removeEventListener('focusout', measure);
    };
  }, []);

  return inset;
}
