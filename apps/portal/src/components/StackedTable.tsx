'use client';

import { useCallback, useLayoutEffect, useRef, type ComponentProps, type RefObject } from 'react';
import styles from './SideBySide.module.css';

const FIRST_GUESS = { 640: '', 800: styles.to800, 1024: styles.to1024, 1280: styles.to1280 } as const;

/** A table on the page, with the box that gives it its room. */
interface Fit {
  room: HTMLDivElement;
  table: HTMLTableElement;
}

/** Every table on the page, by its box and by itself, for the one observer they share. */
const fits = new Map<Element, Fit>();
let observer: ResizeObserver | undefined;
let narrow: MediaQueryList | undefined;
/** The root's width when the observer last saw it: the window's, less a scrollbar. */
let rootWidth: number | undefined;

/**
 * Columns or stacked, from what the table needs and the room it has; true when that changed. The
 * table is drawn at its narrowest in columns, every word whole, only while this reads it.
 */
function decide({ room, table }: Fit): boolean {
  // Hidden: decided once it has a width (the observer sees it come).
  if (room.getBoundingClientRect().width === 0) return false;
  const was = table.dataset.fit;
  let fit = 'stacked';
  narrow ??= matchMedia('(max-width: 639.98px)');
  if (!narrow.matches) {
    // The box keeps its height meanwhile: a page that grew shorter, even unpainted, would take a
    // reader scrolled to its end up with it.
    room.style.minHeight = `${room.getBoundingClientRect().height}px`;
    table.dataset.measure = '';
    const style = getComputedStyle(table);
    const needed =
      table.getBoundingClientRect().width + parseFloat(style.marginLeft) + parseFloat(style.marginRight);
    // The room read now, while the table asks main for no more than it needs, is the most main can
    // give it: drawn stacked, the table may ask for less than its columns need, and main, as wide
    // as its content asks, would keep it stacked on a window wide enough for its columns.
    const most = room.getBoundingClientRect().width;
    delete table.dataset.measure;
    room.style.removeProperty('min-height');
    if (!room.style.length) room.removeAttribute('style');
    // From the very width they need: in columns no word breaks (SideBySide.module.css), so a column
    // drawn a fraction short of its longest word doesn't split it.
    if (needed <= most) fit = 'columns';
  }
  table.dataset.fit = fit;
  return fit !== was;
}

function observe({ room, table }: Fit) {
  observer!.observe(room);
  observer!.observe(table);
}

function observeAll() {
  observer!.observe(document.documentElement);
  new Set(fits.values()).forEach(observe);
}

function resized(entries: ResizeObserverEntry[]) {
  // A change of the window's width decides every table again. Stacked, a table asks main for no more
  // than its lines, and main is as wide as its content asks: where main holds little else, a wider
  // window changes neither the box nor the table, which would stay stacked where its columns fit.
  const root = entries.find((e) => e.target === document.documentElement);
  const windowChanged = root !== undefined && root.contentRect.width !== rootWidth;
  if (root) rootWidth = root.contentRect.width;
  let changed = false;
  const some = windowChanged ? [...fits.values()] : entries.map((e) => fits.get(e.target));
  for (const fit of new Set(some)) if (fit && decide(fit)) changed = true;
  if (!changed) return;
  // A table that changed may change the others' room (the page's scrollbar comes or goes): each is
  // decided again, until none changes, before the browser paints.
  for (let pass = 0; changed && pass < 3; pass++) {
    changed = false;
    for (const fit of new Set(fits.values())) if (decide(fit)) changed = true;
  }
  // The tables observed have changed size since the browser delivered them: in this frame that would
  // be a loop the browser stops and reports ("ResizeObserver loop completed with undelivered
  // notifications"). Observed again from the next frame, each is measured once more, and stays.
  observer!.disconnect();
  requestAnimationFrame(observeAll);
}

/**
 * The portal's table: in columns where every word of every cell fits, each row a block everywhere
 * else, its row header (`<th scope="row">`) first and every other cell labelled by its
 * `data-label`. The page decides which before it paints, and again whenever the window's width, the
 * room or the table changes (zoom, a reader's text spacing, fonts, rows or words coming and going).
 * From 640 px it reads the table's narrowest width in columns, every word of every cell whole (free
 * text too) and each `WHOLE_VALUE` on one line, and draws columns where that fits the room main
 * gives the table; in columns no word breaks. Below 640 px, and wherever the columns don't fit, the
 * table is stacked: each cell is a line of its own and breaks only a word longer than the line. The
 * table is never wider than its room, whatever its words, and main is as wide as it was with a
 * plain table in it; a line outside the table has its own rule (the headings', `BREAKS_ANYWHERE`).
 *
 * No width is measured by hand any more but the first guess. A page gives the table:
 * - `firstGuess`: until the page has measured (its server HTML, before scripts run), the table is
 *   stacked below this width (640 px if none), and its cells wrap anywhere, so a short word may split
 *   for that moment. Choose the width from which the page draws the table in columns with the data
 *   a team usually has, so the first paint seldom changes, and say in the page what you measured. A
 *   table that only the page's script draws (a search's answer) needs none: it is decided before its
 *   first paint.
 * - `WHOLE_VALUE` (SideBySide.tsx) on a short value read as one, a time or a button: one line in
 *   columns. Its whole width counts in what the table needs, so each one moves up the width from
 *   which the table draws columns: only on a value short by nature.
 */
export function StackedTable({
  firstGuess = 640,
  ref,
  className,
  children,
  ...props
}: ComponentProps<'table'> & { firstGuess?: keyof typeof FIRST_GUESS }) {
  const room = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLTableElement>(null);
  useLayoutEffect(() => {
    const fit = { room: room.current!, table: table.current! };
    fits.set(fit.room, fit);
    fits.set(fit.table, fit);
    decide(fit);
    if (!observer) {
      observer = new ResizeObserver(resized);
      observer.observe(document.documentElement);
    }
    observe(fit);
    // Words that change and leave the table's size as it was: decided before the browser paints.
    const words = new MutationObserver(() => decide(fit));
    words.observe(fit.table, { childList: true, subtree: true, characterData: true });
    return () => {
      words.disconnect();
      observer!.unobserve(fit.room);
      observer!.unobserve(fit.table);
      fits.delete(fit.room);
      fits.delete(fit.table);
    };
  }, []);
  const setTable = useCallback(
    (el: HTMLTableElement | null) => {
      table.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) (ref as RefObject<HTMLTableElement | null>).current = el;
    },
    [ref],
  );
  return (
    <div ref={room} className={styles.room} data-table-room="">
      <table
        ref={setTable}
        className={['px-table', styles.stacked, FIRST_GUESS[firstGuess], className].filter(Boolean).join(' ')}
        {...props}
      >
        {children}
      </table>
    </div>
  );
}
