import { useState } from 'preact/hooks';
import type { Cents } from '../types';
import { formatMoney } from '../lib/money';

const whole = (c: Cents) => formatMoney(c, { whole: true });

/**
 * This month day by day, for Today's colored top: a thin bar for each day's everyday spending, the days still
 * to come as stubs. Today's bar is solid, with what you've spent today over it (and a slow pulse); touch or
 * drag along the bars to read another day.
 */
export function DayBars(props: { curve: Cents[]; days: number; monthShort: string }) {
  const { curve, days } = props;
  // The curve adds up; a day's bar is what it added (a day of refunds is no bar, not a negative one).
  const daily = curve.map((v, i) => Math.max(0, v - (i ? curve[i - 1] : 0)));
  const today = daily.length - 1;
  const [picked, setPicked] = useState<number | null>(null);
  const shown = picked ?? today;
  const max = Math.max(1, ...daily);
  const biggest = daily.indexOf(Math.max(...daily));
  const pick = (e: PointerEvent) => {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const day = Math.floor(((e.clientX - box.left) / box.width) * days);
    setPicked(Math.max(0, Math.min(today, day)));
  };
  const ticks = [1, 8, 15, 22, 29].filter((d) => d <= days);
  return (
    <figure class="day-bars">
      <div
        class="db-plot"
        role="img"
        aria-label={`Everyday spending each day of ${props.monthShort}: ${whole(daily[today] ?? 0)} today${
          biggest >= 0 && max > 1 ? `, the most ${whole(max)} on ${props.monthShort} ${biggest + 1}` : ''
        }.`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setPicked(null)}
      >
        {Array.from({ length: days }, (_, i) => (
          <span key={i} class={`db-bar${i > today ? ' ahead' : ''}${i === shown ? ' on' : ''}`} style={{ '--h': i > today ? 0 : daily[i] / max }}>
            {i === shown && (
              <span class="db-tip num">
                {whole(daily[i])}
                {i !== today && <span class="db-tip-day"> · {props.monthShort} {i + 1}</span>}
              </span>
            )}
            {/* Where you are right now pulses slowly (it pauses while you read another day). */}
            {i === today && picked == null && <span class="db-live" aria-hidden="true" />}
          </span>
        ))}
      </div>
      <div class="db-axis" aria-hidden="true">
        {ticks.map((d) => (
          <span key={d} style={{ '--at': (d - 0.5) / days }}>
            {d} {props.monthShort}
          </span>
        ))}
      </div>
    </figure>
  );
}
