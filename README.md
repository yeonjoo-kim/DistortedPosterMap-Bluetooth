# Poster Distorting Map · Bluetooth pressure pads

An installation instrument that uses four micro:bit Bluetooth pressure pads to move, bend, and gradually fracture a poster. Uploaded files and synthesized audio stay on the viewer’s device.

## Development

Use Node.js 24 and npm. No database, API key, or secret is required.

```sh
npm ci
npm run dev -- --port 5173
npm test
npm run build
npm run test:browser
SMOKE_PRODUCTION=1 npm run test:browser
```

Browser tests use Chromium. Set `CHROMIUM_PATH` if it is installed somewhere other than `/usr/bin/chromium`.

## Use

1. Upload a PDF, JPG, or PNG up to 50 MB. PDFs use their first page. Confirm the desired crop with **Use crop**. Chrome opens its Bluetooth device picker from that same click when a board is needed. Choose **BBC micro:bit**. If you close the picker, **Reconnect** is available in the **Pressure Pads** panel.
2. Play any combination of the four pads. Repeated or sustained playing progressively releases the color regions and chips away at the larger pieces and the background. Firmer pressure increases motion when the board sends analog pressure readings. If a board sends press/release states only, it uses a fixed force.
3. Use the poster panel to pause, mute, or choose a new poster. The title, information button, panels and tapes respond to the pads. The poster panel can still be dragged temporarily. Use **Pad sounds** to choose a sound for each pad.

## micro:bit Bluetooth pressure pads

Use one micro:bit and four analog force-sensitive resistors (FSRs). For each pad, connect one FSR terminal to **3V** and the other to its analog input. Connect a separate **10 kΩ** resistor from each analog input to **GND**. Use a shared ground and a breakout for P3.

| Pad | Pin | Strongest response |
| --- | --- | --- |
| 1 | P0 | Upper left |
| 2 | P1 | Upper right |
| 3 | P2 | Lower left |
| 4 | P3 | Lower right |

### Connect a micro:bit V2 directly in Chrome

1. Download the [V2 direct-connect firmware ZIP](https://raw.githubusercontent.com/yeonjoo-kim/DistortedPosterMap-Bluetooth/main/firmware/microbit-v2-pressure-levels.zip) and extract it on your computer. Copy `pressure-pads-v2-pressure-levels.hex` to the `MICROBIT` USB drive. Wait until the rear USB activity light stops flashing. Leave the board powered and let it start normally. The front LED matrix stays off to free P3.
2. In Chrome, open the poster site and upload and crop a poster. Confirm **Use crop**, choose **BBC micro:bit** in Chrome’s picker, and click **Connect**. On Mac, if Chrome has been denied Bluetooth access, allow it in **Apple menu → System Settings → Privacy & Security → Bluetooth**, restart Chrome, and try again.
3. The site displays **micro:bit connected** once it starts receiving pad readings. Each pad drives the poster while held. Releasing a pad ends its force independently. A lost connection or 750 ms without readings clears all inputs.

This V2 firmware advertises directly in normal operation without an operating-system pairing step. Nearby Bluetooth clients can connect and read the pad states while it is powered. The build disables Bluetooth firmware updates, partial flashing, and the event service. It uses the same pressure-pad program and wiring as the paired firmware.

### Choose sounds for the pressure pads

In Bluetooth Pressure Pads mode, pads 1–4 default to **Techno Kick**, **Dust Shaker**, **Closed Hi-hat** and **Kick Bass**. The kit includes drum-machine percussion, rumble kick, deep kick, low percussion, dub chord, and shadow pad, with hold-repeat timings based on 130 BPM. Open **Pad sounds** in the Bluetooth panel and choose from 21 drum, percussion, and synthesizer sounds for each pad. The choices are saved in the current browser. Saved selections from earlier sets are mapped to the closest sound in the current set when that preset has been replaced. Each press starts a note. Holding a drum or rhythmic synth repeats its hit until release. Dark Pad, Shadow Pad, Sub Bass, and Meadow Flute sustain one note while held and fade on release. The existing **Sound** and **Pause** controls also apply to the pad sounds. The browser synthesizes the sounds locally.

### Connect with the paired firmware on V1 or V2

1. Copy the [compiled firmware](firmware/pressure-pads.hex) to the micro:bit over USB. It disables the LED matrix to free P3. To calibrate the pads, add the **Bluetooth** extension to a project in [MakeCode for micro:bit](https://makecode.microbit.org/), paste the [firmware source](firmware/pressure-pads.makecode.ts) into the JavaScript editor, and adjust the four `pressAt` and `releaseAt` thresholds. Each release threshold must be lower than the corresponding press threshold. Download the updated HEX and copy it to the board.
2. Pair the micro:bit with your computer. Hold **A + B**, press and release the rear **RESET** button, and release **A + B** when the Bluetooth pairing pattern appears. In your computer’s Bluetooth settings, add the device named **BBC micro:bit**. Pairing takes place in the operating system before you choose it on the site.
3. Open the deployed HTTPS site in a browser with Web Bluetooth, such as desktop Chrome or Edge. Upload and confirm the crop, then select the micro:bit in the Bluetooth chooser.
4. The four indicators show the independent pressed states. Each pressed pad keeps adding motion and deformation. Releasing one stops that pad's force while other held pads keep driving the poster. Previously imparted movement can coast with the existing physics. **Disconnect** releases all inputs, as do a lost connection or more than 750 ms without a valid frame.

If the browser opens the HEX as text, download and extract the [firmware ZIP](firmware/microbit-pressure-pads.zip) on your computer. Copy one HEX from the extracted folder to the `MICROBIT` drive. The ZIP includes the universal file and board-specific alternatives. For error 504, reconnect the board directly with a data USB cable and try the HEX that matches the version marked on the board. Wait for the USB activity light to stop flashing before unplugging it.

### Check independent sensor wiring

Use the expansion board’s pin labels or pinout chart. The current firmware reads micro:bit **P2** for Pad 3 and **P3** for Pad 4. An expansion board’s port number may differ from the micro:bit pin it exposes. The firmware presses a channel at 200 and releases it at 150.

Chrome’s device chooser displays the name advertised by the board. The website labels the connected controls **Pressure Pads**. Changing the native **BBC micro:bit** label requires firmware that advertises a different Bluetooth device name.

The Bluetooth UART sends a complete four-bit state as four ASCII digits in pad order followed by LF, for example `1010\n` for pads 1 and 3. It sends immediately on a change and repeats the current state about every 100 ms. Custom firmware can use the same format. V2 direct-connect firmware sends a separate analog-pressure line starting with `R3:` followed by four comma-separated ADC values. This identifies P3 as Pad 4. The latest firmware reports analog levels more frequently during a hold. The site also accepts the earlier `R:` and combined status and ADC formats, which used P4.

## Poster physics

The image is segmented into connected color regions, including the largest region. A light first press releases a small portion. Accumulated playing releases more regions and splits one piece at a time. The background stays anchored during its first few chips and gradually separates as play continues. Pad readings modulate movement, rotation, and how quickly the performance progresses.

## Validation and deployment

Unit tests cover segmentation, pressure strengths, staged release, audio, and Bluetooth decoding. Browser tests cover automatic pairing from the crop confirmation, the pressure-only interface, independent pads, muting, instrument selection, and staged foreground and background breakage with simulated input. Real hardware and speaker response can vary.

The Bluetooth branch deploys automatically to Vercel when `main` is updated.
