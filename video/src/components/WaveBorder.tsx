import React from "react";
import { colors } from "../theme";
import { WIDTH } from "../timeline";

// A row of scallops across the bottom of the title card: arcs that bulge upward
// between cusps, like the waves under the canoe in the logo.
const PERIOD = 47.33;
const FIRST_CUSP = 44.5;
const CUSP_Y = 957;
const ARC_RADIUS = 31;
const STROKE = 8.5;

const path = (() => {
  let d = `M ${FIRST_CUSP - PERIOD} ${CUSP_Y}`;
  for (let x = FIRST_CUSP - PERIOD; x < WIDTH + PERIOD; x += PERIOD) {
    d += ` A ${ARC_RADIUS} ${ARC_RADIUS} 0 0 1 ${(x + PERIOD).toFixed(2)} ${CUSP_Y}`;
  }
  return d;
})();

export const WaveBorder: React.FC<{ opacity: number }> = ({ opacity }) => (
  <svg width={WIDTH} height={1080} style={{ position: "absolute", left: 0, top: 0, opacity }}>
    <path d={path} fill="none" stroke={colors.wave} strokeWidth={STROKE} strokeLinejoin="miter" />
  </svg>
);
