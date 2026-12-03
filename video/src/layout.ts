// Geometry of the launch video, in pixels of the 1920x1080 frame, measured on the
// original render. A window's rect is the part of the recorded window that is on
// screen; its clip in public/footage has exactly that size.

export type Rect = { x: number; y: number; w: number; h: number };

/** Which corners of a window are its real, rounded corners (the others are cut by
 * the edge of the stage or of a panel). */
export type Corners = { tl: boolean; tr: boolean; br: boolean; bl: boolean };

export type WindowGeometry = { rect: Rect; corners: Corners; radius: number };

const all: Corners = { tl: true, tr: true, br: true, bl: true };

export type SpeedBadgeGeometry = { right: number; top: number; height: number; fontSize: number; padding: number };

export const single = {
  /** Everything recorded is clipped to this band; the caption bar sits under it. */
  stage: { x: 0, y: 24, w: 1920, h: 906 },
  windows: {
    standard: { rect: { x: 337, y: 50, w: 1246, h: 854 }, corners: all, radius: 12 },
    wide: {
      rect: { x: 151, y: 24, w: 1618, h: 882 },
      corners: { tl: false, tr: false, br: true, bl: true },
      radius: 14,
    },
  } satisfies Record<string, WindowGeometry>,
  speedBadge: { right: 60, top: 48, height: 44, fontSize: 24, padding: 18 } satisfies SpeedBadgeGeometry,
  /** Vertical center of the caption line. */
  captionY: 1001,
};

export type SplitGeometry = {
  /** x of the 2 px vertical rule between the panels. */
  divider: number;
  /** Bottom of the panels; a 2 px rule runs under them. */
  panelBottom: number;
  terminal: {
    side: "left" | "right";
    /** The window is clipped to this rect (its panel, minus the caption rule). */
    clip: Rect;
    window: WindowGeometry;
  };
  session: { side: "left" | "right"; browser: Rect };
  /** The panel whose label is in wine: the point of the scene. */
  active: "terminal" | "session";
  /** Vertical center of the panel labels. */
  labelY: number;
  speedBadge: SpeedBadgeGeometry;
  captionY: number;
};

export const splits: Record<"split-terminal-left" | "split-session-left", SplitGeometry> = {
  "split-terminal-left": {
    divider: 883,
    panelBottom: 940,
    terminal: {
      side: "left",
      clip: { x: 0, y: 0, w: 883, h: 930 },
      window: {
        rect: { x: 24, y: 196, w: 858, h: 648 },
        corners: { tl: true, tr: false, br: false, bl: true },
        radius: 10,
      },
    },
    session: { side: "right", browser: { x: 1035, y: 135, w: 733, h: 770 } },
    active: "session",
    labelY: 58.8,
    speedBadge: { right: 36, top: 40, height: 38, fontSize: 20, padding: 15 },
    captionY: 1011.5,
  },
  "split-session-left": {
    divider: 806,
    panelBottom: 940,
    terminal: {
      side: "right",
      clip: { x: 808, y: 110, w: 1112, h: 820 },
      window: {
        rect: { x: 830, y: 123, w: 1090, h: 794 },
        corners: { tl: true, tr: false, br: false, bl: true },
        radius: 12,
      },
    },
    session: { side: "left", browser: { x: 36, y: 135, w: 734, h: 770 } },
    active: "terminal",
    labelY: 58.8,
    speedBadge: { right: 36, top: 40, height: 38, fontSize: 20, padding: 15 },
    captionY: 1011.5,
  },
};

/** The browser frame drawn around the claude.ai/code recordings. */
export const browser = {
  radius: 10,
  barHeight: 40,
  dotSize: 11,
  dotCenters: [20, 40, 60],
  url: { left: 82, right: 14, top: 7, height: 26, radius: 8, textLeft: 12, fontSize: 16.5 },
  note: { top: 10, right: 12, height: 28, fontSize: 17.2, padding: 12 },
};

/** WITHOUT/WITH KHAROS badge, bottom left of the demo. */
export const modeBadge = { x: 40, height: 54, fontSize: 26, letterSpacing: 1.5, padding: 24 };

export const caption = { centerX: 1119, fontSize: 55.2 };

export const label = { fontSize: 27, letterSpacing: 1.35 };

/** Text lines are placed by the center of their line box. */
export type At = { cx: number; cy: number };

export const cards = {
  title: {
    wordmark: { coinX: 720.5, coinY: 471.5, coinDiameter: 184 },
    tagline: { cx: 958, cy: 671.5, fontSize: 63.8 },
  },
  promise: {
    lines: [
      { cx: 960, cy: 490 },
      { cx: 958, cy: 599.5 },
    ] satisfies At[],
    fontSize: 91.4,
  },
  closing: {
    lines: [
      { cx: 960, cy: 428.5 },
      { cx: 958, cy: 504 },
    ] satisfies At[],
    fontSize: 64.4,
    pills: { top: 605, height: 88, border: 2, padding: 41, gap: 31, fontSize: 44, textOffset: -3.5 },
  },
  end: {
    wordmark: { coinX: 793, coinY: 364, coinDiameter: 129 },
    tagline: { cx: 958, cy: 506.5, fontSize: 49.9 },
    pitch: { cx: 959, cy: 600.5, fontSize: 38.6 },
    url: { x: 644, y: 665, w: 632, h: 72, radius: 10, cx: 958.5, cy: 701, fontSize: 38 },
    subtitle: { cx: 959, cy: 770, fontSize: 26.4 },
    credit: { cx: 960, cy: 1031.5, fontSize: 18.3 },
  },
};
