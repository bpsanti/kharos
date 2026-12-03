import React from "react";
import type { SpeedBadgeGeometry } from "../layout";
import { label as labelStyle, modeBadge } from "../layout";
import { colors } from "../theme";
import { textStyle } from "./Text";

/** "sped up 4x", top right of the stage or of a panel. `right` is the badge's right
 * edge, in frame pixels. */
export const SpeedBadge: React.FC<{ geometry: SpeedBadgeGeometry; right: number; label: string; opacity: number }> = ({
  geometry,
  right,
  label,
  opacity,
}) => (
  <div
    style={{
      position: "absolute",
      right: 1920 - right,
      top: geometry.top,
      height: geometry.height,
      boxSizing: "border-box",
      padding: `0 ${geometry.padding - 1.5}px`,
      border: `1.5px solid ${colors.ink}`,
      borderRadius: geometry.height / 2,
      background: colors.badgeFill,
      display: "flex",
      alignItems: "center",
      opacity,
      ...textStyle("bold", geometry.fontSize, colors.ink),
    }}
  >
    sped up {label}
  </div>
);

/** WITHOUT KHAROS / WITH KHAROS, bottom left of the demo. */
export const ModeBadge: React.FC<{ mode: "without" | "with"; top: number; opacity: number }> = ({ mode, top, opacity }) => {
  const without = mode === "without";
  const border = without ? 2 : 0;
  return (
    <div
      style={{
        position: "absolute",
        left: modeBadge.x,
        top,
        height: modeBadge.height,
        boxSizing: "border-box",
        padding: `0 ${modeBadge.padding - border}px`,
        border: without ? `${border}px solid ${colors.withoutBorder}` : undefined,
        borderRadius: modeBadge.height / 2,
        paddingBottom: 2,
        background: without ? colors.withoutFill : colors.wine,
        display: "flex",
        alignItems: "center",
        letterSpacing: modeBadge.letterSpacing,
        opacity,
        ...textStyle("bold", modeBadge.fontSize, without ? colors.withoutText : colors.bone),
      }}
    >
      {without ? "WITHOUT KHAROS" : "WITH KHAROS"}
    </div>
  );
};

/** The uppercase title over a panel of a split scene; the panel that is the point of
 * the scene has its label in wine, the other one in grey. */
export const PanelLabel: React.FC<{ text: string; cx: number; cy: number; active: boolean; opacity: number }> = ({
  text,
  cx,
  cy,
  active,
  opacity,
}) => (
  <div
    style={{
      position: "absolute",
      left: cx,
      top: cy - labelStyle.fontSize / 2,
      transform: "translateX(-50%)",
      letterSpacing: labelStyle.letterSpacing,
      opacity,
      ...textStyle("bold", labelStyle.fontSize, active ? colors.wine : colors.mutedLabel),
    }}
  >
    {text}
  </div>
);
