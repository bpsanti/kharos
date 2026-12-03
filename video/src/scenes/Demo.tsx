import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { crossfadeIn, fadeIn, fadeOut } from "../anim";
import { ModeBadge, PanelLabel, SpeedBadge } from "../components/Badges";
import { Line } from "../components/Text";
import { BrowserWindow, TerminalWindow } from "../components/Windows";
import type { Rect, SpeedBadgeGeometry, SplitGeometry } from "../layout";
import { caption as captionStyle, single, splits } from "../layout";
import { colors } from "../theme";
import type { Fade, Layout, Placed, Segment } from "../timeline";
import { demoScenes, FPS, panelLabels, parts, transitions } from "../timeline";

// Frames in this file are relative to the start of the demo (parts.demo.from), the
// part of the video between the promise card and the closing card.

type Scene = (typeof demoScenes)[number];
type Seg = Placed<Segment>;

const local = (absolute: number) => absolute - parts.demo.from;
const noFade: Fade = { delay: 0, duration: 0 };

const Fill: React.FC<{ rect: Rect; color: string }> = ({ rect, color }) => (
  <div style={{ position: "absolute", left: rect.x, top: rect.y, width: rect.w, height: rect.h, background: color }} />
);

/** Content clipped to `rect`, with its children still placed in frame coordinates. */
const Clip: React.FC<{ rect: Rect; children: React.ReactNode }> = ({ rect, children }) => (
  <div style={{ position: "absolute", left: rect.x, top: rect.y, width: rect.w, height: rect.h, overflow: "hidden" }}>
    <div style={{ position: "absolute", left: -rect.x, top: -rect.y, width: 1920, height: 1080 }}>{children}</div>
  </div>
);

const Opacity: React.FC<{ value: number; children: React.ReactNode }> = ({ value, children }) => (
  <AbsoluteFill style={{ opacity: value }}>{children}</AbsoluteFill>
);

/** Frames a segment's layers stay on screen after the segment ends: under the next
 * segment's fade, or under the next scene's fade for the last segment. */
const tail = (scene: Scene, k: number, between: number) =>
  k < scene.segments.length - 1 ? between : transitions.scene;

/** A segment's layer. It fades in with `enter` (or with the scene, for the first
 * segment) and, when the next segment replays its entrance, fades out over `outgoing`
 * frames after its end. */
const SegmentLayer: React.FC<{
  scene: Scene;
  seg: Seg;
  k: number;
  enter: Fade;
  outgoing: number;
  children: React.ReactNode;
}> = ({ scene, seg, k, enter, outgoing, children }) => {
  const last = k === scene.segments.length - 1;
  const frames = seg.frames + (last ? transitions.scene : outgoing);
  return (
    <Sequence from={seg.from - scene.from} durationInFrames={frames} layout="none">
      <SegmentOpacity seg={seg} enter={enter} outgoing={last ? 0 : outgoing}>
        {children}
      </SegmentOpacity>
    </Sequence>
  );
};

const SegmentOpacity: React.FC<{ seg: Seg; enter: Fade; outgoing: number; children: React.ReactNode }> = ({
  seg,
  enter,
  outgoing,
  children,
}) => {
  const frame = useCurrentFrame();
  const out = outgoing > 0 ? fadeOut(frame, seg.frames, outgoing) : 1;
  return <Opacity value={fadeIn(frame, enter) * out}>{children}</Opacity>;
};

/** The terminal footage of every segment, each fading in over the previous one. */
const TerminalTrack: React.FC<{ scene: Scene; window: (seg: Seg) => Parameters<typeof TerminalWindow>[0]["geometry"] }> = ({
  scene,
  window,
}) => (
  <>
    {scene.segments.map((seg, k) => (
      <Sequence key={seg.id} from={seg.from - scene.from} durationInFrames={seg.frames + tail(scene, k, transitions.footage)} layout="none">
        <FootageFade first={k === 0}>
          <TerminalWindow geometry={window(seg)} clip={seg.terminal} />
        </FootageFade>
      </Sequence>
    ))}
  </>
);

const FootageFade: React.FC<{ first: boolean; children: React.ReactNode }> = ({ first, children }) => {
  const frame = useCurrentFrame();
  return <Opacity value={first ? 1 : crossfadeIn(frame, transitions.footage)}>{children}</Opacity>;
};

/** "sped up Nx" of every segment: it fades in when its segment starts (with the
 * scene for the first one), changes label at the segment's speed marks and leaves
 * with its segment. The last segment's badge leaves on the scene's last frame, so it
 * never rides the crossfade into the next scene. */
const SpeedTrack: React.FC<{ scene: Scene; geometry: SpeedBadgeGeometry; right: number }> = ({ scene, geometry, right }) => (
  <>
    {scene.segments.map((seg, k) => (
      <Sequence
        key={seg.id}
        from={seg.from - scene.from}
        durationInFrames={seg.frames - (k === scene.segments.length - 1 ? 1 : 0)}
        layout="none"
      >
        <SegmentSpeed seg={seg} first={k === 0} geometry={geometry} right={right} />
      </Sequence>
    ))}
  </>
);

const SegmentSpeed: React.FC<{ seg: Seg; first: boolean; geometry: SpeedBadgeGeometry; right: number }> = ({
  seg,
  first,
  geometry,
  right,
}) => {
  const frame = useCurrentFrame();
  const current = [...seg.speeds].reverse().find((s) => Math.round(s.at * FPS) <= frame);
  if (!current?.label) {
    return null;
  }
  return (
    <SpeedBadge
      geometry={geometry}
      right={right}
      label={current.label}
      opacity={first ? 1 : crossfadeIn(frame, transitions.speedBadge)}
    />
  );
};

const SingleScene: React.FC<{ scene: Scene }> = ({ scene }) => (
  <AbsoluteFill style={{ background: colors.bone }}>
    <Clip rect={single.stage}>
      <TerminalTrack scene={scene} window={(seg) => single.windows[seg.window ?? "standard"]} />
    </Clip>
    <SpeedTrack scene={scene} geometry={single.speedBadge} right={1920 - single.speedBadge.right} />
  </AbsoluteFill>
);

const panels = (g: SplitGeometry) => {
  const left: Rect = { x: 0, y: 0, w: g.divider, h: g.panelBottom };
  const right: Rect = { x: g.divider + 2, y: 0, w: 1920 - g.divider - 2, h: g.panelBottom };
  return {
    left,
    right,
    terminal: g.terminal.side === "left" ? left : right,
    session: g.session.side === "left" ? left : right,
  };
};

const SplitScene: React.FC<{ scene: Scene; geometry: SplitGeometry }> = ({ scene, geometry: g }) => {
  const p = panels(g);
  const center = (r: Rect) => r.x + r.w / 2;
  return (
    <AbsoluteFill style={{ background: colors.bone }}>
      <Fill rect={p.left} color={colors.panel} />
      <Clip rect={g.terminal.clip}>
        <TerminalTrack scene={scene} window={() => g.terminal.window} />
      </Clip>
      {scene.segments.map((seg, k) => {
        const next = scene.segments[k + 1]?.enter;
        return (
          <React.Fragment key={seg.id}>
            <SegmentLayer scene={scene} seg={seg} k={k} enter={seg.enter?.session ?? noFade} outgoing={next?.session?.outgoing ?? 0}>
              <Clip rect={p.session}>
                {seg.session ? <BrowserWindow rect={g.session.browser} clip={seg.session} note={seg.sessionNote} /> : null}
              </Clip>
              <PanelLabel text={panelLabels.session} cx={center(p.session)} cy={g.labelY} active={g.active === "session"} opacity={1} />
            </SegmentLayer>
            <SegmentLayer
              scene={scene}
              seg={seg}
              k={k}
              enter={seg.enter?.terminalLabel ?? noFade}
              outgoing={next?.terminalLabel?.outgoing ?? 0}
            >
              <PanelLabel text={panelLabels.terminal} cx={center(p.terminal)} cy={g.labelY} active={g.active === "terminal"} opacity={1} />
            </SegmentLayer>
          </React.Fragment>
        );
      })}
      <SpeedTrack scene={scene} geometry={g.speedBadge} right={p.terminal.x + p.terminal.w - g.speedBadge.right} />
      <Fill rect={{ x: g.divider, y: 0, w: 2, h: g.panelBottom }} color={colors.rule} />
      <Fill rect={{ x: 0, y: g.panelBottom, w: 1920, h: 2 }} color={colors.rule} />
    </AbsoluteFill>
  );
};

const SceneView: React.FC<{ scene: Scene }> = ({ scene }) =>
  scene.layout === "single" ? <SingleScene scene={scene} /> : <SplitScene scene={scene} geometry={splits[scene.layout]} />;

const SceneFade: React.FC<{ first: boolean; children: React.ReactNode }> = ({ first, children }) => {
  const frame = useCurrentFrame();
  return <Opacity value={first ? 1 : crossfadeIn(frame, transitions.scene, true)}>{children}</Opacity>;
};

const captionY = (layout: Layout) => (layout === "single" ? single.captionY : splits[layout].captionY);

/** The caption under the stage: at each segment start the old one fades out, then the
 * new one fades in and rises into place. */
const CaptionTrack: React.FC = () => {
  const all = demoScenes.flatMap((scene) => scene.segments.map((seg) => ({ seg, layout: scene.layout })));
  return (
    <>
      {all.map(({ seg, layout }, i) => {
        const last = i === all.length - 1;
        return (
          <Sequence
            key={seg.id}
            from={local(seg.from)}
            durationInFrames={seg.frames + (last ? transitions.scene : transitions.captionOut)}
            layout="none"
          >
            <CaptionItem text={seg.caption} cy={captionY(layout)} first={i === 0} last={last} frames={seg.frames} />
          </Sequence>
        );
      })}
    </>
  );
};

const CaptionItem: React.FC<{ text: string; cy: number; first: boolean; last: boolean; frames: number }> = ({
  text,
  cy,
  first,
  last,
  frames,
}) => {
  const frame = useCurrentFrame();
  const shown = fadeIn(frame, first ? transitions.firstCaption : transitions.captionIn);
  const out = last ? 1 : fadeOut(frame, frames - 1, transitions.captionOut);
  return (
    <Line
      cx={captionStyle.centerX}
      cy={cy}
      face="serif"
      size={captionStyle.fontSize}
      opacity={shown * out}
      rise={(1 - shown) * transitions.captionRise}
    >
      {text}
    </Line>
  );
};

/** WITHOUT/WITH KHAROS: one badge per run of scenes with the same mode, crossfading
 * when the mode changes. */
const ModeTrack: React.FC = () => {
  const runs: { mode: Scene["mode"]; from: number; frames: number }[] = [];
  for (const scene of demoScenes) {
    const prev = runs[runs.length - 1];
    if (prev && prev.mode === scene.mode) {
      prev.frames += scene.frames;
    } else {
      runs.push({ mode: scene.mode, from: scene.from, frames: scene.frames });
    }
  }
  return (
    <>
      {runs.map((run, i) => (
        <Sequence key={run.mode} from={local(run.from)} durationInFrames={run.frames + transitions.modeOut} layout="none">
          <ModeItem mode={run.mode} last={i === runs.length - 1} frames={run.frames} />
        </Sequence>
      ))}
    </>
  );
};

const ModeItem: React.FC<{ mode: Scene["mode"]; last: boolean; frames: number }> = ({ mode, last, frames }) => {
  const frame = useCurrentFrame();
  const shown = fadeIn(frame, transitions.modeIn);
  const out = last ? 1 : fadeOut(frame, frames - 1, transitions.modeOut);
  return <ModeBadge mode={mode} top={976} opacity={shown * out} />;
};

export const Demo: React.FC = () => (
  <AbsoluteFill style={{ background: colors.bone }}>
    {demoScenes.map((scene, i) => (
      <Sequence key={scene.id} from={local(scene.from)} durationInFrames={scene.frames + transitions.scene}>
        <SceneFade first={i === 0}>
          <SceneView scene={scene} />
        </SceneFade>
      </Sequence>
    ))}
    <ModeTrack />
    <CaptionTrack />
  </AbsoluteFill>
);
