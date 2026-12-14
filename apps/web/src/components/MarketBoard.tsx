import { useState } from 'react';
import { CircleAlert, SearchX, Trophy } from 'lucide-react';
import clsx from 'clsx';
import type { Outcome } from '@aapm/contracts';
import { claimCall, voidCall } from '@/lib/calls';
import { formatUsdc } from '@/lib/format';
import { claimable, isRefund } from '@/lib/odds';
import { phaseOf, useChainTime, useMarkets, useMyBets, type Market } from '@/hooks/useMarkets';
import { useRelay } from '@/hooks/useRelay';
import { useSession } from '@/hooks/session';
import { MarketCard, MarketCardSkeleton } from './MarketCard';

type Filter = 'open' | 'closed' | 'mine';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'closed', label: 'Closed' },
  { id: 'mine', label: 'My bets' },
];

interface MarketBoardProps {
  onBet: (market: Market, side: Outcome) => void;
}

export function MarketBoard({ onBet }: MarketBoardProps) {
  const { account } = useSession();
  const markets = useMarkets();
  const now = useChainTime().data;
  const bets = useMyBets(account, markets.data?.length).data;
  const claim = useRelay();
  const [claimingId, setClaimingId] = useState<bigint>();
  const [filter, setFilter] = useState<Filter>('open');

  const all = markets.data ?? [];
  const withPhase = now === undefined ? [] : all.map((m) => ({ market: m, phase: phaseOf(m, now) }));
  const visible = withPhase
    .filter(({ market, phase }) => {
      if (filter === 'open') return phase === 'open';
      if (filter === 'closed') return phase !== 'open';
      return (bets?.get(market.id)?.length ?? 0) > 0;
    })
    // Soonest to close first while open; most recent first otherwise.
    .sort((a, b) => (filter === 'open' ? Number(a.market.endTime - b.market.endTime) : Number(b.market.id - a.market.id)));

  const counts: Record<Filter, number> = {
    open: withPhase.filter((x) => x.phase === 'open').length,
    closed: withPhase.filter((x) => x.phase !== 'open').length,
    mine: bets ? [...bets.values()].filter((b) => b.length > 0).length : 0,
  };
  const totalClaimable = withPhase.reduce(
    (sum, { market }) => sum + claimable(market, bets?.get(market.id) ?? []),
    0n,
  );

  async function onClaim(m: Market) {
    setClaimingId(m.id);
    await claim.run(claimCall(m.id), isRefund(m) ? 'Refund claimed to your account.' : 'Winnings claimed to your account.');
    setClaimingId(undefined);
  }

  async function onVoid(m: Market) {
    setClaimingId(m.id);
    await claim.run(voidCall(m.id), 'Market voided. Every stake can now be refunded.');
    setClaimingId(undefined);
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6" aria-labelledby="markets-title">
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="markets-title" className="display text-3xl">
            Markets
          </h2>
          {totalClaimable > 0n && (
            <button
              type="button"
              className="chip mt-2 min-h-9 cursor-pointer bg-yes-soft px-3 text-sm text-yes hover:bg-yes hover:text-white"
              onClick={() => setFilter('mine')}
            >
              <Trophy className="size-4" aria-hidden /> You have {formatUsdc(totalClaimable)} USDC to claim
            </button>
          )}
        </div>
        <div role="tablist" aria-label="Filter markets" className="inline-flex self-start rounded-full border border-line bg-surface p-1">
          {FILTERS.filter((f) => f.id !== 'mine' || account).map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={clsx(
                'min-h-10 cursor-pointer rounded-full px-4 text-sm font-semibold transition-colors',
                filter === f.id ? 'bg-ink text-white' : 'text-muted hover:text-ink',
              )}
            >
              {f.label} <span className={clsx('ml-1 tabular-nums', filter === f.id ? 'text-white/70' : 'text-muted/80')}>{counts[f.id]}</span>
            </button>
          ))}
        </div>
      </div>

      {markets.isError ? (
        <Empty icon={CircleAlert} title="Cannot load markets" body="The chain did not answer. Is the local stack running (pnpm local)?" action={<button type="button" className="btn" onClick={() => markets.refetch()}>Retry</button>} />
      ) : markets.isPending || now === undefined ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <MarketCardSkeleton key={i} />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <Empty
          icon={SearchX}
          title={filter === 'mine' ? 'No bets yet' : filter === 'open' ? 'No open markets' : 'Nothing closed yet'}
          body={filter === 'mine' ? 'Pick a side on an open market and it shows up here.' : 'New markets are created by the market owner (locally: pnpm market create).'}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map(({ market, phase }) => (
            <MarketCard
              key={market.id.toString()}
              market={market}
              phase={phase}
              now={now}
              bets={bets?.get(market.id)}
              onBet={(side) => onBet(market, side)}
              onClaim={() => onClaim(market)}
              onVoid={account ? () => onVoid(market) : undefined}
              busy={claimingId === market.id}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function Empty({ icon: Icon, title, body, action }: { icon: typeof SearchX; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
      <Icon className="size-8 text-muted" aria-hidden />
      <p className="display text-xl">{title}</p>
      <p className="max-w-sm text-sm text-muted">{body}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
