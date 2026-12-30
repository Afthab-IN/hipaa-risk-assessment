import { LEVEL_NAMES, LEVEL_SHORT } from '../domain/risk';
import type { Level } from '../domain/types';

const ROWS: Level[] = [5, 4, 3, 2, 1];
const COLS: Level[] = [1, 2, 3, 4, 5];

/**
 * A 5x5 grid, likelihood on the vertical axis (Very high at the top) and impact across.
 * Cells are coloured by the risk level the method assigns; content is either the level or a count.
 */
export function Matrix({
  levels,
  counts,
  highlight,
  selected,
  onSelect,
  caption,
  rowLabel = 'Likelihood',
  colLabel = 'Impact',
  testId,
}: {
  levels: Level[][];
  counts?: number[][];
  highlight?: [Level, Level] | null;
  selected?: [Level, Level] | null;
  onSelect?: (cell: [Level, Level] | null) => void;
  caption: string;
  rowLabel?: string;
  colLabel?: string;
  testId?: string;
}) {
  return (
    <figure className="fig" data-testid={testId}>
      <div className="matrix" role="table" aria-label={caption}>
        <div role="row" className="mrow">
          <div className="ax" role="columnheader">
            <span className="visually-hidden">
              {rowLabel} by {colLabel}
            </span>
          </div>
          {COLS.map((c) => (
            <div key={c} className="ax" role="columnheader">
              {LEVEL_SHORT[c]}
            </div>
          ))}
        </div>
        {ROWS.map((r) => (
          <div key={r} role="row" className="mrow">
            <div className="ax ax-row" role="rowheader">
              {LEVEL_NAMES[r]}
            </div>
            {COLS.map((c) => {
              const level = levels[r - 1]![c - 1]!;
              const count = counts?.[r - 1]?.[c - 1];
              const hot = highlight && highlight[0] === r && highlight[1] === c;
              const sel = selected && selected[0] === r && selected[1] === c;
              const cls = `cell c${level}${hot ? ' hot' : ''}${sel ? ' sel' : ''}${count === 0 ? ' zero' : ''}`;
              const label = `${rowLabel} ${LEVEL_NAMES[r]}, ${colLabel.toLowerCase()} ${LEVEL_NAMES[c]}: ${
                count === undefined
                  ? `risk ${LEVEL_NAMES[level]}`
                  : `${count} risk${count === 1 ? '' : 's'}, level ${LEVEL_NAMES[level]}`
              }`;
              const content = count === undefined ? LEVEL_SHORT[level] : count;
              return onSelect && count ? (
                <button
                  key={c}
                  type="button"
                  role="cell"
                  className={cls}
                  aria-label={label}
                  aria-pressed={!!sel}
                  onClick={() => onSelect(sel ? null : [r, c])}
                >
                  {content}
                </button>
              ) : (
                <div key={c} role="cell" className={cls} aria-label={label} title={label}>
                  {content}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <figcaption className="matrix-cap">
        <span>{colLabel}: Very low</span>
        <span>Very high</span>
      </figcaption>
    </figure>
  );
}
