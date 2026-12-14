import { CircleCheck, CircleX, Clock, Hourglass, Trophy, Users } from 'lucide-react';
import clsx from 'clsx';
import { Outcome } from '@aapm/contracts';
import { formatDate, formatUsdc, formatUsdcCompact, timeLeft } from '@/lib/format';
import { claimable, type UserBet } from '@/lib/odds';
import type { Market, Phase } from '@/hooks/useMarkets';
import { OddsBar } from './OddsBar';
import { Spinner } from './ui/Spinner';

interface MarketCardProps {
  market: Market;
  phase: Phase;
  now: bigint;
  bets: UserBet[] | undefined;
  onBet: (side: Outcome) => void;
  onClaim: () => void;
  claiming: boolean;
}

export function MarketCard({ market, phase, now, bets, onBet, onClaim, claiming }: MarketCardProps) {
  const staked = (bets ?? []).reduce((sum, b) => sum + b.amount, 0n);
  const toClaim = phase === 'resolved' ? claimable(market, market.result, bets ?? []) : 0n;
  const won = market.result === Outcome.Yes ? 'YES' : 'NO';

  return (
    <article className="card flex flex-col gap-5 p-5" aria-labelledby={`market-${market.id}`}>
      <div className="flex items-center justify-between gap-3">
        <StatusChip phase={phase} market={market} now={now} />
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
          <Users className="size-3.5" aria-hidden />
          {formatUsdcCompact(market.totalPool)} USDC pool
        </span>
      </div>

      <h3 id={`market-${market.id}`} className="display text-xl leading-snug text-balance sm:text-[1.35rem]">
        {market.question}
      </h3>

      <OddsBar pools={market} />

      {staked > 0n && (
        <p className="-mt-1 rounded-(--radius-control) bg-sunken px-3 py-2 text-sm">
          Your stake <strong className="font-semibold">{formatUsdc(staked)} USDC</strong>
          <span className="text-muted"> · {bets!.length} bet{bets!.length === 1 ? '' : 's'}</span>
        </p>
      )}

      <div className="mt-auto">
        {phase === 'open' && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-yes min-h-12 text-base" onClick={() => onBet(Outcome.Yes)}>
              <CircleCheck className="size-5" aria-hidden /> Bet Yes
            </button>
            <button type="button" className="btn btn-no min-h-12 text-base" onClick={() => onBet(Outcome.No)}>
              <CircleX className="size-5" aria-hidden /> Bet No
            </button>
          </div>
        )}
        {phase === 'awaiting' && (
          <p className="flex min-h-12 items-center justify-center gap-2 rounded-(--radius-control) border border-dashed border-line-strong text-sm font-medium text-muted">
            <Hourglass className="size-4" aria-hidden /> Betting closed · awaiting result
          </p>
        )}
        {phase === 'resolved' &&
          (toClaim > 0n ? (
            <button type="button" className="btn btn-primary min-h-12 w-full text-base" onClick={onClaim} disabled={claiming}>
              {claiming ? <Spinner /> : <Trophy className="size-5" aria-hidden />}
              Claim {formatUsdc(toClaim)} USDC
            </button>
          ) : (
            <p className="flex min-h-12 items-center justify-center gap-2 rounded-(--radius-control) bg-sunken text-sm font-medium">
              Resolved <strong className={clsx(won === 'YES' ? 'text-yes' : 'text-no')}>{won}</strong>
              {staked > 0n && <span className="text-muted">· {bets!.some((b) => b.claimed) ? 'claimed' : 'no winnings'}</span>}
            </p>
          ))}
      </div>
    </article>
  );
}

function StatusChip({ phase, market, now }: { phase: Phase; market: Market; now: bigint }) {
  if (phase === 'open') {
    return (
      <span className="chip bg-zap text-ink" title={`Closes ${formatDate(market.endTime)}`}>
        <Clock className="size-3.5" aria-hidden /> {timeLeft(market.endTime, now)} left
      </span>
    );
  }
  if (phase === 'awaiting') {
    return (
      <span className="chip bg-sunken text-muted">
        <Hourglass className="size-3.5" aria-hidden /> Closed
      </span>
    );
  }
  return (
    <span className={clsx('chip', market.result === Outcome.Yes ? 'bg-yes-soft text-yes' : 'bg-no-soft text-no')}>
      {market.result === Outcome.Yes ? <CircleCheck className="size-3.5" aria-hidden /> : <CircleX className="size-3.5" aria-hidden />}
      Resolved {market.result === Outcome.Yes ? 'Yes' : 'No'}
    </span>
  );
}

export function MarketCardSkeleton() {
  return (
    <div className="card flex flex-col gap-5 p-5" aria-hidden>
      <div className="skeleton h-6 w-24 rounded-full" />
      <div className="skeleton h-14 rounded-lg" />
      <div className="skeleton h-10 rounded-lg" />
      <div className="skeleton h-12 rounded-xl" />
    </div>
  );
}
