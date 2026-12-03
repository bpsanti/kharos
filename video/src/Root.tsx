import { getVideoMetadata } from "@remotion/media-utils";
import React from "react";
import { Composition, staticFile } from "remotion";
import { fontsReady } from "./fonts";
import { KharosLaunch, type VideoProps } from "./Video";
import { demo, DURATION_IN_FRAMES, FPS, HEIGHT, WIDTH } from "./timeline";

/** Every video clip the timeline uses. */
const clipSources = () =>
  [...new Set(demo.flatMap((scene) => scene.segments.flatMap((seg) => [seg.terminal, seg.session])))]
    .filter((clip) => clip !== undefined && clip.src.endsWith(".mp4"))
    .map((clip) => clip!.src);

export const RemotionRoot: React.FC = () => (
  <Composition
    id="KharosLaunch"
    component={KharosLaunch}
    width={WIDTH}
    height={HEIGHT}
    fps={FPS}
    durationInFrames={DURATION_IN_FRAMES}
    defaultProps={{ clipLengths: {} } satisfies VideoProps}
    calculateMetadata={async () => {
      await fontsReady;
      const entries = await Promise.all(
        clipSources().map(async (src) => {
          const { durationInSeconds } = await getVideoMetadata(staticFile(src));
          return [src, Math.floor(durationInSeconds * FPS + 0.001)] as const;
        }),
      );
      return { props: { clipLengths: Object.fromEntries(entries) } };
    }}
  />
);
