import { useEffect, useRef } from 'react';

/** Keys currently held (KeyboardEvent.code), kept in a ref so reading them never re-renders. */
export function usePressedKeys(enabled: boolean) {
  const keys = useRef(new Set<string>());

  useEffect(() => {
    const pressed = keys.current;
    if (!enabled) {
      pressed.clear();
      return;
    }
    const down = (event: KeyboardEvent) => {
      pressed.add(event.code);
      // Space would otherwise scroll or press a focused button.
      if (event.code === 'Space') event.preventDefault();
    };
    const up = (event: KeyboardEvent) => pressed.delete(event.code);
    const clear = () => pressed.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      pressed.clear();
    };
  }, [enabled]);

  return keys;
}

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
