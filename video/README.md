# kharos launch video

The editable source of the kharos launch video, as a [Remotion](https://www.remotion.dev) project.
The cards, captions, badges, window frames and transitions are drawn here; the screen recordings are clips in `public/footage`.
This folder has its own `package.json` and lockfile, and nothing in the plugin depends on it.

## Preview and render

```sh
npm ci
npm run studio    # preview in the browser, scrub the timeline, edit and see it live
npm run render    # writes out/kharos-launch.mp4
```

`npm run render` makes the full video: 1920x1080, 30 fps, 2997 frames (1 min 39.9 s), H.264 with the music in AAC.
The first run downloads Chrome Headless Shell into `node_modules`.
On Linux it needs the usual Chrome libraries (`libnss3` among them); see Remotion's [Linux dependencies](https://www.remotion.dev/docs/miscellaneous/linux-dependencies).
`npm run still -- --frame=300 out/frame.png` renders a single frame, and `npm run typecheck` checks the code.

## Where things are

| Path | What it holds |
|---|---|
| `src/timeline.ts` | The script: every text, every duration, the speed markers, which clip plays where, and the transition lengths |
| `src/layout.ts` | Geometry, in pixels of the 1920x1080 frame: window rects, panels, badges, caption positions |
| `src/theme.ts` | Colors and fonts |
| `src/scenes/Cards.tsx` | The title, promise, closing and end cards |
| `src/scenes/Demo.tsx` | The demo between them: the split and single-terminal scenes, the caption and the WITHOUT/WITH KHAROS badge |
| `src/components/` | Wordmark, wave border, terminal and browser frames, badges, labels, footage player |
| `public/footage/` | The recorded clips, one file per role |
| `public/audio/` | The music bed |
| `public/fonts/` | The fonts, with their licenses |
| `scripts/extract-footage.sh` | How the clips and the music were cut out of the reference render |

The wordmark is `assets/brand/wordmark.svg` from the repository root, imported directly, so the video follows the brand kit.

## Change a text

Every visible sentence is in `src/timeline.ts`: the title and promise cards, each segment's `caption`, the panel labels, the closing card and its pills, and the end card.
Edit the string and the studio updates.
A much longer caption may need a smaller `caption.fontSize` in `src/layout.ts` to stay on one line.

## Change a timing

The video is a chain of parts, each with a `duration` in seconds: the title card, the promise card, the demo scenes and their segments, the closing card and the end card.
Each part starts where the previous one ends, so lengthening a segment pushes everything after it, and the total length follows.
A segment that outlasts its clip holds the clip's last frame.

Inside a part, times count from the part's start:

- `speeds` lists when the "sped up" badge changes: `{ at: 2.767, label: "6x" }` shows "sped up 6x" from 2.767 s into the segment, and `label: null` hides it while the footage plays in real time.
- Fades such as `wordmarkIn` or `pills[].in` are `{ delay, duration }` in frames, measured from the start of their card.
- `transitions` holds the lengths shared by the whole video: the crossfade between scenes, the caption change, the badge fades.

## Swap a recorded clip

Each clip has a role, and the file name says which one.
To replace a recording, put the new file in `public/footage` under the same name.

| File | Shows | Size on screen |
|---|---|---|
| `without-terminal.mp4` | Without kharos: the terminal launching a cloud session that it then loses sight of | 858x648 |
| `without-session-page.png` | Without kharos: the claude.ai/code page of that session (a still) | 733x730 |
| `install-terminal.mp4` | Claude installing kharos from the repository link | 1246x854 |
| `setup-terminal.mp4` | Claude running the setup and asking only what it cannot settle | 1246x854 |
| `once-terminal.mp4` | The end of the setup | 1246x854 |
| `ask-terminal.mp4` | Typing the request in plain words (shown larger, its top cut by the stage) | 1618x882 |
| `launch-terminal.mp4` | The terminal while Claude launches the session and kharos follows it | 1090x794 |
| `launch-session-page.mp4` | The same moment on claude.ai/code | 734x730 |
| `notify-terminal.mp4` | The terminal when kharos reports the session finished | 1090x794 |
| `notify-session-page.mp4` | The same moment on claude.ai/code | 734x730 |

A terminal clip is the whole window as recorded, title bar included; the composition adds the rounded corners and the shadow.
A session page clip is only the page, below the address bar: the browser frame around it, with the `claude.ai/code` address, is drawn by the composition.
A clip of another size is scaled to cover the rect in `src/layout.ts`, cropped if its proportions differ; change that rect to give it its own.
A clip of another length is fine: the composition reads every clip's length when the render starts.
Then adjust the segment's `duration` and `speeds` in `src/timeline.ts`, and set its `lead` to 0 (`lead` holds the first frame for a few frames, because the original clips start right after a crossfade).

## The original render

The edit was recreated from the only surviving copy of the video, a re-compressed 1080p, 30 fps render, so the clips carry its compression.
`scripts/extract-footage.sh path/to/reference.mp4` cuts the clips and the music out of it again; it documents the exact frames and crops.
Where the original drew a badge or a pill over a recording, the script paints that small area with the flat background around it:

- `without-session-page.png` had the "page recorded after the session ended" pill over the page header.
- `ask-terminal.mp4` had the "sped up 1.5x" badge over the top right corner of the terminal; in its last third of a second that corner holds the end of the highlighted prompt row, rebuilt the same way.

The composition draws both elements again on top.

## Fonts and music

The original was set in Iowan Old Style, Helvetica Neue and Menlo, which cannot be shipped.
The project uses the closest open fonts, chosen by matching them against frames of the original:

- [Newsreader](https://github.com/productiontype/Newsreader) for the serif text (SIL Open Font License, `public/fonts/Newsreader-OFL.txt`);
- [TeX Gyre Heros](https://www.gust.org.pl/projects/e-foundry/tex-gyre/heros) for the sans-serif labels (GUST Font License, `public/fonts/TeXGyreHeros-GUST-FONT-LICENSE.txt`);
- [DejaVu Sans Mono](https://dejavu-fonts.github.io) for the repository address (`public/fonts/DejaVuSansMono-LICENSE.txt`).

They load from `public/fonts`, so a render does not depend on the fonts of the machine or on the network.
The wordmark keeps the original letterforms, since `wordmark.svg` has them as outlines.

The music is "Jellyfish in Space" by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); the end card credits it.
`public/audio/jellyfish-in-space.m4a` is the bed of the original edit, with its fade-in and fade-out, so it lasts exactly as long as the video.

Remotion is free for individuals and small teams; larger companies need a [company license](https://www.remotion.dev/license).
