// The script of the launch video: every text, every timing and every recorded clip.
// Change a text or a timing here; src/layout.ts holds the geometry.
//
// Durations are in seconds and are converted to frames one by one, so the cuts stay
// on the frames of the original edit. Each part starts where the one before it ends:
// lengthening a part pushes everything after it.
// Delays inside a part ("at", "delay") count from the start of that part.

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

export const toFrames = (seconds: number) => Math.round(seconds * FPS);

/** A fade-in, in frames from the start of its part. Fades in this way ease like a
 * CSS transition ("ease"); crossfades between scenes and clips are linear. */
export type Fade = { delay: number; duration: number };

/** A speed marker change: from `at` seconds into the segment, the badge shows `label`
 * ("sped up <label>"); null hides it while the footage plays in real time. */
export type Speed = { at: number; label: string | null };

/** A recorded clip in public/footage. `lead` is how many frames the first frame is
 * held before the clip plays: the original blended those frames with the previous
 * scene, so the clip starts after them. */
export type Clip = { src: string; lead?: number };

export type Segment = {
  id: string;
  duration: number;
  caption: string;
  speeds: Speed[];
  /** The terminal recording. */
  terminal: Clip;
  /** The claude.ai/code recording (split scenes only), and an optional note pill on it. */
  session?: Clip;
  sessionNote?: string;
  /** Single scene only: the "wide" window shows the terminal larger, its top cut by the stage. */
  window?: "standard" | "wide";
  /** How the panels of a split scene appear when this segment starts. By default they
   * just take over; a fade replays their entrance and fades the previous one out. */
  enter?: {
    session?: Fade & { outgoing: number };
    terminalLabel?: Fade & { outgoing: number };
  };
};

export type Layout = "split-terminal-left" | "split-session-left" | "single";

export type DemoScene = {
  id: string;
  layout: Layout;
  mode: "without" | "with";
  segments: Segment[];
};

/** Transitions shared by the whole video, in frames. */
export const transitions = {
  /** Every card and scene crossfades over the one before it, linearly. */
  scene: 8,
  /** A segment's footage crossfades over the previous segment's, linearly. */
  footage: 8,
  /** Caption change: the old caption fades out linearly, then the new one fades in
   * and rises into place. */
  captionOut: 8,
  captionIn: { delay: 6.5, duration: 11 },
  captionRise: 6,
  /** The first caption of the demo, after the scene fade. */
  firstCaption: { delay: 5, duration: 13 },
  /** WITHOUT/WITH KHAROS badge: it fades in, and when the mode changes the old one
   * fades out with the scene while the new one fades in. */
  modeIn: { delay: 2.5, duration: 10 },
  modeOut: 8,
  /** The speed badge fades in linearly at every segment start and leaves with its segment. */
  speedBadge: 8,
} as const;

/** Titles over the two panels of the split scenes. */
export const panelLabels = {
  terminal: "YOUR TERMINAL",
  session: "THE SESSION, ON CLAUDE.AI/CODE",
};

export const title = {
  duration: 4.533,
  tagline: "Your agents, on the other shore.",
  wordmarkIn: { delay: 2, duration: 20 },
  /** The tagline and the wave border under it. */
  taglineIn: { delay: 43, duration: 17 },
};

export const promise = {
  duration: 4.5,
  lines: [
    { text: "Orchestrate your cloud sessions", in: { delay: 7, duration: 17 } },
    { text: "from your own machine.", in: { delay: 30, duration: 16 } },
  ],
};

export const demo: DemoScene[] = [
  {
    id: "without",
    layout: "split-terminal-left",
    mode: "without",
    segments: [
      {
        id: "without",
        duration: 8,
        caption: "Your cloud session is running. Your terminal can’t see it.",
        speeds: [
          { at: 0, label: "2x" },
          { at: 2.633, label: null },
        ],
        terminal: { src: "footage/without-terminal.mp4", lead: 7 },
        session: { src: "footage/without-session-page.png" },
        sessionNote: "page recorded after the session ended",
        enter: { session: { delay: 6, duration: 13, outgoing: 0 } },
      },
    ],
  },
  {
    id: "with-terminal",
    layout: "single",
    mode: "with",
    segments: [
      {
        id: "install",
        duration: 7.1,
        caption: "Paste the link. Ask Claude to install and set it up.",
        speeds: [
          { at: 0, label: "2x" },
          { at: 3.567, label: "4x" },
        ],
        terminal: { src: "footage/install-terminal.mp4", lead: 7 },
      },
      {
        id: "setup",
        duration: 16.767,
        caption: "Claude sets it up. It asks only what it can’t settle.",
        speeds: [
          { at: 0, label: "4x" },
          { at: 2.767, label: "6x" },
          { at: 5.933, label: "2x" },
          { at: 8.433, label: "3x" },
          { at: 11.433, label: "1.3x" },
          { at: 13.433, label: "4x" },
        ],
        terminal: { src: "footage/setup-terminal.mp4", lead: 8 },
      },
      {
        id: "once",
        duration: 3.633,
        caption: "Once per account and repository.",
        speeds: [{ at: 0, label: null }],
        terminal: { src: "footage/once-terminal.mp4", lead: 7 },
      },
      {
        id: "ask",
        duration: 8,
        caption: "Then just ask, in plain words.",
        speeds: [{ at: 0, label: "1.5x" }],
        terminal: { src: "footage/ask-terminal.mp4", lead: 8 },
        window: "wide",
      },
    ],
  },
  {
    id: "with-split",
    layout: "split-session-left",
    mode: "with",
    segments: [
      {
        id: "launch",
        duration: 20.567,
        caption: "Claude launches it. kharos follows it. You keep working.",
        speeds: [
          { at: 0, label: "6x" },
          { at: 7.067, label: null },
        ],
        terminal: { src: "footage/launch-terminal.mp4", lead: 8 },
        session: { src: "footage/launch-session-page.mp4", lead: 8 },
      },
      {
        id: "notify",
        duration: 15.333,
        caption: "It tells you when it needs you, or is done.",
        speeds: [
          { at: 0, label: "8x" },
          { at: 3.6, label: "2x" },
          { at: 6.9, label: null },
        ],
        terminal: { src: "footage/notify-terminal.mp4" },
        session: { src: "footage/notify-session-page.mp4", lead: 10 },
        enter: {
          session: { delay: 0, duration: 10, outgoing: 6 },
          terminalLabel: { delay: 7, duration: 9, outgoing: 6 },
        },
      },
    ],
  },
];

export const closing = {
  duration: 5.5,
  text: ["kharos is not an orchestrator. It helps the one doing", "the orchestrating:"],
  pills: [
    { text: "you", in: { delay: 26, duration: 11 } },
    { text: "a Claude Code session", in: { delay: 38, duration: 11 } },
    { text: "a script", in: { delay: 50, duration: 11 } },
  ],
  pillRise: 12,
};

export const end = {
  duration: 5.967,
  tagline: "Your agents, on the other shore.",
  pitch: "Orchestrate your cloud sessions from your own machine.",
  url: "github.com/bpsanti/kharos",
  subtitle: "A plugin for Claude Code",
  credit: "Music: “Jellyfish in Space” by Kevin MacLeod (incompetech.com), licensed under CC BY 4.0",
  wordmarkIn: { delay: 1, duration: 15 },
  taglineIn: { delay: 2, duration: 12 },
  pitchIn: { delay: 18, duration: 16 },
  /** The url pill, the subtitle and the credit appear together. */
  restIn: { delay: 34, duration: 16 },
};

/** The music bed, with its fade-in and fade-out. */
export const music = "audio/jellyfish-in-space.m4a";

// Derived frame positions -------------------------------------------------------

export type Placed<T> = T & { from: number; frames: number };

const place = <T extends { duration: number }>(items: T[], start: number): Placed<T>[] => {
  let from = start;
  return items.map((item) => {
    const frames = toFrames(item.duration);
    const placed = { ...item, from, frames };
    from += frames;
    return placed;
  });
};

const titleFrames = toFrames(title.duration);
const promiseFrames = toFrames(promise.duration);
const demoStart = titleFrames + promiseFrames;

export const demoScenes = (() => {
  let from = demoStart;
  return demo.map((scene) => {
    const segments = place(scene.segments, from);
    const frames = segments.reduce((sum, s) => sum + s.frames, 0);
    const placed = { ...scene, segments, from, frames };
    from += frames;
    return placed;
  });
})();

const demoEnd = demoScenes.reduce((endFrame, scene) => Math.max(endFrame, scene.from + scene.frames), demoStart);

export const parts = {
  title: { from: 0, frames: titleFrames },
  promise: { from: titleFrames, frames: promiseFrames },
  demo: { from: demoStart, frames: demoEnd - demoStart },
  closing: { from: demoEnd, frames: toFrames(closing.duration) },
  end: { from: demoEnd + toFrames(closing.duration), frames: toFrames(end.duration) },
};

export const DURATION_IN_FRAMES = parts.end.from + parts.end.frames;
