# Poster Distorting Map · Bluetooth pressure pads

An installation instrument that separates a poster into color and boundary regions, including its background. Body landmarks or device motion move, bend and repeatedly fracture the pieces. Files and camera frames stay on the viewer’s device.

## Development

Use Node.js 24 and npm. No database, API key or secret is required.

```sh
npm ci --cache /workspace/.cache/npm --no-audit --no-fund
npm run dev -- --port 5173
```

The cache flag is optional outside the cloud workspace. `predev`, `prebuild` and `pretest:browser` copy the pinned official `@mediapipe/holistic` SDK, models and WASM unchanged into ignored `public/tracking/`. Browser inference uses these same-origin files without a runtime CDN or external inference service.

```sh
npm test
npm run build
npm run test:browser
SMOKE_PRODUCTION=1 npm run test:browser
```

Browser tests use `/usr/bin/chromium` or `CHROMIUM_PATH`, run their own server on port 4175, and stop it afterwards. Software WebGL enables real local-model inference in headless Chromium. Screenshots are written to ignored `test-results/`.

## Use

1. Upload a PDF, JPG or PNG, up to 50 MB. PDFs use their first page. Before requesting camera access, a **Crop poster** dialog lets you select any aspect ratio, move the selection, resize its corners, or use arrow keys to move it and Shift+arrow keys to resize it. Only **Cancel** and **Use crop** appear; **Cancel** leaves the previous poster in place.
2. After **Use crop**, desktops start **Body nodes** automatically. Phones and tablets first offer **Body nodes · camera** or **Device motion sensor**. Sensor permission is requested from that button gesture. The panel’s **Motion input** menu can switch between these modes or select Bluetooth Pressure Pads.
3. For body input, allow camera access and keep the camera fixed with the performer’s face, hands and body visible. The local model needs WebAssembly and WebGL. The first detected frames establish a baseline for 800 ms. At least two consecutive measured body samples of 12% or more release the initial poster. Zero input, missing landmarks and sensor noise do not release it.
4. The translucent panel has six controls: **Path**, **Data**, **Download**, Pause/Play, **Setting** (activity icon), and the circular **+** new-poster button. Paths and Data default to OFF. **Path** shows black trajectories. **Data** instead unfolds body-part percentages above the controls, enables the camera’s node overlay, and shows routes colored by the body region that caused movement. Clicking an active Path/Data button turns that mode off. The modes are mutually exclusive.
5. The camera is a fixed **16:9** video-only frame, with no status messages or numbers. Its overlay contains only colored nodes/links when Data is ON. Natural camera proportions are preserved with letterboxing; nodes use the same fit. Sensor mode hides the video frame. Tracking continues with Data OFF.
6. **Setting → Motion detection** offers **Body Nodes**, **Device Motion Sensor** and **Bluetooth Pressure Pads**. Sound ON/OFF is in the parent Setting menu. Pause freezes physics, trails and sound while tracking stays live. **+** opens the file picker to choose a new poster and then the crop dialog. Confirming the crop replaces the poster with Path/Data OFF. The Setting menu does not contain a Change poster item.
7. Drag any non-button panel area with a mouse or touch. Releasing the pointer immediately ends the drag and leaves the panel there; no second click is needed. Arrow keys with the panel focused move it (Shift moves faster). Unplaced controls and all four tapes move/rotate with the performance; a manually placed panel stays where released until a new upload or viewport resize.
8. **Download** offers arena JPG/raster PDF and **Separate PNGs · ZIP**. The ZIP contains one tightly cropped transparent PNG per current visible poster piece, retaining its current bend, compression and rotation. It excludes paths, controls and tapes. A ZIP avoids browser multiple-download blocking. Arena exports use the current black/colored path mode and include pieces outside the original paper. Browser checks validate ZIP compatibility/CRCs with Python 3’s standard `zipfile` module.


The page itself cannot scroll. Crop/About dialogs and the input menu can scroll internally on short screens. Real camera accuracy depends on lighting, distance, occlusion, framing and GPU/browser performance. Tracking is local, handles one performer and does not identify people. The microphone is never requested; video is not recorded or uploaded. Stopping tracking, hiding the page or unmounting releases the camera and inference instance.

## micro:bit Bluetooth pressure pads

Use one micro:bit and four analog force-sensitive resistors (FSRs). For each pad, connect one FSR terminal to **3V** and the other to its analog input. Connect a separate **10 kΩ** resistor from each analog input to **GND**. Use a shared ground and a breakout for P3.

| Pad | Pin | Strongest response |
| --- | --- | --- |
| 1 | P0 | Upper left |
| 2 | P1 | Upper right |
| 3 | P2 | Lower left |
| 4 | P3 | Lower right |

### Connect a micro:bit V2 directly in Chrome

1. Download the [V2 direct-connect firmware ZIP](https://raw.githubusercontent.com/yeonjoo-kim/DistortedPosterMap-Bluetooth/main/firmware/microbit-v2-chrome-p3.zip) and extract it on your computer. Copy `pressure-pads-v2-chrome-p3.hex` to the `MICROBIT` USB drive. Wait until the rear USB activity light stops flashing. Leave the board powered and let it start normally. The front LED matrix stays off to free P3.
2. In Chrome, open the poster site and upload and crop a poster. Select **Setting → Motion detection → Bluetooth Pressure Pads**, choose **BBC micro:bit** in Chrome’s picker, and click **Connect**. On Mac, if Chrome has been denied Bluetooth access, allow it in **Apple menu → System Settings → Privacy & Security → Bluetooth**, restart Chrome, and try again.
3. The site displays **micro:bit connected** once it starts receiving pad readings. Each pad drives the poster while held. Releasing a pad ends its force independently. A lost connection or 750 ms without readings clears all inputs.

This V2 firmware advertises directly in normal operation without an operating-system pairing step. Nearby Bluetooth clients can connect and read the pad states while it is powered. The build disables Bluetooth firmware updates, partial flashing, and the event service. It uses the same pressure-pad program and wiring as the paired firmware.

### Choose sounds for the pressure pads

In Bluetooth Pressure Pads mode, pads 1–4 default to **Techno Kick**, **Dust Shaker**, **Closed Hi-hat** and **Kick Bass**. The kit includes drum-machine percussion, rumble kick, deep kick, low percussion, dub chord, and shadow pad, with hold-repeat timings based on 130 BPM. Open **Pad sounds** in the Bluetooth panel and choose from 21 drum, percussion, and synthesizer sounds for each pad. The choices are saved in the current browser. Saved selections from earlier sets are mapped to the closest sound in the current set when that preset has been replaced. Each press starts a note. Holding a drum or rhythmic synth repeats its hit until release. Dark Pad, Shadow Pad, Sub Bass, and Meadow Flute sustain one note while held and fade on release. The existing **Sound** and **Pause** controls also apply to the pad sounds. The browser synthesizes the sounds locally.

### Connect with the paired firmware on V1 or V2

1. Copy the [compiled firmware](firmware/pressure-pads.hex) to the micro:bit over USB. It disables the LED matrix to free P3. To calibrate the pads, add the **Bluetooth** extension to a project in [MakeCode for micro:bit](https://makecode.microbit.org/), paste the [firmware source](firmware/pressure-pads.makecode.ts) into the JavaScript editor, and adjust the four `pressAt` and `releaseAt` thresholds. Each release threshold must be lower than the corresponding press threshold. Download the updated HEX and copy it to the board.
2. Pair the micro:bit with your computer. Hold **A + B**, press and release the rear **RESET** button, and release **A + B** when the Bluetooth pairing pattern appears. In your computer’s Bluetooth settings, add the device named **BBC micro:bit**. Pairing takes place in the operating system before you choose it on the site.
3. Open the deployed HTTPS site in a browser with Web Bluetooth, such as desktop Chrome or Edge. Upload and crop a poster, then choose **Setting → Motion detection → Bluetooth Pressure Pads**. On mobile the same choice also appears after cropping. Select the micro:bit in the browser’s Bluetooth chooser.
4. The four indicators show the independent pressed states. Each pressed pad keeps adding motion and deformation. Releasing one stops that pad's force while other held pads keep driving the poster. Previously imparted movement can coast with the existing physics. **Disconnect** releases all inputs, as do a lost connection or more than 750 ms without a valid frame.

If the browser opens the HEX as text, download and extract the [firmware ZIP](firmware/microbit-pressure-pads.zip) on your computer. Copy one HEX from the extracted folder to the `MICROBIT` drive. The ZIP includes the universal file and board-specific alternatives. For error 504, reconnect the board directly with a data USB cable and try the HEX that matches the version marked on the board. Wait for the USB activity light to stop flashing before unplugging it.

### Check independent sensor wiring

Use the expansion board’s pin labels or pinout chart. The firmware reads micro:bit **P2** for Pad 3 and **P3** for Pad 4 in the current firmware. An expansion board’s port number may differ from the micro:bit pin it exposes. The **Sensor readings** section in the Bluetooth panel shows a separate live graph for each pad over the last five seconds. The V2 diagnostic firmware shows raw ADC values from 0 to 1023. Firmware that sends only pad states shows 0 for released and 1 for pressed. Record the four readings at rest, while holding Pad 3 alone, and while holding Pad 4 alone. The current firmware presses a channel at 200 and releases it at 150.

The Bluetooth UART sends a complete four-bit state as four ASCII digits in pad order followed by LF, for example `1010\n` for pads 1 and 3. It sends immediately on a change and repeats the current state about every 100 ms. Custom firmware can use the same format. V2 direct-connect firmware sends a separate diagnostic line starting with `R3:` followed by four comma-separated ADC values. This identifies P3 as Pad 4. The site also accepts the earlier `R:` and combined status and ADC formats, which used P4.

## Extraction and motion

The long image edge is rendered at up to 1,200 pixels. Color/edge analysis runs at up to 640 pixels: a small weighted color palette simplifies texture, then connected regions follow the visible color boundaries and cutouts. Only neighboring regions merge when simplifying noise or very complex images. A large continuous background remains one shape, with holes for its foreground elements; no regular grid or equal-area tiles are added. All sprites, including backgrounds, can later break and retain source-resolution colors and alpha. There is no stationary colored paper underneath. This approximates Pathfinder’s Divide appearance using raster color masks; it does not reconstruct hidden SVG paths, recognize objects semantically or perform OCR. Same-color touching elements and very fine details may merge.

All pieces remain fixed until the first measured gesture passes the startup gate. Once released, they move across the viewport with **zero gravity**, low air resistance, elastic boundary collisions and a weak circulating current. Small movements do not cause new fracture. Broad measured input above 80% must coincide with vigorous **actual piece translation or rotation** to accumulate edge fatigue. Local facial expressions and fingertip articulation can move/bend pieces without enabling chipping. Fatigue decays at rest and during slower input.

Once fatigue builds, a small occupied edge/corner chips off (about 1.5–18% of visible pixels, preferring 6%), leaving the main shape intact. Sampling the alpha mask finds real occupied edges on irregular/previously broken pieces. Both the remaining core and its chips can keep shedding smaller pieces during vigorous movement; ancestry depth no longer stops a large core from chipping. At most one chip event occurs per 1.25 seconds. Minimum visible area/dimensions and a 650-piece budget limit tiny debris. Tapes are separate unbreakable physical interface bodies and roll with the same input.

Paths, displacement guides and coordinate annotations are drawn **before** all poster pieces. DOM interface controls sit above the arena. Data-mode route segments retain the color of the body region that drove them; sensor input falls back to stable per-piece saturated RGB colors. Path mode overrides all routes/guides to black. Parent trails remain with a cross at the split, and children inherit cumulative travel. Old samples are thinned during long performances, retaining the start and recent route.

The panel omits coordinate readouts and generic input/status messages. In path annotations, X/Y is the current center, dX/dY the displacement from the original center, L accumulated center travel, R rotation in degrees and W bend amplitude. Units are analyzed poster pixels with the original poster’s top-left as (0,0); negative coordinates are valid. Numeric annotations prioritize widely traveled pieces and avoid interface bodies/other cards.

The supplied `MetaAccanthis.ttf` is used before movement and `MetaAccanthisAlternate.ttf` afterwards. Embedded poster text remains part of its image. About contains the artist’s translated statement.

## Validation and deployment

Unit tests cover color separation and pixel ownership, input/noise thresholds, body-region measurements, rest gating, finite physics, suspension, collision recovery, dragging, path history and cumulative travel. Browser tests cover crop geometry and mobile pointer selection, automatic desktop body tracking, no-motion stability, Path/Data modes, video-only 16:9 preview with aligned nodes, six translucent-panel controls, motion menu, black/body-colored path switching, rolling tapes, pause, JPG/PDF export, PDF import and mobile sensor selection/input. Development-browser checks also verify exact sprite reconstruction, transparent residual background, progressive edge chipping with a large remaining core and conserved area/source coordinates, transparent per-piece snapshots, and paths below pieces.

Deterministic gesture cases replace the tracker’s SDK response in the test browser. A separate case runs the **real self-hosted Holistic model** on the public person-image fixture in `test-fixtures/`. These checks do not replace a test with the exhibition camera, mobile sensors and lighting on site.

Import the Bluetooth repository as a separate Vercel project with `main` as its production branch. The existing `vercel.json` runs `npm run build` and serves `dist`. No environment variables are required.
