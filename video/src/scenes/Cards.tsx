import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { fadeIn } from "../anim";
import { Line } from "../components/Text";
import { WaveBorder } from "../components/WaveBorder";
import { Wordmark } from "../components/Wordmark";
import { cards } from "../layout";
import { colors, fonts } from "../theme";
import { closing, end, promise, title } from "../timeline";

const Page: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: colors.bone }}>{children}</AbsoluteFill>
);

/** Opening card: the wordmark, then the tagline with the wave border. */
export const TitleCard: React.FC = () => {
  const frame = useCurrentFrame();
  const g = cards.title;
  const tagline = fadeIn(frame, title.taglineIn);
  return (
    <Page>
      <Wordmark {...g.wordmark} opacity={fadeIn(frame, title.wordmarkIn)} />
      <Line cx={g.tagline.cx} cy={g.tagline.cy} face="italic" size={g.tagline.fontSize} opacity={tagline}>
        {title.tagline}
      </Line>
      <WaveBorder opacity={tagline} />
    </Page>
  );
};

/** The promise, one line after the other. */
export const PromiseCard: React.FC = () => {
  const frame = useCurrentFrame();
  const g = cards.promise;
  return (
    <Page>
      {promise.lines.map((line, i) => {
        const at = g.lines[i];
        if (!at) {
          throw new Error("cards.promise.lines needs a position for every promise line");
        }
        return (
          <Line key={line.text} cx={at.cx} cy={at.cy} face="serif" size={g.fontSize} opacity={fadeIn(frame, line.in)}>
            {line.text}
          </Line>
        );
      })}
    </Page>
  );
};

/** "kharos is not an orchestrator", then the three pills one after the other. */
export const ClosingCard: React.FC = () => {
  const frame = useCurrentFrame();
  const g = cards.closing;
  const pill = g.pills;
  return (
    <Page>
      {closing.text.map((text, i) => {
        const at = g.lines[i];
        if (!at) {
          throw new Error("cards.closing.lines needs a position for every closing line");
        }
        return (
          <Line key={text} cx={at.cx} cy={at.cy} face="serif" size={g.fontSize}>
            {text}
          </Line>
        );
      })}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: pill.top,
          display: "flex",
          justifyContent: "center",
          gap: pill.gap,
        }}
      >
        {closing.pills.map((p) => {
          const shown = fadeIn(frame, p.in);
          return (
            <div
              key={p.text}
              style={{
                height: pill.height,
                boxSizing: "border-box",
                padding: `0 ${pill.padding - pill.border}px`,
                border: `${pill.border}px solid ${colors.wine}`,
                borderRadius: pill.height / 2,
                display: "flex",
                alignItems: "center",
                opacity: shown,
                transform: `translateY(${interpolate(shown, [0, 1], [closing.pillRise, 0])}px)`,
                fontFamily: fonts.sans,
                fontSize: pill.fontSize,
                color: colors.wine,
                whiteSpace: "nowrap",
              }}
            >
              <span style={{ position: "relative", top: pill.textOffset }}>{p.text}</span>
            </div>
          );
        })}
      </div>
    </Page>
  );
};

/** Closing lockup: wordmark, tagline, pitch, repository, subtitle and music credit. */
export const EndCard: React.FC = () => {
  const frame = useCurrentFrame();
  const g = cards.end;
  const rest = fadeIn(frame, end.restIn);
  return (
    <Page>
      <Wordmark {...g.wordmark} opacity={fadeIn(frame, end.wordmarkIn)} />
      <Line cx={g.tagline.cx} cy={g.tagline.cy} face="italic" size={g.tagline.fontSize} opacity={fadeIn(frame, end.taglineIn)}>
        {end.tagline}
      </Line>
      <Line cx={g.pitch.cx} cy={g.pitch.cy} face="sans" size={g.pitch.fontSize} opacity={fadeIn(frame, end.pitchIn)}>
        {end.pitch}
      </Line>
      <div
        style={{
          position: "absolute",
          left: g.url.x,
          top: g.url.y,
          width: g.url.w,
          height: g.url.h,
          borderRadius: g.url.radius,
          background: colors.urlFill,
          opacity: rest,
        }}
      />
      <Line cx={g.url.cx} cy={g.url.cy} face="mono" size={g.url.fontSize} color={colors.wine} opacity={rest}>
        {end.url}
      </Line>
      <Line cx={g.subtitle.cx} cy={g.subtitle.cy} face="sans" size={g.subtitle.fontSize} color={colors.subtitle} opacity={rest}>
        {end.subtitle}
      </Line>
      <Line cx={g.credit.cx} cy={g.credit.cy} face="sans" size={g.credit.fontSize} color={colors.credit} opacity={rest}>
        {end.credit}
      </Line>
    </Page>
  );
};
