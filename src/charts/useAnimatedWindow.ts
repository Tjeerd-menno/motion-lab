import { useLayoutEffect, useRef, useState } from "react";
import { animate } from "motion/react";

/** Animate the viewport, never the recorded measurements. */
export function useAnimatedWindow(target: number, enabled: boolean) {
  const [displayed, setDisplayed] = useState(target);
  const current = useRef(target);

  useLayoutEffect(() => {
    // Snap when motion is disabled, time moves backwards, or the stream resumes after a gap.
    if (!enabled || target < current.current || target - current.current > 2000) {
      current.current = target;
      setDisplayed(target);
      return;
    }
    if (current.current === target) return;
    const controls = animate(current.current, target, {
      duration: 0.24,
      ease: "easeOut",
      onUpdate: value => {
        current.current = value;
        setDisplayed(value);
      },
    });
    return () => controls.stop();
  }, [target, enabled]);

  return enabled ? displayed : target;
}
