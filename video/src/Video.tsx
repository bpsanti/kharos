import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { crossfadeIn } from "./anim";
import { ClipLengths } from "./components/Footage";
import { ClosingCard, EndCard, PromiseCard, TitleCard } from "./scenes/Cards";
import { Demo } from "./scenes/Demo";
import { colors } from "./theme";
import { music, parts, transitions } from "./timeline";

export type VideoProps = { clipLengths: Record<string, number> };

const order: { part: keyof typeof parts; Component: React.FC }[] = [
  { part: "title", Component: TitleCard },
  { part: "promise", Component: PromiseCard },
  { part: "demo", Component: Demo },
  { part: "closing", Component: ClosingCard },
  { part: "end", Component: EndCard },
];

/** Every part after the first fades in over the one before it, which stays on
 * screen until the fade is over. */
const FadeInOver: React.FC<{ fade: boolean; children: React.ReactNode }> = ({ fade, children }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ opacity: fade ? crossfadeIn(frame, transitions.scene, true) : 1 }}>
      {children}
    </AbsoluteFill>
  );
};

export const KharosLaunch: React.FC<VideoProps> = ({ clipLengths }) => (
  <ClipLengths.Provider value={clipLengths}>
    <AbsoluteFill style={{ background: colors.bone }}>
      {order.map(({ part, Component }, i) => (
        <Sequence
          key={part}
          from={parts[part].from}
          durationInFrames={parts[part].frames + (i < order.length - 1 ? transitions.scene : 0)}
          name={part}
        >
          <FadeInOver fade={i > 0}>
            <Component />
          </FadeInOver>
        </Sequence>
      ))}
      <Audio src={staticFile(music)} />
    </AbsoluteFill>
  </ClipLengths.Provider>
);
