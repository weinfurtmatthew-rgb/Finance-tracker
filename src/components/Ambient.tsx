import type { Page, Tab } from '../nav';

/**
 * The light behind the page: one soft glow of your accent color in the top corner, still while the page
 * scrolls. Every screen gets the same one, so the accent reads as the app's own color rather than a
 * different mood per screen.
 */
export type Tone = Tab | Page | 'lock';

/**
 * With `edge`, the page color again above the content but only along the bottom: what scrolls past the
 * floating bar fades into the background there, instead of showing sharply around the bar's edges.
 */
export function Ambient(props: { tone: Tone; edge?: boolean }) {
  return (
    <div class={props.edge ? 'ambient edge' : 'ambient'} data-tone={props.tone} aria-hidden="true">
      <div class="ambient-frame">
        <div class="glow" />
      </div>
    </div>
  );
}
