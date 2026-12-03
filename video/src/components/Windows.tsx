import React from "react";
import type { Corners, Rect, WindowGeometry } from "../layout";
import { browser } from "../layout";
import { colors, windowShadow } from "../theme";
import type { Clip } from "../timeline";
import { Footage } from "./Footage";
import { textStyle } from "./Text";

const radii = (c: Corners, r: number) =>
  `${c.tl ? r : 0}px ${c.tr ? r : 0}px ${c.br ? r : 0}px ${c.bl ? r : 0}px`;

const place = (r: Rect): React.CSSProperties => ({ position: "absolute", left: r.x, top: r.y, width: r.w, height: r.h });

/** A recorded terminal window: the clip with the window's rounded corners and shadow. */
export const TerminalWindow: React.FC<{ geometry: WindowGeometry; clip: Clip }> = ({ geometry, clip }) => (
  <div
    style={{
      ...place(geometry.rect),
      borderRadius: radii(geometry.corners, geometry.radius),
      overflow: "hidden",
      boxShadow: windowShadow,
      background: "#181111",
    }}
  >
    <Footage clip={clip} />
  </div>
);

/** The browser frame around a claude.ai/code recording: a bar with three dots and
 * the address, then the page clip. `note` is a pill over the top right of the page. */
export const BrowserWindow: React.FC<{ rect: Rect; clip: Clip; note?: string | undefined }> = ({ rect, clip, note }) => {
  const b = browser;
  return (
    <div
      style={{
        ...place(rect),
        borderRadius: b.radius,
        overflow: "hidden",
        boxShadow: windowShadow,
        background: colors.browserPage,
      }}
    >
      <div style={{ position: "absolute", left: 0, top: 0, width: rect.w, height: b.barHeight, background: colors.browserBar }}>
        {b.dotCenters.map((cx) => (
          <div
            key={cx}
            style={{
              position: "absolute",
              left: cx - b.dotSize / 2,
              top: b.barHeight / 2 - b.dotSize / 2,
              width: b.dotSize,
              height: b.dotSize,
              borderRadius: "50%",
              background: colors.browserDot,
            }}
          />
        ))}
        <div
          style={{
            position: "absolute",
            left: b.url.left,
            right: b.url.right,
            top: b.url.top,
            height: b.url.height,
            borderRadius: b.url.radius,
            background: colors.browserUrlFill,
            display: "flex",
            alignItems: "center",
            paddingLeft: b.url.textLeft,
            paddingBottom: 3,
            ...textStyle("sans", b.url.fontSize, colors.browserUrlText),
            lineHeight: `${b.url.height}px`,
          }}
        >
          claude.ai/code
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, top: b.barHeight, width: rect.w, height: rect.h - b.barHeight }}>
        <Footage clip={clip} />
      </div>
      {note ? (
        <div
          style={{
            position: "absolute",
            right: b.note.right,
            top: b.barHeight + b.note.top,
            height: b.note.height,
            padding: `0 ${b.note.padding}px`,
            borderRadius: b.note.height / 2,
            background: colors.noteFill,
            display: "flex",
            alignItems: "center",
            ...textStyle("sans", b.note.fontSize, colors.ink),
          }}
        >
          {note}
        </div>
      ) : null}
    </div>
  );
};
