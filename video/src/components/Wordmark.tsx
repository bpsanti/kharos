import React from "react";
import { Img } from "remotion";
import wordmark from "../../../assets/brand/wordmark.svg";

// The brand wordmark from assets/brand (coin mark and the name outlined from Iowan
// Old Style Bold). Its viewBox is 217 x 64 and the coin's outer ring is 59 units wide.
const VIEWBOX_W = 217;
const VIEWBOX_H = 64;
const COIN_CENTER = 32;

/** Places the wordmark by the center and diameter of its coin, as measured on screen. */
export const Wordmark: React.FC<{ coinX: number; coinY: number; coinDiameter: number; opacity?: number }> = ({
  coinX,
  coinY,
  coinDiameter,
  opacity = 1,
}) => {
  const scale = coinDiameter / 59;
  return (
    <Img
      src={wordmark}
      style={{
        position: "absolute",
        left: coinX - COIN_CENTER * scale,
        top: coinY - COIN_CENTER * scale,
        width: VIEWBOX_W * scale,
        height: VIEWBOX_H * scale,
        opacity,
      }}
    />
  );
};
