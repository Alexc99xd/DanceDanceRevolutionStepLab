# StepLab

StepLab is a four-panel DDR footwork trainer. Load one of 21 practice charts or import a chart image, compare routes, then loop a passage or review it from memory. Image processing and planning run in your browser. Your edits, review history and preferences stay in local storage for the current browser profile and site address. Clearing site data removes those changes.

## Run locally

Use Node.js 22 and npm. On Windows, double-click **Start StepLab.cmd**. It installs the dependencies on first use. To start from a terminal, run `npm ci` followed by `npm start`. Open the address Vite prints, normally [localhost on port 5173](http://127.0.0.1:5173).

## Practice

- Click the song title to choose a chart. The first visit opens AFRONOVA at measure 19. Use Home to start from the beginning.
- Space starts or pauses. Left and right arrows move one step. Hold Shift with a horizontal arrow to seek five seconds. Select a measure to seek there or **Loop** a range. Sound provides synthesized taps. The app includes no music or videos.
- **Pad view** shows foot placement. **Bar view** shows the turn from behind. Cyan means left foot and pink means right. Switch between upscroll and downscroll to change the direction of the viewer and overview. **Scroll speed** changes spacing in 0.05× steps through 10×. Playback speed controls the clock independently.
- In **Chart overview**, red arrows land on beats, blue on eighths and yellow on sixteenths. Green covers other subdivisions. Stripes indicate holds. Mint markers show a freeze-switch. Release the hold and press it with the other foot. Purple ghost steps are optional rhythm cues. A cyan shock marks a point where all four arrow panels should be clear. The demo moves both feet to the center.
- **Chart editor** lets you change notes, hold lengths and shocks, request a freeze-switch, pin a foot, or override the route preference for a measure. **Auto** removes a foot lock. Review an issue if a manual lock conflicts with a hold.
- **Save to deck** stores a practice range. **Review deck** also suggests patterns per song. Use the timed chart to predict the entry foot, reveal the route, practice it and grade recall. Again schedules a retry in one minute.

## Choosing footwork

**Balanced** weighs turns, foot switches, repeated steps and travel. **Double step** favors consecutive steps with one foot when there is time to move. **Least foot strain** favors short travel and alternating through fast runs. A repeated panel can use the same foot again with zero lateral travel. Changing feet on that panel is a foot switch. A crossunder takes the crossing foot behind a foot on Up.

The **Double step threshold** defaults to 200 BPM for a red-to-blue pair. Its 150 ms interval gives equal cadence scores for double stepping and crossing over. A full beat at 200 BPM gives 300 ms, equivalent to eighth notes at 100 BPM. Stops count toward recovery time. The cadence comparison uses the fastest eligible interval in a measure. The three route cards show average modeled effort per action at song tempo and travel per foot in panel widths. The measure label shows peak effort. Counts compare the current measure with the whole chart.

The planner searches possible stances and works backward from the lowest combined cost. Execution videos informed the rules. The 1–10 ratings and placements are estimates, and players can have different preferences. Brackets, ghost steps and no-bar spins are optional. Ghost steps and freeze-switch cues add no scored notes. Actual freeze timing and pad sensitivity can vary.

### Passages to try

- **Wadatsumi, measures 75–76** shows the other foot returning to a freeze between pairs of side steps.
- **Healing-D-Vision, measures 77–84** alternates through the 360 BPM ending. A moving double step at that cadence scores 10/10 at the default threshold.
- **Butterfly Twist, measures 43 and 57**, and **Scarlet Police, measure 10** use short freezes as foot switch cues.
- **Horatio** and **smooooch・∀・** include shocks. Enable the no-bar option in footwork settings and use Pad view around measure 77 of smooooch・∀・ to try a 360° turn.

## Import and timing

1. Choose **Import chart** and drop a single-player PNG. Use an original light or dark Ghoststep export with borders and header, or a native four-panel 3icecream export with beat lines. For dense passages, export with more spacing. Enlarging a blurry screenshot cannot recover overlapping notes.
2. Confirm the first measure, starting BPM, changes and stops. Enter any missing values. The clock uses four beats per measure. Beat 1 is the start of the measure. A stop is measured in seconds after the note at that beat.
3. Check the step count and inspect dense or ambiguous passages in the editor. Simultaneous arrows count as one scored row. A matching row count can still hide timing errors.

The reader locates the grid and splits colored pixel clusters into lanes, arrows and hold tails. It snaps to a 48-tick beat grid. Printed labels and bar numbers vary by format. Filled short freezes are modeled as 1/16 of a beat. Check close subdivisions, partial hold tails and obscured timing markers. Camera photos, doubles charts, nonstandard time signatures, warps and scroll gimmicks are outside the supported formats.

The bundled charts use the supplied Ghoststep and 3icecream references, including [び (Bi)](https://3icecream.com/ddr/song_details/QD9Ib18D9lIO10O19d16PbPb68q1190d). Some timing values missing from the images are filled from matching 3icecream charts in `scripts/samples.ts`. Wadatsumi uses video estimates of 1.132 s at measure 17 and 0.377 s at measure 79. Use **Timing** to adjust them.

## Build and verify

- `npm run build` creates a static site in `dist/`. Serve those files over HTTP at the root or at a directory such as `/steplab/` with its trailing slash. No backend or API keys are needed.
- `npm test` covers timing, holds, shocks, routes and chart data. The original-image suite looks in the Windows user's Desktop/ddr directory or the folder specified in `CHART_IMAGES`. It skips when the folder is absent.
- `npm run test:browser` builds the site and runs Playwright on port 4173. It uses installed Microsoft Edge by default. Set `BROWSER_CHANNEL` for another installed Chromium channel.
- `npm run samples -- "path/to/images"` regenerates the included chart data from the complete set of original named images. The checked-in data is sufficient to build and run the app.

See [visual credits](ART.md) and the [library and font notices](public/THIRD_PARTY_NOTICES.txt).
