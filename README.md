# StepLab

StepLab is a four-panel DDR footwork trainer. Load a song from the library or import a chart image, choose a turn and footwork style, then loop a passage or review it from memory. Your browser calculates footwork on demand for the selected chart, turn and preferences. Image recognition also runs locally. Your edits, saved cards and preferences stay in local storage for the current browser profile and site address. Clearing site data removes those changes.

## R2 media pilot

ENDYMION's cover, background and OGG audio are served from the private Cloudflare R2 bucket through `worker/src/index.js`. The Worker only exposes its pilot allowlist and supports byte ranges for audio. `scripts/guides.ts` omits those three files from the Render release, while the chart catalog stays in the existing guide database.

To move another song, upload its three `pack-<id>-cover.png`, `pack-<id>-background.png` and `pack-<id>-music.ogg` files to the `steplab-media` bucket, add those object names to `PUBLIC_PACK_FILES` in the Worker, and add `pack-<id>` to `R2_MEDIA_PACKS` in `src/mediaUrls.ts`. Deploy the Worker from `worker/` with `npx wrangler@latest deploy`, then deploy StepLab so the build omits that song's media.

## Run locally

Use Node.js 22 and npm. On Windows, double-click **Start StepLab.cmd**. It installs the dependencies on first use. To start from a terminal, run `npm ci` followed by `npm start`. Open the address Vite prints, normally [localhost on port 5173](http://127.0.0.1:5173).

## Practice

- To delete a local chart, open Choose a chart, select Imports or Seeds in the folder filter, then click the trash icon beside the chart. Confirm to remove its local edits, turns, media and review cards. The original files remain on your computer.
- Click the song title to search by song, artist or guide name. The library sorts by level and filters by level, difficulty and folder (source, imports, seeds or community). It contains the supplied songs, not a full DDR catalog.
- **Turn** offers Normal, Mirror (swap Left and Right only), Left (90° counterclockwise) and Right (90° clockwise). Each variation gets its own footwork, edits and review cards. New turns use the normal chart when available. Existing turns keep their own edits. The first visit opens AFRONOVA at measure 19. Use Home to start from the beginning.
- Space starts or pauses. Left and right arrows move one step. Hold Shift with a horizontal arrow to seek five seconds. Select a measure to seek there or **Loop** a range. The hand button toggles the supplied clap, trimmed to 200 ms. Song volume and Song offset are saved across songs in this browser. New listeners start at 50% volume. If music is early, press **+** to delay it. If it’s late, press **−** to hear it sooner. Each press adjusts all songs by 5 ms. The reset button returns to the chart’s original timing.
- **Pad view** shows foot placement. **Bar view** shows the turn from behind. Cyan means left foot and pink means right. Switch between upscroll and downscroll to change the direction of the viewer and overview. **Scroll speed** changes spacing in 0.05× steps through 10×. Playback speed controls the clock independently.
- In **Chart overview**, red arrows land on beats, blue on eighths and yellow on sixteenths. Green covers other subdivisions. Stripes indicate holds. Mint markers show a footswitch freeze. Transfer pressure to the other foot at the marker. Purple ghost steps are optional rhythm cues. A cyan shock marks a point where all four arrow panels should be clear. The demo moves both feet to the center.
- **Chart editor** sits below the Practice player and overview. **Edit steps** jumps there for the current measure. It lets you change notes, hold lengths and shocks, request a footswitch freeze, pin a foot, or override the route preference for a measure. **Auto** removes a foot lock. Open a hold in any measure it crosses. Pick one or more transfer beats, including taps marked with a dot. **Keep hold** clears all transfers and **Auto** restores the planner’s choices. On a repeated side arrow, choose Crossover or Crossunder to force a switch in front or behind. Check warnings for conflicting locks. The planner only suggests letting go up to 60 ms early as a fallback. Timing tolerance varies by game.
- **Save to deck** stores a practice range. **Review deck** also suggests patterns per song. The deck ranks technical passages using peak Technical score and repeated technical moves, combining up to four adjacent measures. Predict the entry foot, reveal the route and loop the passage. Switch cards at any time. The editor and deck follow the scroll direction set in Practice. For Upscroll read top to bottom, for Downscroll read bottom to top.

## Choosing footwork

- **Play as intended** is the default. Follow alternating crossovers, crossunders and scoobies through connected runs.
- **Balanced** uses the double-step threshold to choose shortcuts at lower speeds.
- **Least technical** favors simpler turns and fewer switches while avoiding costly fast double steps. Existing Double step preferences map here.
- **Preserve stamina** favors short travel, fewer jumps and less twisting. With **Allow brackets** enabled, it can press two adjacent panels simultaneously using the heel and toe of one foot. Bracketing can trade accuracy for energy savings.
- **Strat (Beta)** tries more switches on repeated taps. For rapid pairs under a hold, it can hand over the freeze on the open subdivision after each pair, as in び (Bi) Challenge 18.

**Footwork settings → Options** has separate footswitch sliders for Left/Right (340 BPM by default) and Up/Down (350 BPM by default, adjustable from 80 to 600). Both use eighth-note BPM. Raise a limit to repeat with one foot more often or lower it to switch sooner. Least technical and Preserve stamina choose Up/Down switches automatically. Fast runs of eight or more taps on one panel alternate unless blocked by holds or manual locks. Options also includes foot labels, ghost steps and brackets. Brackets are off by default except when three or more panels need pressure at once.

Each technique has a saved **Double step threshold** for eighth-note pairs. Play as intended starts at 100 BPM, Balanced at 180, Least technical at 300 Preserve stamina at 200 and Strat at 180. Adjusting a slider selects that technique. The chart editor uses each technique’s value for its measure overrides. With Balanced at 180 BPM, the pair is 167 ms apart. At that speed, moving doubles and crossovers tie at 5/10. Moving doubles rise to 8.2 at 220 and 9.5 at 240 BPM. A full beat gives the foot twice the time. **Scoobie** is linked to Double step by default. Uncheck the lock for that playstyle to set a higher BPM. Raising Double step also raises the minimum Scoobie value. Below the Scoobie threshold the planner favors a double step through a side, vertical, opposite side and return pattern. Above it, alternating becomes easier. Holds and foot locks can constrain the route. The diagrams follow your scroll direction.

The **Scoring** tab shows the formulas, technique weights and a live breakdown for the selected measure. On desktop, the four ratings sit beside the measure strips. Expand **Double step timing** to see the interval diagram. Practice blends two-thirds of each current peak with one-third of the preceding measure’s raw peak. Empty measures score zero. A two-beat gap resets the blend. Review cards keep their range peaks. Each slider affects routing, scoring and warnings. With brackets enabled, Preserve stamina favors alternating feet when adjacent pairs shift sides.

- **Speed** uses 0.31 × cadence plus 0.37 × the fastest foot’s travel rate and accounts for fast jacks, including taps with no sideways travel.
- **Movement** combines the current stride with 28% of recent travel, decaying over 0.65 seconds. Short forward-facing steps count at 55%. Planted drills score zero movement once the stance settles. Sustained turns still build movement as you shift footing. Jumps and shocks use the longer of the two foot paths. Movement and stamina increase with each sweep between Up and Down while the other foot anchors a side panel.
- **Technical** scales with speed. Crossovers (0.80), crossunders (0.80) and scoobies (1.15) build extra difficulty when chained, especially when changing from one to another. Foot switches start at 0.55 and gain up to 0.6 technical points before the speed multiplier as the gap falls from 250 to 100 ms. Switches on Left and Right add 0.45 before the multiplier and include the turn. Footswitch freezes start at 0.67 with extra demand for a quick follow-up. Shocks have zero technique cost. Straight double steps and ordinary jumps have zero technical cost. Fast repeated jumps and step-jumps add coordination. Their speed and stamina demands still count.
- **Stamina** tracks both short bursts and sustained work. Slow alternating steps add little. Demanding runs can reach 10. It builds across measure boundaries during fast streams, jumps, step-jumps, jacks and moving doubles. Two beats between actions clear fatigue and let the next phrase start fresh. Active holds reduce work by 45%, or 10% for moving doubles on the free foot. Repeated jumps add 0.35 work plus up to 1.2 for fast landings. The burst bonus caps at 25% or 1.5 points. A separate five-second decaying stream score rewards sustained cadence even on planted drills. The stream score also carries recent movement, landings, quick step-jumps and accelerations through short gaps. This extra load decays to 37% in 2.5 seconds and adds at most 2.5 points or half the remaining distance to 10, whichever is smaller. The higher of burst and stream scores wins. Dense drills can add up to 1.05 points based on recent scored rows. This bonus fades out by 5.9/10. Slow streams still plateau.

The planner searches possible stances and works backward from the lowest combined cost. Execution videos informed the rules. The 1–10 ratings and placements are estimates, and players can have different preferences. Brackets and ghost steps are optional. Ghost steps and footswitch freeze cues add no scored notes. Actual freeze timing and pad sensitivity can vary.

### Share and publish guides

Use **Share / load seed** to copy or download an SL1 text seed. It includes chart data, timing, the selected turn, settings, foot assignments, editor locks and measure preferences. Paste it in the same dialog to open a local copy. Send longer seeds as text files in [StepLab Discord](https://discord.gg/saBvb4Dnt). No audio, private account data or review history is included.

Nobore can import a seed for review, give it a short descriptive name, and add an entry to the array in `community.json`. Use a unique lowercase ID beginning with `community-`. Replace the example seed with the complete copied text.

```json
[{ "id": "community-spin-01", "name": "No-bar spins", "seed": "SL1.…" }]
```

Run `npm run build` to validate and package community seeds. Preview the built site with `npx vite preview`, then publish via main. Publication depends on repository write access. Restrict main to Nobore for sole approval. The public site has no guide write endpoint.

### Passages to try

- **Cosy Catastrophe, measures 41–45** transfers the long left freeze to the left foot before the vertical holds.

- **Wadatsumi, measures 75–76** shows the other foot returning to a freeze between pairs of side steps.
- **Healing-D-Vision, measures 77–84** alternates through the 360 BPM ending. A moving double step at that cadence scores 10/10 at the default threshold.
- **Butterfly Twist, measures 43 and 57**, and **Scarlet Police, measure 10** use short freezes as foot switch cues.
- **Horatio** and **smooooch・∀・** include shocks.

## Import and timing

### StepMania

Choose **Import chart**, select a song and **dance-single** difficulty, then check the timing.

1. **ZIP** includes chart timing, music, jacket or banner and background when present. Nested song folders work. Choose up to 256 MB of files, with at most 384 MB of extracted media and charts and 80 MB per entry.
2. **SM or SSC** is recommended for accurate steps. StepLab accepts UTF-8 `.sm`, `.ssc` and SSC content named `.scc`. Select matching audio and artwork alongside the simfile to include them.
3. **Ghoststep images** provide printed BPM changes and approximate holds, without music.
4. **3icecream images** need manual BPM entry and can miss short holds. They have no audio.

Imported media stays in this browser’s IndexedDB. Seeds include the timing offset and omit media. **Song audio** mutes or unmutes the track independently of step sounds. Playback starts at chart beat zero. Following [StepMania timing](https://github.com/stepmania/stepmania/blob/5_1-new/src/TimingData.cpp), the audio position in seconds equals elapsed chart time minus `#OFFSET`. For example, −1.216 starts 1.216 seconds into the track. Positive offsets delay playback. Use **Timing** to adjust it.

SSC can override song BPMs, stops, offset and music by difficulty. The reader uses a four-beat simfile grid even with time signature changes and snaps rows to 48 ticks per beat. Warps, delays and fake timing regions are unsupported. Audio decoding depends on your browser.

A red × means **mine**. Keep both feet off that lane at that instant. Other lanes can still have taps and holds. For a short four-panel mine row between steps, the guide shows a jump directly into the next stance. Landing on the same foot can be easier than crossing over. Longer mine fields use the safe center. Between close gallop pairs, the planner also allows a cheaper foot change when the gap gives enough time to hop. Mines follow turn mods and seeds, and do not count as steps. The guide shows rolls as holds, skips fakes and keysounds, and rejects lifts and unsupported timing. Check flagged three- and four-panel rows. Some still need a manual solution.

Format references include [simfile note data](https://github.com/garcia/simfile/blob/main/simfile/notes/__init__.py), [StepMania’s SM loader](https://github.com/stepmania/stepmania/blob/5_1-new/src/NotesLoaderSM.cpp) and [Project OutFox’s SM notes](https://outfox.wiki/en/dev/mode-support/sm-support).

### Images

1. Choose **Import chart** and drop a single-player PNG. Use an original light or dark Ghoststep export with borders and header, or a native four-panel 3icecream export with beat lines. Resized Ghoststep PNGs are normalized to the column grid. Confirm the BPM and first measure manually when the header is small. For dense passages, export with more spacing. Enlarging a blurry screenshot cannot recover overlapping notes.
2. Confirm the first measure, starting BPM, changes and stops. Enter any missing values. The clock uses four beats per measure. Beat 1 is the start of the measure. A stop is measured in seconds after the note at that beat.
3. Check the step count and inspect dense or ambiguous passages in the editor. Simultaneous arrows count as one scored row. A matching row count can still hide timing errors.

The reader locates the grid and splits colored pixel clusters into lanes, arrows and hold tails. It snaps to a 48-tick beat grid. Printed labels and bar numbers vary by format. Filled short freezes are modeled as 1/16 of a beat. Check close subdivisions, partial hold tails and obscured timing markers. Camera photos, doubles charts, nonstandard time signatures, warps and scroll gimmicks are outside the supported formats.

The shared catalog contains Singles charts grouped by song. Sorting by level lists individual charts. The original screenshot samples are regression fixtures only.

## Shared deployment

Pushing StepLab main dispatches the Discrillion shared build with the existing StepLab Actions secret `SHARED_BUILD_DISPATCH_TOKEN`. The token needs Actions write access on Discrillion. The shared build publishes its tested container and requests the Render deployment. Keep the Render deploy hook in the shared repo.

Discrillion supplies STEPLAB_CATALOG at build time. It contains catalog.json and the jacket, background and OGG for each pack. The gateway synchronizes the catalog, community index and media into steplab_guides in the shared SQLite database and removes retired entries in batches. Computed routes stay in browser memory. Check X-StepLab-Storage on /steplab/guides/catalog.json. Without a catalog the standalone app starts with a practice example and supports local imports.

## Build and verify

- `npm run build` creates a static site in `dist/`. Serve those files over HTTP at the root or at a directory such as `/steplab/` with its trailing slash. No backend or API keys are needed.
- `npm test` covers timing, holds, shocks, routes and chart data. The original-image suite looks in the Windows user's Desktop/ddr directory or the folder specified in `CHART_IMAGES`. It skips when the folder is absent.
- `npm run test:browser` builds the site and runs Playwright on port 4173. It uses installed Microsoft Edge by default. Set `BROWSER_CHANNEL` for another installed Chromium channel.
- `npm run samples -- "path/to/images"` regenerates the included chart data from the complete set of original named images. The checked-in data is sufficient to build and run the app.

See [visual credits](ART.md) and the [library and font notices](public/THIRD_PARTY_NOTICES.txt).
