import { useEffect, useRef } from 'react';
import { PRESSURE_PLOT_WINDOW } from './lib/pressurePads';
import type { PressurePad4Pin, PressureReading } from './lib/pressurePads';

function PadTrace({ samples, pad, max }: {
  samples: PressureReading[];
  pad: number;
  max: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || samples.length === 0) return;
    const { width, height } = canvas;
    const end = samples[samples.length - 1].at;
    const start = end - PRESSURE_PLOT_WINDOW;
    const inset = 4;
    const x = (sample: PressureReading) =>
      inset + (sample.at - start) / PRESSURE_PLOT_WINDOW * (width - inset * 2);
    const y = (sample: PressureReading) =>
      height - inset - sample.values[pad] / max * (height - inset * 2);

    ctx.clearRect(0, 0, width, height);
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.strokeStyle = '#f6ffbd35';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x(samples[0]), y(samples[0]));
    for (let index = 1; index < samples.length; index++) {
      const sample = samples[index];
      if (max === 1) ctx.lineTo(x(sample), y(samples[index - 1]));
      ctx.lineTo(x(sample), y(sample));
    }
    ctx.strokeStyle = '#f6ffbd';
    ctx.lineWidth = 2;
    ctx.stroke();

    const latest = samples[samples.length - 1];
    ctx.beginPath();
    ctx.arc(x(latest), y(latest), 3, 0, 2 * Math.PI);
    ctx.fillStyle = '#f6ffbd';
    ctx.fill();
  }, [max, pad, samples]);

  return <canvas ref={ref} width={280} height={36} aria-hidden="true" />;
}

export function PressureReadings({ states, levels, pad4Pin, virtual = false }: {
  states: PressureReading[];
  levels: PressureReading[];
  pad4Pin: PressurePad4Pin;
  virtual?: boolean;
}) {
  const pins = ['P0', 'P1', 'P2', pad4Pin];
  const latestLevel = levels.at(-1);
  const latestState = states.at(-1);
  const analog = !virtual && latestLevel && (!latestState || latestState.at - latestLevel.at <= PRESSURE_PLOT_WINDOW);
  const samples = analog ? levels : states;
  const latest = samples.at(-1);

  return (
    <details className="pressure-diagnostics" open>
      <summary>{virtual ? 'Pad activity' : 'Sensor readings'}</summary>
      {latest ? (
        <>
          <p className="pressure-plot-caption">
            {analog ? 'Pressure readings (0–1023)' : 'Pad states (0 = released, 1 = pressed)'} · Last 5 seconds
          </p>
          <ol>
            {latest.values.map((value, pad) => (
              <li key={pad}>
                <span>Pad {pad + 1}{virtual ? '' : ` (${pins[pad]})`}</span>
                <PadTrace samples={samples} pad={pad} max={analog ? 1023 : 1} />
                <output>{value}</output>
              </li>
            ))}
          </ol>
        </>
      ) : !virtual && <p className="pressure-plot-caption">Waiting for pad signals…</p>}
    </details>
  );
}
