// Colors and type of the launch video. The palette is the kharos brand palette
// (assets/brand/README.md); the extra tones were sampled from the original render.

export const colors = {
  /** Osso: the page background of every card and scene. */
  bone: "#F7F1EA",
  /** Sangue de boi: titles, captions and the speed badge. */
  ink: "#3F0F16",
  /** Vinho: the active panel label, the WITH KHAROS badge, pills and links. */
  wine: "#7A1F2B",
  /** Left panel of the split scenes, a shade darker than the page. */
  panel: "#EAE4DD",
  /** The 2 px rules that separate the split panels and the caption bar. */
  rule: "#DDD7D0",
  /** The label of the panel that is not the point of the scene. */
  mutedLabel: "#675D57",
  /** WITHOUT KHAROS badge. */
  withoutFill: "#E5DFD8",
  withoutBorder: "#9F9992",
  withoutText: "#584F49",
  /** Speed badge fill: a touch lighter than the page so it reads over a terminal too. */
  badgeFill: "rgba(250, 244, 239, 0.92)",
  /** Wave border under the title. */
  wave: "#BCACA9",
  /** End card: the github.com pill, the subtitle and the music credit. */
  urlFill: "#EAE1DB",
  subtitle: "#5C3A3D",
  credit: "#887673",
  /** Browser frame drawn around the claude.ai/code recordings. */
  browserBar: "#2A2826",
  browserUrlFill: "#1F1D1B",
  browserDot: "#494743",
  browserUrlText: "#CFCBC6",
  browserPage: "#181818",
  /** "page recorded after the session ended" pill over the session page. */
  noteFill: "#E4DFD9",
} as const;

/** Window drop shadow shared by the terminal and browser frames. */
export const windowShadow = "0 30px 90px rgba(35, 10, 12, 0.36)";

// Font families are registered in src/fonts.ts. Newsreader stands in for Iowan Old
// Style, TeX Gyre Heros for Helvetica Neue and DejaVu Sans Mono for Menlo, the
// faces the original was set in; each was the closest open font in a side-by-side
// comparison against the original frames.
export const fonts = {
  serif: "Newsreader",
  sans: "TeX Gyre Heros",
  mono: "DejaVu Sans Mono",
} as const;

/** Newsreader has an optical size axis; its text cut matches the original best. */
export const serifVariation = "'opsz' 16";
