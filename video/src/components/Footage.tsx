import React, { createContext, useContext } from "react";
import { Freeze, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import type { Clip } from "../timeline";

/** Length in frames of every video clip, read when the render starts (see Root.tsx),
 * so a clip can be replaced by one of another length. */
export const ClipLengths = createContext<Record<string, number>>({});

const fill: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" };

/** A recorded clip filling its parent. Before the clip starts (its `lead`) the first
 * frame is held; after it ends the last frame is held, so a part can outlast its clip. */
export const Footage: React.FC<{ clip: Clip }> = ({ clip }) => {
  const frame = useCurrentFrame();
  const lengths = useContext(ClipLengths);
  const src = staticFile(clip.src);
  if (!clip.src.endsWith(".mp4")) {
    return <Img src={src} style={fill} />;
  }
  const length = lengths[clip.src];
  if (length === undefined) {
    throw new Error(`No length for ${clip.src}: is it listed by clipSources()?`);
  }
  const lead = clip.lead ?? 0;
  const local = frame - lead;
  const video = <OffthreadVideo src={src} muted style={fill} />;
  if (local >= 0 && local < length) {
    return (
      <Sequence from={lead} layout="none">
        {video}
      </Sequence>
    );
  }
  return <Freeze frame={local < 0 ? 0 : length - 1}>{video}</Freeze>;
};
