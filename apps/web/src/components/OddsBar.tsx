import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { yesPercent, type Pools } from '@/lib/odds';

/** The signature element: YES and NO share of the pool on one bar, labeled in text, not only by colour. */
export function OddsBar({ pools }: { pools: Pools }) {
  const yes = yesPercent(pools);
  const yesWidth = yes ?? 50;
  // Round YES once and derive NO from it, so the two labels always add up to 100.
  const yesLabel = yes === undefined ? undefined : Math.round(yes);
  const noLabel = yesLabel === undefined ? undefined : 100 - yesLabel;
  const label = yesLabel === undefined ? 'No bets yet' : `YES ${yesLabel}%, NO ${noLabel}%`;

  return (
    <div>
      <div className="mb-2 flex items-end justify-between text-sm font-semibold">
        <span className="inline-flex items-center gap-1 text-yes">
          <ArrowUpRight className="size-4" aria-hidden />
          Yes <span className="display text-2xl leading-none">{yesLabel === undefined ? '–' : `${yesLabel}%`}</span>
        </span>
        <span className="inline-flex items-center gap-1 text-no">
          <span className="display text-2xl leading-none">{noLabel === undefined ? '–' : `${noLabel}%`}</span> No
          <ArrowDownRight className="size-4" aria-hidden />
        </span>
      </div>
      <div className="flex h-2.5 gap-1 overflow-hidden rounded-full" role="img" aria-label={label}>
        <div className={`odds-fill rounded-full ${yes === undefined ? 'bg-line' : 'bg-yes'}`} style={{ width: `${yesWidth}%` }} />
        <div className={`flex-1 rounded-full ${yes === undefined ? 'bg-line' : 'bg-no'}`} />
      </div>
    </div>
  );
}
