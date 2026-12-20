import { type RefObject, useContext, useEffect, useLayoutEffect, useReducer, useRef } from 'react';

import { MotionContext } from './context';
import { type Frame, sameTarget, Scene, type Target } from './scene';

const reduced = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * What to draw for `target` this frame. The first target is drawn as is; each later one is reached
 * from what is on screen over the target's timings, one re-render per animation frame.
 */
export function useScene(target: Target, ref: RefObject<Element | null>): Frame {
  const settings = useContext(MotionContext);
  const scene = useRef<Scene | null>(null);
  const last = useRef<Target | null>(null);
  const pending = useRef(0);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  if (!scene.current) {
    scene.current = new Scene();
    scene.current.jump(target);
    last.current = target;
  }

  useLayoutEffect(() => {
    const s = scene.current!;
    if (sameTarget(last.current, target)) return;
    last.current = target;
    const { clock } = settings;
    clock.cancel(pending.current);
    const still =
      !settings.enabled ||
      reduced() ||
      (typeof document !== 'undefined' && document.hidden) ||
      !settings.visible(ref.current);
    if (still) {
      s.jump(target);
      redraw();
      return;
    }
    s.start(target, settings.scale);
    const t0 = clock.now();
    const tick = () => {
      const done = s.at(clock.now() - t0);
      redraw();
      if (!done) pending.current = clock.frame(tick);
    };
    pending.current = clock.frame(tick);
    redraw();
  }, [target, settings, ref]);

  useEffect(() => {
    const { clock } = settings;
    return () => clock.cancel(pending.current);
  }, [settings]);

  return scene.current.shown;
}
