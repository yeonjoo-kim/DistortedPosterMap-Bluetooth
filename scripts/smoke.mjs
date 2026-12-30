import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const production = process.env.SMOKE_PRODUCTION === '1';
const local = 'http://127.0.0.1:4175';
const base = process.env.PRESSURE_SMOKE_URL || local;
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', ...(production ? ['preview'] : []),
  '--host', '127.0.0.1', '--port', '4175', '--strictPort'], { stdio: ['ignore', 'pipe', 'pipe'] });
let output = '', browser;
server.stdout.on('data', (chunk) => { output += chunk; });
server.stderr.on('data', (chunk) => { output += chunk; });
const errors = [];
const record = (text) => console.log(`PASS ${text}`);
async function fakePressurePads(page) {
  await page.addInitScript(() => {
    // Count the real Web Audio voices as they are configured by each hit.
    const hits = window.drumHits = { Kick: 0, Shaker: 0, 'Hi-hat': 0, 'Kick Bass': 0, 'Low Drum': 0, 'Dark Pad': 0, Flute: 0, Vibrato: 0 };
    const toneNames = { 166: 'Kick', 112: 'Kick Bass', 126: 'Low Drum', 174.61: 'Dark Pad', 392: 'Flute', 4.8: 'Vibrato' };
    window.darkPadStops = 0;
    const createOscillator = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const oscillator = createOscillator.call(this);
      const frequency = oscillator.frequency;
      const set = frequency.setValueAtTime.bind(frequency);
      const stop = oscillator.stop.bind(oscillator);
      let name;
      oscillator.stop = (...args) => {
        if (name === 'Dark Pad') window.darkPadStops++;
        return stop(...args);
      };
      frequency.setValueAtTime = (value, time) => {
        name = toneNames[value];
        if (name) hits[name]++;
        return set(value, time);
      };
      return oscillator;
    };
    const filterStarts = new WeakMap();
    const createBiquadFilter = AudioContext.prototype.createBiquadFilter;
    AudioContext.prototype.createBiquadFilter = function () {
      const filter = createBiquadFilter.call(this);
      const set = filter.frequency.setValueAtTime.bind(filter.frequency);
      filter.frequency.setValueAtTime = (value, time) => {
        filterStarts.set(filter, value);
        return set(value, time);
      };
      return filter;
    };
    const createBufferSource = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function () {
      const source = createBufferSource.call(this);
      const connect = source.connect.bind(source);
      source.connect = (target, ...args) => {
        const start = filterStarts.get(target);
        if (start === 7200) hits['Hi-hat']++;
        if (start === 4600) hits.Shaker++;
        return connect(target, ...args);
      };
      return source;
    };
    window.chooserCount = 0;
    window.cameraRequests = 0;
    if (navigator.mediaDevices) {
      navigator.mediaDevices.getUserMedia = async () => {
        window.cameraRequests++;
        throw new Error('Camera must not be requested');
      };
    }
    const device = new EventTarget();
    const uart = Object.assign(new EventTarget(), {
      properties: { indicate: true, notify: false },
      async startNotifications() { return this; },
    });
    device.gatt = {
      connected: false,
      async connect() { this.connected = true; return this; },
      disconnect() {
        this.connected = false;
        device.dispatchEvent(new Event('gattserverdisconnected'));
      },
      async getPrimaryService() { return { async getCharacteristics() { return [uart]; } }; },
    };
    Object.defineProperty(navigator, 'bluetooth', {
      value: { async requestDevice() { window.chooserCount++; return device; } },
    });
    window.sendPadFrame = (text) => {
      uart.value = new DataView(new TextEncoder().encode(text).buffer);
      uart.dispatchEvent(new Event('characteristicvaluechanged'));
    };
    window.disconnectPads = () => device.gatt.disconnect();
    window.padsAreConnected = () => device.gatt.connected;
  });
}

const click = (page, name) => page.getByRole('button', { name, exact: true }).click({ force: true });
const measureOpening = (page) => page.evaluate(async () => {
  const { PosterPhysics } = await import('/src/lib/physics.ts');
  const update = PosterPhysics.prototype.update;
  const trace = window.openingTrace = [];
  PosterPhysics.prototype.update = function (delta, mask, levels) {
    if (mask !== 1 || trace.length >= 32) return update.call(this, delta, mask, levels);
    update.call(this, 1000 / 60, mask, levels);
    trace.push({ level: levels?.[0], cuts: this.completedTrails.length });
  };
});

async function upload(page, buffer) {
  await page.getByLabel('Poster file', { exact: true }).setInputFiles({
    name: 'poster.png', mimeType: 'image/png', buffer,
  });
  await page.getByRole('dialog', { name: 'Crop poster' }).waitFor();
}
try {
  for (let attempt = 0; ; attempt++) {
    try { if ((await fetch(local)).ok) break; } catch { /* wait for Vite */ }
    if (server.exitCode != null || attempt === 59) throw new Error(output);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    headless: true,
    args: ['--no-sandbox'],
  });
  const pressure = await browser.newPage({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: base !== local });
  pressure.on('pageerror', (error) => errors.push(error.message));
  await fakePressurePads(pressure);
  await pressure.goto(base);
  const png = Buffer.from(await pressure.evaluate(() => {
    const source = document.createElement('canvas');
    source.width = 400;
    source.height = 600;
    const ctx = source.getContext('2d');
    ctx.fillStyle = '#ffc8dd';
    ctx.fillRect(0, 0, 400, 600);
    ctx.fillStyle = '#245cff';
    ctx.fillRect(45, 195, 90, 85);
    ctx.fillStyle = '#f14230';
    ctx.fillRect(175, 265, 105, 95);
    ctx.fillStyle = '#5938a4';
    ctx.fillRect(255, 80, 110, 70);
    ctx.fillStyle = '#438a57';
    ctx.fillRect(35, 370, 120, 120);
    ctx.fillStyle = '#e3a21c';
    ctx.fillRect(60, 80, 27, 28);
    return source.toDataURL().split(',')[1];
  }), 'base64');
  await upload(pressure, png);
  assert.equal(await pressure.evaluate(() => window.chooserCount), 0);
  await click(pressure, 'Use crop');
  await pressure.waitForFunction(() => window.chooserCount === 1);
  const padState = (states) => pressure.waitForFunction((expected) =>
    Array.from(document.querySelectorAll('.pressure-pads .pad-tile')).map(
      (pad) => pad.dataset.pressed === 'true' ? '1' : '0',
    ).join('') === expected, states,
  );
  await pressure.evaluate(() => window.sendPadFrame('0000\n'));
  await pressure.getByText('micro:bit connected', { exact: true }).waitFor();
  assert.equal(await pressure.evaluate(() => window.cameraRequests), 0);
  assert.equal(await pressure.locator('video').count(), 0);
  for (const name of ['Path', 'Data', 'Download', 'Setting']) {
    assert.equal(await pressure.getByRole('button', { name, exact: true }).count(), 0);
  }
  assert.equal(await pressure.locator('.studio.is-distorting').count(), 0);
  record('Crop opens Bluetooth directly and the interface exposes pressure only');

  const soundPanel = pressure.getByRole('complementary', { name: 'Bluetooth pressure pads' });
  const modeName = 'No Pads Mode';
  const waiting = soundPanel.getByText('Waiting for pad signals…', { exact: true });
  assert.equal(await soundPanel.getByRole('button', { name: modeName }).count(), 0);
  assert((await soundPanel.locator('.pad-tile').allTextContents()).every((label) => !/\(P\d\)/.test(label)));
  const readings = soundPanel.locator('.pressure-diagnostics');
  await readings.locator('output').first().waitFor();
  assert.deepEqual(await readings.locator('output').allTextContents(), ['0', '0', '0', '0']);
  await pressure.evaluate(() => window.sendPadFrame('0000\nR3:9,17,29,47\n'));
  await readings.locator('output').filter({ hasText: /^47$/ }).waitFor();
  assert.deepEqual(await readings.locator('output').allTextContents(), ['9', '17', '29', '47']);
  assert.equal(await readings.getByText(/Last 5 seconds/).count(), 0);
  await readings.getByText('Pad 4 (P3)', { exact: true }).waitFor();
  assert.deepEqual(await readings.locator('canvas').evaluateAll((nodes) => nodes.map((node) =>
    node.getContext('2d').getImageData(0, 0, node.width, node.height).data.some((value) => value === 255))),
  [true, true, true, true]);
  // A connected board keeps sending idle readings while the panel is being moved.
  await pressure.evaluate(() => {
    window.panelTestTimer = setInterval(() => window.sendPadFrame('0000\nR3:9,17,29,47\n'), 100);
  });
  await readings.getByText('Sensor readings', { exact: true }).click();
  record('The pressure graphs show four distinct analog readings and fall back to 0/1 for state-only input');

  await pressure.getByText('Pad sounds', { exact: true }).click();
  const picks = pressure.locator('.pad-sounds select');
  await picks.last().waitFor();
  assert.equal(await picks.first().locator('option[value="darkPad"]').textContent(), 'Dark Pad');
  const grip = await soundPanel.locator('[data-drag-handle]').boundingBox();
  const panelBefore = await soundPanel.boundingBox();
  await pressure.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await pressure.mouse.down();
  await pressure.mouse.move(grip.x + grip.width / 2 - 140, grip.y + grip.height / 2 + 35, { steps: 8 });
  await pressure.mouse.up();
  await pressure.waitForFunction(({ x, y }) => {
    const box = document.querySelector('.input-preview').getBoundingClientRect();
    return box.x < x - 120 && box.y > y + 20;
  }, panelBefore);
  const panelAngle = (expected) => pressure.waitForFunction((angle) => {
    const transform = getComputedStyle(document.querySelector('.input-preview')).transform;
    const matrix = new DOMMatrixReadOnly(transform);
    return Math.abs(Math.atan2(matrix.b, matrix.a) - angle) < 0.001;
  }, expected);
  assert.equal(await soundPanel.getByRole('button', { name: /Rotate panel/ }).count(), 0);
  const corner = soundPanel.locator('[data-rotate-corner="top-right"]');
  const cornerStart = await corner.boundingBox();
  const cornerPoint = { x: cornerStart.x + cornerStart.width - 8, y: cornerStart.y + 7 };
  await pressure.mouse.move(cornerPoint.x, cornerPoint.y);
  assert.match(await pressure.evaluate(({ x, y }) => getComputedStyle(document.elementFromPoint(x, y)).cursor, cornerPoint), /data:image\/svg/);
  await pressure.mouse.click(cornerPoint.x, cornerPoint.y);
  await panelAngle(Math.PI / 9);
  await soundPanel.press('[');
  await panelAngle(0);
  const rotationBounds = await soundPanel.boundingBox();
  const center = { x: rotationBounds.x + rotationBounds.width / 2, y: rotationBounds.y + rotationBounds.height / 2 };
  const rotationCorner = await corner.boundingBox();
  const from = { x: rotationCorner.x + rotationCorner.width - 8, y: rotationCorner.y + 7 };
  const startAngle = Math.atan2(from.y - center.y, from.x - center.x);
  const radius = Math.hypot(from.y - center.y, from.x - center.x);
  await pressure.mouse.move(from.x, from.y);
  await pressure.mouse.down();
  for (let step = 1; step <= 8; step++) {
    const theta = startAngle + step * 0.09;
    await pressure.mouse.move(center.x + Math.cos(theta) * radius, center.y + Math.sin(theta) * radius);
  }
  await pressure.mouse.up();
  await panelAngle(2 * Math.PI / 9);
  await picks.last().selectOption('lowDrum');
  await soundPanel.press('[');
  await soundPanel.press('[');
  await panelAngle(0);
  await picks.last().selectOption('kickBass');
  await pressure.getByText('Pad sounds', { exact: true }).click();
  record('The pad sound panel can be dragged and rotated, and its choices remain usable');

  await pressure.mouse.move(400, 120);
  const measurePace = !production && base === local;
  if (measurePace) await measureOpening(pressure);
  const fixtures = '.wordmark, .about-button, .tape, .mapping-panel, .input-preview';
  const before = await pressure.locator(fixtures).evaluateAll((nodes) => nodes.map((node) => node.style.transform));
  await pressure.evaluate(() => {
    clearInterval(window.panelTestTimer);
    window.sendPadFrame('R3:1023,0,0,0\n1000\n');
  });
  await padState('1000');
  await pressure.locator('.studio.is-distorting').waitFor();
  await pressure.waitForTimeout(250);
  const after = await pressure.locator(fixtures).evaluateAll((nodes) => nodes.map((node) => node.style.transform));
  assert.equal(before.length, 8);
  assert.deepEqual(after, before);
  assert.equal(await pressure.locator('[data-fixture-chip]').count(), 0);
  await pressure.evaluate(() => {
    window.drumTestTimer = setInterval(() => window.sendPadFrame('R3:1023,0,0,0\n1000\n'), 100);
  });
  await pressure.locator('[data-fixture-chip="tape-0"]').waitFor({ state: 'attached' });
  assert.equal(await pressure.locator('[data-fixture-chip]').count(), 1);
  await pressure.locator('[data-fixture-chip="wordmark"]').waitFor({ state: 'attached' });
  assert.equal(await pressure.locator('[data-fixture-chip]').count(), 2);
  assert.equal(await pressure.locator('span.wordmark').getAttribute('data-chipped'), 'whole');
  const physicalPace = measurePace ? await pressure.evaluate(() => window.openingTrace) : null;
  await pressure.evaluate(() => clearInterval(window.drumTestTimer));
  await pressure.evaluate(() => window.sendPadFrame('0100\n'));
  await padState('0100');
  await waiting.waitFor();
  await padState('0000');
  assert.equal(await readings.locator('output').count(), 0);
  await pressure.evaluate(() => window.sendPadFrame('0001\n'));
  await padState('0001');
  await pressure.evaluate(() => window.disconnectPads());
  await waiting.waitFor();
  await padState('0000');
  await click(pressure, modeName);
  await soundPanel.getByRole('button', { name: 'Connect Pads' }).waitFor();
  assert.equal(await waiting.count(), 0);
  await click(pressure, 'Connect Pads');
  await pressure.waitForFunction(() => window.padsAreConnected());
  await pressure.evaluate(() => window.sendPadFrame('0000\n'));
  await pressure.getByText('micro:bit connected', { exact: true }).waitFor();
  record('The title and tapes stay intact on the first press and chip one at a time with more playing');

  if (!production && base === local) {
    const stats = await pressure.evaluate(async (base64) => {
      const { PosterPhysics } = await import('/src/lib/physics.ts');
      const { extractElements } = await import('/src/lib/extract.ts');
      const { DEFAULT_SETTINGS } = await import('/src/lib/types.ts');
      const image = new Image();
      image.src = 'data:image/png;base64,' + base64;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d').drawImage(image, 0, 0);
      const asset = extractElements(canvas, 'normal');
      const makeEngine = () => {
        const engine = new PosterPhysics(asset, DEFAULT_SETTINGS);
        engine.setBounds({ x: -300, y: -300, width: 1000, height: 1200 });
        return engine;
      };
      const engine = makeEngine();
      engine.setFixtures([
        { id: 'tape-0', x: 30, y: 25, width: 50, height: 45 },
        { id: 'wordmark', x: 470, y: 40, width: 180, height: 32 },
        { id: 'pressure-panel', x: 550, y: 410, width: 130, height: 130 },
      ]);
      const initial = engine.entities.length;
      const areaById = Object.fromEntries(engine.entities.map(({ element, areaWeight }) => [element.id, areaWeight]));
      const posterArea = asset.width * asset.height;
      const backdrop = [...engine.entities].sort((a, b) => b.areaWeight - a.areaWeight)[0];
      const backdropId = backdrop.element.id;
      const chipFrames = [];
      const fractureFrames = [];
      let frame = 0;
      const step = (count, level, mask = 1) => {
        for (let i = 0; i < count; i++) {
          engine.update(1000 / 60, mask, [level, 0, 0, 0]);
          if (engine.completedTrails.length > fractureFrames.length) fractureFrames.push(frame);
          for (const item of engine.fixtures.filter(({ chip }) => chip)) {
            if (!chipFrames.some(({ id }) => id === item.id)) {
              chipFrames.push({ id: item.id, frame, posterCuts: engine.completedTrails.length });
            }
          }
          frame++;
        }
      };
      step(4, 1023);
      const first = { released: engine.entities.filter(({ body }) => !body.isStatic).length,
        fractures: engine.completedTrails.length, backdropStillPinned: backdrop.body.isStatic };
      const firstSourceFraction = areaById[engine.completedTrails[0]?.id] / posterArea;
      step(180, 1023);
      const earlyCuts = engine.completedTrails.filter(({ id }) => id === backdropId || id.startsWith(backdropId + '.')).length;
      const anchoredCore = engine.entities.some(({ body, element }) => body.isStatic && element.id.startsWith(backdropId + '.'));
      step(480, 1023);
      const final = engine.entities.filter(({ element }) => element.id.startsWith(backdropId + '.')).length;
      const finalCuts = engine.completedTrails.length;
      step(100, 0, 0);
      const cutsAtRest = engine.completedTrails.length;
      const velocity = (level) => {
        const test = makeEngine();
        for (let i = 0; i < 10; i++) test.update(1000 / 60, 1, [level, 0, 0, 0]);
        const speed = Math.max(...test.entities.map(({ body }) => body.speed));
        test.dispose();
        return speed;
      };
      const soft = velocity(220), firm = velocity(950);
      engine.dispose();
      return { first, firstSourceFraction, fractureFrames, initial, earlyCuts, anchoredCore, final, finalCuts, cutsAtRest, soft, firm, chipFrames };
    }, png.toString('base64'));
    assert(stats.initial >= 4);
    assert.deepEqual(stats.first, { released: 1, fractures: 1, backdropStillPinned: true });
    assert(stats.firstSourceFraction >= 0.05 && stats.firstSourceFraction < 0.07, JSON.stringify(stats));
    assert(stats.fractureFrames[4] < 35 && stats.fractureFrames[5] - stats.fractureFrames[4] >= 28, JSON.stringify(stats));
    assert(stats.earlyCuts >= 1 && stats.anchoredCore && stats.final >= 4 && stats.finalCuts === stats.cutsAtRest,
      JSON.stringify(stats));
    assert(stats.firm > stats.soft * 2, JSON.stringify(stats));
    assert.deepEqual(stats.chipFrames.map(({ id }) => id), ['tape-0', 'wordmark', 'pressure-panel']);
    assert(stats.chipFrames.every(({ frame, posterCuts }, index, cuts) =>
      posterCuts > 0 && (!index || frame - cuts[index - 1].frame >= 50)), JSON.stringify(stats));
    record('The first five cuts start with a medium region, then the poster returns to the prior cadence');
  }

  const drumStart = await pressure.evaluate(() => {
    const previous = { ...window.drumHits };
    window.drumTestMask = '1111';
    window.sendPadFrame(window.drumTestMask + '\n');
    window.drumTestTimer = setInterval(() => window.sendPadFrame(window.drumTestMask + '\n'), 100);
    return previous;
  });
  await pressure.waitForFunction((start) =>
    ['Kick', 'Shaker', 'Hi-hat', 'Kick Bass'].every((name) => window.drumHits[name] >= start[name] + 2), drumStart);
  const releasedAt = await pressure.evaluate(() => {
    window.drumTestMask = '0010';
    window.sendPadFrame(window.drumTestMask + '\n');
    return { ...window.drumHits };
  });
  await pressure.waitForFunction((start) => window.drumHits['Hi-hat'] >= start['Hi-hat'] + 3, releasedAt);
  const continued = await pressure.evaluate(() => window.drumHits);
  for (const name of ['Kick', 'Shaker', 'Kick Bass']) assert.equal(continued[name], releasedAt[name]);
  await click(pressure, 'Pause');
  await pressure.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const pausedAt = await pressure.evaluate(() => window.drumHits);
  await pressure.waitForTimeout(400);
  assert.deepEqual(await pressure.evaluate(() => window.drumHits), pausedAt);
  await click(pressure, 'Resume');
  await pressure.waitForFunction((start) => window.drumHits['Hi-hat'] > start['Hi-hat'], pausedAt);
  await click(pressure, 'Mute sound');
  const mutedAt = await pressure.evaluate(() => window.drumHits);
  await pressure.waitForTimeout(350);
  assert.deepEqual(await pressure.evaluate(() => window.drumHits), mutedAt);
  await pressure.evaluate(() => clearInterval(window.drumTestTimer));
  record('Drum voices repeat independently and respect pause and sound mute');

  await pressure.evaluate(() => window.sendPadFrame('0000\n'));
  await pressure.keyboard.press('Escape');
  await pressure.getByText('Pad sounds', { exact: true }).click();
  assert.equal(await picks.count(), 4);
  assert.equal(await picks.first().locator('option').count(), 21);
  await picks.first().selectOption('darkPad');
  assert.deepEqual(await picks.evaluateAll((inputs) => inputs.map((input) => input.value)),
    ['darkPad', 'dustShaker', 'hiHat', 'kickBass']);
  await pressure.getByRole('img', { name: 'Pad 1 Dark Pad released', exact: true }).waitFor();
  await click(pressure, 'Unmute sound');
  const beforeChange = await pressure.evaluate(() => {
    const start = { ...window.drumHits };
    window.drumTestMask = '1010';
    window.sendPadFrame(window.drumTestMask + '\n');
    window.drumTestTimer = setInterval(() => window.sendPadFrame(window.drumTestMask + '\n'), 100);
    return start;
  });
  await pressure.waitForFunction((start) => window.drumHits['Dark Pad'] > start['Dark Pad'], beforeChange);
  await pressure.waitForTimeout(1350);
  const held = await pressure.evaluate(() => ({ hits: window.drumHits, stops: window.darkPadStops }));
  assert.equal(held.hits['Dark Pad'], beforeChange['Dark Pad'] + 1);
  assert.equal(held.hits.Kick, beforeChange.Kick);
  assert.equal(held.stops, 0);
  assert(held.hits['Hi-hat'] > beforeChange['Hi-hat'] + 3);
  await pressure.evaluate(() => {
    window.drumTestMask = '0010';
    window.sendPadFrame(window.drumTestMask + '\n');
  });
  await pressure.waitForFunction((start) =>
    window.darkPadStops === 1 && window.drumHits['Hi-hat'] > start, held.hits['Hi-hat']);
  await pressure.evaluate(() => clearInterval(window.drumTestTimer));
  record('A sustained note stays active while held and releases while another pad repeats');

  await pressure.keyboard.press('Escape');
  await picks.nth(1).selectOption('meadowFlute');
  const fluteStart = await pressure.evaluate(() => {
    const before = { ...window.drumHits };
    window.sendPadFrame('0100\n');
    return before;
  });
  await pressure.waitForFunction((start) =>
    window.drumHits.Flute > start.Flute && window.drumHits.Vibrato > start.Vibrato, fluteStart);
  await pressure.evaluate(() => window.sendPadFrame('0000\n'));
  record('Meadow Flute starts an original flute tone with vibrato');

  await picks.nth(2).selectOption('lowDrum');
  const lowDrumStart = await pressure.evaluate(() => {
    const start = window.drumHits['Low Drum'];
    window.sendPadFrame('0010\n');
    return start;
  });
  await pressure.waitForFunction((start) => window.drumHits['Low Drum'] >= start + 2, lowDrumStart);
  await pressure.evaluate(() => window.sendPadFrame('0000\n'));
  record('Low Drum sounds on a press and repeats while the pad stays down');

  await pressure.reload();
  await upload(pressure, png);
  await click(pressure, 'Use crop');
  await pressure.getByText('Pad sounds', { exact: true }).click();
  assert.deepEqual(await picks.evaluateAll((inputs) => inputs.map((input) => input.value)),
    ['darkPad', 'meadowFlute', 'lowDrum', 'kickBass']);
  record('All pads offer 21 sounds, the selected voice plays, and the assignments survive reload');

  await pressure.evaluate(() => window.sendPadFrame('0000\nR3:1,2,3,4\n'));
  await pressure.getByText('micro:bit connected', { exact: true }).waitFor();
  await pressure.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  assert.equal(await pressure.evaluate(() => window.padsAreConnected()), false);
  await waiting.waitFor();
  record('Leaving the page disconnects Bluetooth and clears the readings');

  const preview = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    ignoreHTTPSErrors: base !== local,
  });
  preview.on('pageerror', (error) => errors.push(error.message));
  await preview.addInitScript(() => Object.defineProperty(navigator, 'bluetooth', { value: undefined }));
  await preview.goto(base);
  const paperSizes = () => preview.locator('.paper').evaluate((paper) => {
    const width = paper.getBoundingClientRect().width;
    return {
      paper: width,
      upload: paper.querySelector('.upload-button').getBoundingClientRect().width,
      tape: paper.querySelector('.tape').getBoundingClientRect().width,
    };
  });
  const wide = await paperSizes();
  await preview.setViewportSize({ width: 390, height: 844 });
  const narrow = await paperSizes();
  assert(narrow.upload < wide.upload);
  assert(Math.abs(wide.upload / wide.paper - narrow.upload / narrow.paper) < 0.001);
  assert(Math.abs(wide.tape / wide.paper - narrow.tape / narrow.paper) < 0.001);
  record('The upload button and tape stay proportional to the image area');
  await upload(preview, png);
  await click(preview, 'Use crop');
  const previewPanel = preview.getByRole('complementary', { name: 'Bluetooth pressure pads' });
  await previewPanel.getByText('Waiting for pad signals…', { exact: true }).waitFor();
  assert.equal(await previewPanel.getByText(/Bluetooth setup|Reconnect/).count(), 0);
  const noPads = previewPanel.getByRole('button', { name: modeName });
  await noPads.click();
  const connectPads = previewPanel.getByRole('button', { name: 'Connect Pads' });
  await connectPads.waitFor();
  assert.equal(await previewPanel.getByText('Waiting for pad signals…', { exact: true }).count(), 0);
  const onscreen = previewPanel.getByRole('group', { name: 'On-screen pressure pads' });
  const padActivity = previewPanel.locator('.pressure-diagnostics');
  await padActivity.getByText('Pad activity', { exact: true }).waitFor();
  assert.equal(await padActivity.locator('canvas').count(), 4);
  assert.equal(await padActivity.getByText(/Last 5 seconds/).count(), 0);
  assert.deepEqual(await padActivity.locator('output').allTextContents(), ['0', '0', '0', '0']);
  for (const selector of ['.pad-key', 'small']) {
    const tops = await onscreen.locator(selector).evaluateAll((labels) =>
      labels.map((label) => label.getBoundingClientRect().top),
    );
    assert(Math.max(...tops) - Math.min(...tops) < 1, JSON.stringify(tops));
  }
  assert.deepEqual(await onscreen.getByRole('button').evaluateAll((buttons) =>
    buttons.map((button) => [button.getAttribute('aria-keyshortcuts'), Boolean(button.querySelector('svg'))])),
  [['ArrowUp', true], ['ArrowRight', true], ['ArrowDown', true], ['ArrowLeft', true]]);

  if (measurePace) await measureOpening(preview);
  await preview.keyboard.down('ArrowUp');
  await onscreen.getByRole('button', { name: 'Pad 1 Techno Kick', pressed: true }).waitFor();
  assert.deepEqual(await padActivity.locator('output').allTextContents(), ['1', '0', '0', '0']);
  await preview.locator('.studio.is-distorting').waitFor();
  await preview.waitForFunction(() => {
    const canvas = document.querySelector('.pressure-diagnostics canvas');
    const ctx = canvas?.getContext('2d');
    return ctx && [4, canvas.height - 4].every((y) =>
      ctx.getImageData(0, y, canvas.width, 1).data.some((alpha, index) => index % 4 === 3 && alpha > 200),
    );
  });
  if (measurePace) {
    await preview.waitForFunction(() => window.openingTrace.length === 32);
    const virtualPace = await preview.evaluate(() => window.openingTrace);
    assert.equal(physicalPace.length, 32);
    assert.equal(virtualPace.at(-1).cuts, 5);
    assert.deepEqual(virtualPace, physicalPace);
    record('ArrowUp matches an analog pressure of 1023 and produces the same first five fractures frame by frame');
  }
  await preview.keyboard.down('ArrowRight');
  await onscreen.getByRole('button', { name: 'Pad 2 Dust Shaker', pressed: true }).waitFor();
  assert.deepEqual(await padActivity.locator('output').allTextContents(), ['1', '1', '0', '0']);
  await preview.keyboard.up('ArrowUp');
  await onscreen.getByRole('button', { name: 'Pad 1 Techno Kick', pressed: false }).waitFor();
  assert.deepEqual(await padActivity.locator('output').allTextContents(), ['0', '1', '0', '0']);
  await preview.keyboard.up('ArrowRight');
  await onscreen.getByRole('button', { name: 'Pad 2 Dust Shaker', pressed: false }).waitFor();
  for (const [key, name] of [['ArrowDown', 'Pad 3 Closed Hi-hat'], ['ArrowLeft', 'Pad 4 Kick Bass']]) {
    await preview.keyboard.down(key);
    await onscreen.getByRole('button', { name, pressed: true }).waitFor();
    await preview.keyboard.up(key);
    await onscreen.getByRole('button', { name, pressed: false }).waitFor();
  }
  const firstPad = onscreen.getByRole('button', { name: 'Pad 1 Techno Kick' });
  await firstPad.click();
  await onscreen.getByRole('button', { name: 'Pad 1 Techno Kick', pressed: false }).waitFor();
  const fourthPad = onscreen.getByRole('button', { name: 'Pad 4 Kick Bass' });
  await fourthPad.focus();
  await preview.keyboard.down('Space');
  await onscreen.getByRole('button', { name: 'Pad 4 Kick Bass', pressed: true }).waitFor();
  await preview.keyboard.up('Space');
  await onscreen.getByRole('button', { name: 'Pad 4 Kick Bass', pressed: false }).waitFor();
  await connectPads.click();
  assert.equal(await onscreen.count(), 0);
  await preview.close();
  record('No Pads Mode supports clicking, four arrow keys, independent releases, and live pad activity without Bluetooth');

  assert.deepEqual(errors, []);
  console.log(`Browser checks passed (${production ? 'production' : 'development'}).`);
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
