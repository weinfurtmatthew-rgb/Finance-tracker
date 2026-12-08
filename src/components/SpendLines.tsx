import { useState } from 'preact/hooks';
import type { Cents } from '../types';
import type { Target } from '../lib/today';
import { formatMoney } from '../lib/money';
import { compactMoney } from './charts';

const W = 340;
const H = 156;
const PAD = { l: 2, r: 44, t: 12, b: 22 };
const whole = (c: Cents) => formatMoney(c, { whole: true });

/** A round step for the money axis (250, 500, 1k, 2.5k…) that gives two or three lines. */
function niceStep(max: number) {
  const raw = max / 3;
  const pow = 10 ** Math.floor(Math.log10(Math.max(1, raw)));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}

/**
 * This month's everyday spending as it adds up, day by day, against last month's and your budget (or your usual
 * month, without budgets), for Today's colored top when you pull it down. Touch or drag along it to read a day.
 */
export function SpendLines(props: { curve: Cents[]; lastCurve: Cents[] | null; days: number; target: Target | null; month: string; lastMonth: string }) {
  const { curve, days, target } = props;
  const last = props.lastCurve?.slice(0, days) ?? null;
  const today = curve.length;
  const [picked, setPicked] = useState<number | null>(null);
  const shown = picked ?? today;
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const max = Math.max(1, target?.amount ?? 0, ...curve, ...(last ?? []));
  const step = niceStep(max);
  const top = Math.ceil((max * 1.04) / step) * step;
  const X = (day: number) => PAD.l + ((day - 1) / Math.max(1, days - 1)) * iw;
  const Y = (v: number) => PAD.t + ih - (v / top) * ih;
  const line = (values: Cents[]) => values.map((v, i) => `${X(i + 1).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const grid: number[] = [];
  for (let v = step; v <= top; v += step) grid.push(v);
  const pick = (e: PointerEvent) => {
    const box = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W;
    setPicked(Math.max(1, Math.min(days, Math.round(((x - PAD.l) / iw) * (days - 1)) + 1)));
  };
  const budgetName = target?.kind === 'budget' ? 'Budget' : 'Usual month';
  const thisOn = shown <= today ? curve[shown - 1] : null;
  const lastOn = last && shown <= last.length ? last[shown - 1] : null;

  return (
    <figure class="spend-lines">
      <figcaption class="sl-readout" aria-live="polite">
        <span>
          {props.month} {shown}
          {shown === today ? ' · today' : ''}
        </span>
        <span>
          {thisOn != null && (
            <>
              <strong class="num">{whole(thisOn)}</strong> this month
            </>
          )}
          {thisOn != null && lastOn != null && ' · '}
          {lastOn != null && (
            <>
              <span class="num">{whole(lastOn)}</span> in {props.lastMonth}
            </>
          )}
        </span>
      </figcaption>
      <svg
        class="sl-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Everyday spending this month: ${whole(curve[today - 1] ?? 0)} by day ${today}${
          last && last.length >= today ? `, against ${whole(last[today - 1])} by then in ${props.lastMonth}` : ''
        }${target ? `. ${budgetName}: ${whole(target.amount)}` : ''}.`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setPicked(null)}
      >
        {grid.map((v) => (
          <g key={v}>
            <line class="sl-grid" x1={PAD.l} x2={PAD.l + iw} y1={Y(v)} y2={Y(v)} />
            <text class="sl-tick" x={PAD.l + iw + 6} y={Y(v) + 4}>
              {compactMoney(v)}
            </text>
          </g>
        ))}
        <line class="sl-base" x1={PAD.l} x2={PAD.l + iw} y1={Y(0)} y2={Y(0)} />
        {target && <line class="sl-budget" x1={PAD.l} x2={PAD.l + iw} y1={Y(target.amount)} y2={Y(target.amount)} />}
        {last && last.length > 1 && <polyline class="sl-last" points={line(last)} />}
        {today > 0 && <polyline class="sl-this" points={line(curve)} />}
        {picked != null && <line class="sl-cross" x1={X(picked)} x2={X(picked)} y1={PAD.t} y2={Y(0)} />}
        {lastOn != null && <circle class="sl-dot-last" cx={X(shown)} cy={Y(lastOn)} r={3.5} />}
        {thisOn != null && <circle class="sl-dot" cx={X(shown)} cy={Y(thisOn)} r={5} />}
        <text class="sl-tick" x={X(1)} y={H - 5}>
          {props.month} 1
        </text>
        <text class="sl-tick" x={X(days)} y={H - 5} text-anchor="end">
          {props.month} {days}
        </text>
      </svg>
      <div class="sl-legend" aria-hidden="true">
        <span>
          <i class="sl-key this" /> {props.month}
        </span>
        {last && (
          <span>
            <i class="sl-key last" /> {props.lastMonth}
          </span>
        )}
        {target && (
          <span>
            <i class="sl-key budget" /> {budgetName} {whole(target.amount)}
          </span>
        )}
      </div>
    </figure>
  );
}
