import { useEffect, useState } from 'react';

/**
 * Tracks the part of the screen that is actually visible — on phones this
 * shrinks when the on-screen keyboard opens. The app shell sizes itself to
 * this area so the face, header and message bar all stay in view while typing.
 */
export function useVisibleViewport() {
  const [state, setState] = useState(() => ({
    height: typeof window !== 'undefined' ? (window.visualViewport?.height ?? window.innerHeight) : 0,
    offsetTop: 0,
    keyboardOpen: false,
  }));

  useEffect(() => {
    const vv = window.visualViewport;
    let baseline = Math.max(window.innerHeight, vv?.height ?? 0);
    let frame = 0;

    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const height = vv?.height ?? window.innerHeight;
        const offsetTop = vv?.offsetTop ?? 0;
        const active = document.activeElement;
        const editing = !!active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || (active as HTMLElement).isContentEditable);
        if (!editing) baseline = Math.max(height, window.innerHeight);
        // Keyboard is considered open when an input is focused and the visible area shrank noticeably.
        const keyboardOpen = editing && baseline - height > 120;
        // Stop the browser from scrolling the whole page up behind the keyboard.
        if (window.scrollY !== 0 && !keyboardOpen) window.scrollTo(0, 0);
        setState((prev) =>
          prev.height === height && prev.offsetTop === offsetTop && prev.keyboardOpen === keyboardOpen
            ? prev
            : { height, offsetTop, keyboardOpen },
        );
      });
    };

    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    window.addEventListener('focusin', update);
    window.addEventListener('focusout', update);
    return () => {
      cancelAnimationFrame(frame);
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      window.removeEventListener('focusin', update);
      window.removeEventListener('focusout', update);
    };
  }, []);

  return state;
}
