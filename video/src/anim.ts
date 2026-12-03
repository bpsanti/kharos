import { Easing, interpolate } from "remotion";
import type { Fade } from "./timeline";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** The CSS "ease" curve, which the original's entrances follow. */
const ease = Easing.bezier(0.25, 0.1, 0.25, 1);

/** Opacity (0 to 1) of an entrance at `frame`. */
export const fadeIn = (frame: number, fade: Fade): number =>
  fade.duration <= 0
    ? frame >= fade.delay
      ? 1
      : 0
    : interpolate(frame, [fade.delay, fade.delay + fade.duration], [0, 1], { ...clamp, easing: ease });

/** Linear crossfade-in over `duration` frames from frame 0. With `early`, the first
 * frame already shows one step of it, as the original's scene changes do. */
export const crossfadeIn = (frame: number, duration: number, early = false): number =>
  duration <= 0 ? 1 : interpolate(frame, [early ? -1 : 0, (early ? -1 : 0) + duration], [0, 1], clamp);

/** Linear fade from 1 to 0 that starts at `start` and lasts `duration` frames. */
export const fadeOut = (frame: number, start: number, duration: number): number =>
  duration <= 0 ? (frame < start ? 1 : 0) : interpolate(frame, [start, start + duration], [1, 0], clamp);
