import React from "react";
import { colors, fonts, serifVariation } from "../theme";

type Face = "serif" | "italic" | "sans" | "bold" | "mono";

const faceStyle = (face: Face): React.CSSProperties => {
  switch (face) {
    case "serif":
      return { fontFamily: fonts.serif, fontVariationSettings: serifVariation, fontWeight: 400 };
    case "italic":
      return { fontFamily: fonts.serif, fontVariationSettings: serifVariation, fontWeight: 400, fontStyle: "italic" };
    case "sans":
      return { fontFamily: fonts.sans, fontWeight: 400 };
    case "bold":
      return { fontFamily: fonts.sans, fontWeight: 700 };
    case "mono":
      return { fontFamily: fonts.mono, fontWeight: 400 };
  }
};

export const textStyle = (face: Face, size: number, color: string = colors.ink): React.CSSProperties => ({
  ...faceStyle(face),
  fontSize: size,
  lineHeight: `${size}px`,
  color,
  whiteSpace: "nowrap",
});

/** One line of text centered on (cx, cy): cy is the middle of the line box. */
export const Line: React.FC<{
  cx: number;
  cy: number;
  face: Face;
  size: number;
  color?: string;
  letterSpacing?: number;
  opacity?: number;
  rise?: number;
  children: React.ReactNode;
}> = ({ cx, cy, face, size, color, letterSpacing, opacity = 1, rise = 0, children }) => (
  <div
    style={{
      position: "absolute",
      left: cx,
      top: cy - size / 2,
      transform: `translate(-50%, ${rise}px)`,
      opacity,
      letterSpacing,
      ...textStyle(face, size, color),
    }}
  >
    {children}
  </div>
);
