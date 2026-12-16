import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import {
  Grip,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CropDialog } from './CropDialog';
import { extractElements, loadPoster } from './lib/extract';
import { PosterPhysics } from './lib/physics';
import { isPadInstrument, PAD_INSTRUMENTS } from './lib/padInstruments';
import { DEFAULT_SETTINGS } from './lib/types';
import type { Point, PosterAsset, Settings } from './lib/types';
import { usePressureInstrument } from './usePressureInstrument';

const padSoundOptions = (['Drums and percussion', 'Synthesizers'] as const).map((family) => (
  <optgroup key={family} label={family}>
    {Object.entries(PAD_INSTRUMENTS)
      .filter(([, preset]) => preset.family === family)
      .map(([id, preset]) => <option key={id} value={id}>{preset.name}{'sustain' in preset ? ' (sustain)' : ''}</option>)}
  </optgroup>
));

export default function App() {
  const [asset, setAsset] = useState<PosterAsset | null>(null);
  const [loading, setLoading] = useState(false),
    [notice, setNotice] = useState('');
  const [about, setAbout] = useState(false),
    [isDragging, setIsDragging] = useState(false);
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS }),
    [isPerforming, setIsPerforming] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const [pendingPoster, setPendingPoster] = useState<{ asset: PosterAsset; name: string } | null>(null);
  const previewRef = useRef<HTMLElement>(null), tapeRefs = useRef<(HTMLImageElement | null)[]>([]);
  const fileRef = useRef<HTMLInputElement>(null),
    canvasRef = useRef<HTMLCanvasElement>(null),
    paperRef = useRef<HTMLDivElement>(null);
  const wordmarkRef = useRef<HTMLSpanElement>(null),
    aboutRef = useRef<HTMLButtonElement>(null),
    panelRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<PosterPhysics | null>(null),
    settingsRef = useRef(settings),
    loadId = useRef(0);
  const projection = useRef({ left: 0, top: 0, scale: 1, ratio: 1 }),
    hovered = useRef(false),
    held = useRef(false);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    position: Point;
  } | null>(null);
  settingsRef.current = settings;
  const input = usePressureInstrument(settingsRef, setNotice);
  const { driveSound, pressureMask, pressureLevels } = input;
  const font = isPerforming ? 'MetaAccanthisAlternate' : 'MetaAccanthis';

  const fixtureNodes = () => [
    { id: 'wordmark', node: wordmarkRef.current },
    { id: 'about', node: aboutRef.current },
    { id: 'adjust-box', node: panelRef.current },
    { id: 'pressure-panel', node: previewRef.current },
    ...tapeRefs.current.map((node, i) => ({ id: `tape-${i}`, node })),
  ];
  function holdPanel() {
    const engine = engineRef.current;
    if (!engine) return;
    const hold = hovered.current || !!drag.current;
    if (hold && !held.current) {
      engine.beginFixtureDrag('adjust-box');
      held.current = true;
    }
    if (!hold && held.current) {
      engine.endFixtureDrag('adjust-box');
      held.current = false;
    }
  }
  useEffect(() => {
    if (!asset || !canvasRef.current) return;
    const engine = new PosterPhysics(asset, settingsRef.current);
    engineRef.current = engine;
    held.current = false;
    const canvas = canvasRef.current,
      ctx = canvas.getContext('2d')!;
    const layout = () => {
      panelRef.current?.parentElement?.style.setProperty('--panel-height', `${panelRef.current.offsetHeight}px`);
      const paper = paperRef.current!.getBoundingClientRect(),
        ratio = Math.min(devicePixelRatio || 1, 2),
        scale = paper.width / asset.width;
      projection.current = { left: paper.left, top: paper.top, scale, ratio };
      canvas.width = innerWidth * ratio;
      canvas.height = innerHeight * ratio;
      engine.setBounds({
        x: -paper.left / scale,
        y: -paper.top / scale,
        width: innerWidth / scale,
        height: innerHeight / scale,
      });
      engine.setFixtures(
        fixtureNodes().flatMap(
          ({ id, node }) => {
            if (!node) return [];
            node.style.transform = '';
            const box = node.getBoundingClientRect();
            return [
              {
                id,
                x: (box.left + box.width / 2 - paper.left) / scale,
                y: (box.top + box.height / 2 - paper.top) / scale,
                width: box.width / scale,
                height: box.height / scale,
              },
            ];
          },
        ),
      );
      held.current = false;
      holdPanel();
    };
    layout();
    window.addEventListener('resize', layout);
    // Status, toggles and the alternate font can resize controls during a performance.
    const fixtureObserver = new ResizeObserver(() => {
      panelRef.current?.parentElement?.style.setProperty('--panel-height', `${panelRef.current.offsetHeight}px`);
      for (const node of [panelRef.current, previewRef.current]) {
        if (!node) continue;
        const transform = node.style.transform;
        node.style.transform = '';
        const box = node.getBoundingClientRect(), { left, top, scale } = projection.current;
        node.style.transform = transform;
        engine.resizeFixture(node === previewRef.current ? 'pressure-panel' : 'adjust-box', {
          x: (box.left + box.width / 2 - left) / scale,
          y: (box.top + box.height / 2 - top) / scale,
          width: box.width / scale, height: box.height / scale,
        });
      }
    });
    if (previewRef.current) fixtureObserver.observe(previewRef.current);
    if (panelRef.current) fixtureObserver.observe(panelRef.current);
    let frame = 0, last = performance.now(), wasActive = false;
    const render = (now: number) => {
      engine.settings = settingsRef.current;
      engine.update(now - last, pressureMask.current, pressureLevels.current);
      last = now;
      const { left, top, scale, ratio } = projection.current;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(
        ratio * scale,
        0,
        0,
        ratio * scale,
        left * ratio,
        top * ratio,
      );
      engine.render(ctx);
      fixtureNodes().forEach(
        ({ id, node }) => {
          const fixture = engine.fixtures.find((item) => item.id === id);
          if (node && fixture)
            node.style.transform = `translate(${(fixture.body.position.x - fixture.origin.x) * scale}px,${(fixture.body.position.y - fixture.origin.y) * scale}px) rotate(${fixture.body.angle}rad)`;
        },
      );
      driveSound();
      if (engine.active !== wasActive) {
        wasActive = engine.active;
        setIsPerforming(wasActive);
      }
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame);
      fixtureObserver.disconnect();
      window.removeEventListener('resize', layout);
      fixtureNodes().forEach(
        ({ node }) => {
          if (node) node.style.transform = '';
        },
      );
      engine.dispose();
      engineRef.current = null;
    };
  }, [asset, driveSound, pressureMask, pressureLevels]);

  useEffect(() => {
    if (!about) return;
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAbout(false);
      }
      if (about && event.key === 'Tab') {
        event.preventDefault();
        document
          .querySelector<HTMLButtonElement>('.about-dialog button')
          ?.focus();
      }
    };
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [about]);

  async function upload(file?: File) {
    if (!file) return;
    const id = ++loadId.current;
    setLoading(true);
    setNotice('');
    try {
      const next = await loadPoster(file, 'normal');
      if (id !== loadId.current) return;
      setPendingPoster({ asset: next, name: file.name });
    } catch (error) {
      if (id === loadId.current)
        setNotice(
          error instanceof Error && !/[가-힣]/.test(error.message)
            ? error.message
            : 'Unable to open this poster. Use a valid PDF, JPG or PNG.',
        );
    } finally {
      if (id === loadId.current) setLoading(false);
    }
  }
  function useCrop(source: HTMLCanvasElement) {
    if (!pendingPoster) return;
    if (input.status.state !== 'connected' && input.status.state !== 'requesting') input.startInput();
    const next = extractElements(source, 'normal');
    next.pageCount = pendingPoster.asset.pageCount;
    setIsPerforming(false);
    setAsset(next);
    setPendingPoster(null);
    setSettings({ ...DEFAULT_SETTINGS });
  }
  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (
      event.button !== 0 ||
      (target.closest('button') && !target.closest('[data-drag-handle]'))
    )
      return;
    const position = engineRef.current?.beginFixtureDrag('adjust-box');
    if (!position) return;
    event.preventDefault();
    held.current = true;
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      position,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsDragging(true);
  }
  function moveDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const value = drag.current;
    if (!value || value.id !== event.pointerId) return;
    event.preventDefault();
    const scale = projection.current.scale;
    engineRef.current?.moveFixture('adjust-box', {
      x: value.position.x + (event.clientX - value.x) / scale,
      y: value.position.y + (event.clientY - value.y) / scale,
    });
  }
  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setIsDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    holdPanel();
  }
  return (
    <main
      className={`studio ${asset ? 'has-poster' : 'is-empty'} ${isPerforming ? 'is-distorting' : ''}`}
      style={{ '--active-font': font } as CSSProperties}
    >
      <span ref={wordmarkRef} className="wordmark">
        Poster Distorting Map
      </span>
      <button
        ref={aboutRef}
        className="about-button"
        aria-label="About"
        onPointerEnter={() => engineRef.current?.beginFixtureDrag('about')}
        onPointerLeave={() => engineRef.current?.endFixtureDrag('about')}
        onClick={() => setAbout(true)}
      >
        About
      </button>
      {asset && (
        <canvas
          ref={canvasRef}
          className="poster-canvas"
          aria-label="Distorted poster"
        />
      )}
      <input
        ref={fileRef}
        className="file-input"
        type="file"
        accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png"
        aria-label="Poster file"
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      <section className="poster-stage" aria-label="Poster">
        <div
          ref={paperRef}
          className={`paper ${dropActive ? 'is-dragging' : ''}`}
          style={
            {
              '--poster-ratio': asset ? asset.width / asset.height : 534 / 756,
            } as CSSProperties
          }
          onDragOver={(event) => {
            event.preventDefault();
            setDropActive(true);
          }}
          onDragLeave={() => setDropActive(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDropActive(false);
            void upload(event.dataTransfer.files[0]);
          }}
          aria-busy={loading}
        >
          {!asset && <button
            className={`upload-button ${asset ? 'replace-upload' : ''}`}
            aria-label="Upload poster"
            title="Upload PDF, JPG or PNG"
            disabled={loading}
            onClick={() => fileRef.current?.click()}
          >
            <img src="/design/upload.svg" alt="" />
          </button>}
          {loading && (
            <span className="loading-indicator" role="status">
              Opening poster…
            </span>
          )}
          {['coral', 'blue', 'pink', 'green'].map((color, i) => (
            <img
              key={color}
              ref={(node) => { tapeRefs.current[i] = node; }}
              className={`tape tape-${color}`}
              src={`/design/tape-${color}.svg`}
              alt=""
              draggable={false}
            />
          ))}
        </div>
      </section>
      {asset && (
        <>
          <aside
            ref={previewRef}
            className="input-preview"
            onPointerEnter={() => engineRef.current?.beginFixtureDrag('pressure-panel')}
            onPointerLeave={() => engineRef.current?.endFixtureDrag('pressure-panel')}
            aria-label="Bluetooth pressure pads"
            data-source="pressure"
            data-testid="pressure-status"
            data-state={input.status.state}
          >
            <div className="pressure-input">
              <div className="input-heading">
                <div>
                  <strong>Pressure Pads</strong>
                  <span className="pressure-status" role="status">{input.status.message}</span>
                  {input.status.state !== 'connected' && (
                    <a
                      className="pressure-setup-link"
                      href="https://github.com/yeonjoo-kim/DistortedPosterMap-Bluetooth#connect-a-microbit-v2-directly-in-chrome"
                      target="_blank"
                      rel="noreferrer"
                    >Bluetooth setup</a>
                  )}
                </div>
                {input.status.state === 'connected' ? (
                  <button onClick={input.stopInput}>Disconnect</button>
                ) : input.status.state === 'requesting' ? (
                  <button onClick={input.stopInput}>Cancel</button>
                ) : (
                  <button onClick={input.startInput}>Reconnect</button>
                )}
              </div>
              <div className="pressure-pads" role="group" aria-label="Pressure pad states">
                {input.padInstruments.map((instrument, pad) => {
                  const { name } = PAD_INSTRUMENTS[instrument];
                  const pressed = Boolean(input.pads & (1 << pad));
                  return (
                    <span key={pad} role="img" data-pressed={pressed}
                      aria-label={`Pad ${pad + 1} ${name} ${pressed ? 'pressed' : 'released'}`}>
                      {pad + 1} ({pad === 3 ? input.pad4Pin : `P${pad}`})<small>{name}</small>
                    </span>
                  );
                })}
              </div>
              <details className="pad-sounds">
                <summary>Pad sounds</summary>
                <div className="pad-sound-selects">
                  {input.padInstruments.map((instrument, pad) => (
                    <label key={pad}>
                      Pad {pad + 1}
                      <select value={instrument} onChange={({ currentTarget: { value } }) => {
                        if (isPadInstrument(value)) input.selectPadInstrument(pad, value);
                      }}>
                        {padSoundOptions}
                      </select>
                    </label>
                  ))}
                </div>
              </details>
            </div>
          </aside>
          <div
            ref={panelRef}
            className="mapping-panel"
            role="region"
            aria-label="Poster panel"
            data-dragging={isDragging}
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              const offset = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
              if (!offset) return;
              event.preventDefault();
              const engine = engineRef.current, position = engine?.beginFixtureDrag('adjust-box');
              if (engine && position) { held.current = true; const step = (event.shiftKey ? 40 : 10) / projection.current.scale;
                engine.moveFixture('adjust-box', { x: position.x + offset[0] * step, y: position.y + offset[1] * step });
                holdPanel();
              }
            }}
            onLostPointerCapture={(event) => { if (drag.current?.id === event.pointerId) endDrag(event); }}
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onPointerEnter={() => {
              hovered.current = true;
              holdPanel();
            }}
            onPointerLeave={() => {
              hovered.current = false;
              holdPanel();
            }}
          >
            <span className="panel-grip" data-drag-handle aria-hidden="true"><Grip size={16} /></span>
            <div className="panel-controls">
              <button className="icon-button" aria-label={settings.paused ? 'Resume' : 'Pause'}
                aria-pressed={settings.paused} onClick={() => setSettings((state) => ({ ...state, paused: !state.paused }))}>
                {settings.paused ? <Play size={23} strokeWidth={1.5} /> : <Pause size={23} strokeWidth={1.5} />}
              </button>
              <button className="icon-button" aria-label={input.sound === 'running' ? 'Mute sound' : 'Unmute sound'}
                aria-pressed={input.sound !== 'running'} onClick={input.toggleSound}>
                {input.sound === 'running' ? <Volume2 size={22} /> : <VolumeX size={22} />}
              </button>
              <button className="restart-button" aria-label="Change poster" title="Choose a new poster" onClick={() => fileRef.current?.click()}><img src="/design/upload.svg" alt="" /></button>
            </div>
          </div>
        </>
      )}
      {pendingPoster && <CropDialog key={pendingPoster.name + loadId.current} source={pendingPoster.asset.source} onApply={useCrop} onCancel={() => setPendingPoster(null)} />}
      {about && (
        <div className="about-backdrop" onClick={() => setAbout(false)}>
          <div
            className="about-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="About"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              autoFocus
              className="close-dialog"
              aria-label="Close About"
              onClick={() => setAbout(false)}
            >
              ×
            </button>
            <h1>Poster Distorting Map</h1>
            <ol>
              <li>There is a distance between what a map refers to and how it is represented.</li>
              <li>A map reveals spatial relationships.</li>
            </ol>
            <p>I see these two qualities of maps reflected in posters. A poster is a medium that speaks of an event or an occasion, yet it cannot stand for the event or occasion itself. A poster is also the outcome of spatial relationships: it is made through careful consideration of the distances, sizes, angles, and colors of its graphic elements. In this sense, the poster is an emblematic medium of design, one that usually reaches completion through this process.</p>
            <p>Lately, I have been thinking a great deal about “standards.”</p>
            <p>While learning design within the setting of a “school,”<br />while making books and posters for public audiences,<br />while experiencing the designer’s role as a technician expected to conceal the self,<br />and while noticing that I no longer try anything beyond what a client asks for.</p>
            <p>Then, recently, two things happened. One day, after attending a wedding, I met my closest colleague while still dressed formally from head to toe—a conventionally put-together version of myself. He looked at me and said, unexpectedly, “Don’t become a K-designer.” Looking back, I think I appeared to him as a “specimen,” equipped with all the things adults are supposed to have in place, and he was warning me that I might drift further and further down that path. I wondered whether his words might also describe the tendencies—or the early signs of them—in my everyday life and in the design I have been doing.</p>
            <p>The other event was attending a very loud live music performance. As someone who does not like noise, I found the experience far removed from my everyday life. More than that, it gave me a synesthetic sense of what it means to use the human “body” to “express dramatically.” It sparked my interest in actively visualizing the body by using it in new ways.</p>
            <p>These two turning points led me to make a website where I could shake up and mix these standards—or the things I am still wondering whether to call standards.</p>
          </div>
        </div>
      )}
      {notice && (
        <div className="notice" role="alert">
          <span>{notice}</span>
          <button aria-label="Dismiss message" onClick={() => setNotice('')}>
            ×
          </button>
        </div>
      )}
    </main>
  );
}
