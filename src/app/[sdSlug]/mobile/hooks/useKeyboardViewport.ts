import { useEffect, useState } from "react";

export interface KeyboardViewport {
  top: number;
  height: number;
}

// Browser toolbars also shorten the visual viewport, by less than this.
const MIN_KEYBOARD_HEIGHT = 120;

const isTyping = () => {
  const el = document.activeElement;
  return !!el && (el.matches("input, textarea") || (el as HTMLElement).isContentEditable);
};

const readKeyboardViewport = (): KeyboardViewport | null => {
  const viewport = window.visualViewport;
  if (!viewport || !isTyping()) return null;
  // Pinch zoom shortens the visual viewport too; scale takes that back out.
  const hidden = document.documentElement.clientHeight - viewport.height * viewport.scale;
  return hidden > MIN_KEYBOARD_HEIGHT ? { top: viewport.offsetTop, height: viewport.height } : null;
};

// The part of the page left visible above the on-screen keyboard, or null while the keyboard is closed.
export const useKeyboardViewport = (): KeyboardViewport | null => {
  const [state, setState] = useState<KeyboardViewport | null>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = readKeyboardViewport();
        setState((prev) => (prev?.top === next?.top && prev?.height === next?.height ? prev : next));
      });
    };

    update();
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
    };
  }, []);

  return state;
};
