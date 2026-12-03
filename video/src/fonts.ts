import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";
import { fonts } from "./theme";

// The font files live in public/fonts with their licenses, so a render never
// depends on the network or on the fonts installed on the machine. loadFont holds
// the render until every face is ready.
export const fontsReady = Promise.all([
  loadFont({
    family: fonts.serif,
    url: staticFile("fonts/Newsreader-Roman-Variable.woff2"),
    style: "normal",
    weight: "200 800",
  }),
  loadFont({
    family: fonts.serif,
    url: staticFile("fonts/Newsreader-Italic-Variable.woff2"),
    style: "italic",
    weight: "200 800",
  }),
  loadFont({
    family: fonts.sans,
    url: staticFile("fonts/TeXGyreHeros-Regular.otf"),
    weight: "400",
  }),
  loadFont({
    family: fonts.sans,
    url: staticFile("fonts/TeXGyreHeros-Bold.otf"),
    weight: "700",
  }),
  loadFont({
    family: fonts.mono,
    url: staticFile("fonts/DejaVuSansMono.woff2"),
    weight: "400",
  }),
]);
