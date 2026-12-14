import { useState } from 'react';
import { CircleCheck, CircleX, Droplets, Zap } from 'lucide-react';
import clsx from 'clsx';
import { formatUnits } from 'viem';
import { Outcome, USDC_DECIMALS } from '@aapm/contracts';
import { betCalls, faucetCall } from '@/lib/calls';
import { formatUsdc, parseUsdc } from '@/lib/format';
import { multiplier, potentialPayout } from '@/lib/odds';
import { useBalance, type Market } from '@/hooks/useMarkets';
import { useRelay } from '@/hooks/useRelay';
import { useSession } from '@/hooks/session';
import { Sheet } from './ui/Sheet';
import { Spinner } from './ui/Spinner';

const QUICK = ['10', '25', '100'];

interface BetSheetProps {
  market: Market | undefined;
  side: Outcome;
  onSideChange: (side: Outcome) => void;
  onClose: () => void;
}

export function BetSheet({ market, side, onSideChange, onClose }: BetSheetProps) {
  return (
    <Sheet open={market !== undefined} onClose={onClose} title="Place a bet" description={market?.question}>
      {/* Keyed so the amount resets for each market. */}
      {market && <BetForm key={market.id.toString()} market={market} side={side} onSideChange={onSideChange} onDone={onClose} />}
    </Sheet>
  );
}

function BetForm({ market, side, onSideChange, onDone }: { market: Market; side: Outcome; onSideChange: (s: Outcome) => void; onDone: () => void }) {
  const { account } = useSession();
  const balance = useBalance(account).data ?? 0n;
  const bet = useRelay();
  const faucet = useRelay();
  const [input, setInput] = useState('25');
  const [touched, setTouched] = useState(false);

  const amount = parseUsdc(input);
  const tooMuch = amount !== undefined && amount > balance;
  const invalid = amount === undefined;
  const payout = potentialPayout(market, side, amount ?? 0n);
  const sideName = side === Outcome.Yes ? 'Yes' : 'No';

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!account || amount === undefined || tooMuch) return;
    const tx = await bet.run(betCalls(market.id, side, amount), `Bet ${formatUsdc(amount)} USDC on ${sideName.toUpperCase()}.`);
    if (tx) onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Your call</legend>
        <div className="grid grid-cols-2 gap-2">
          {[Outcome.Yes, Outcome.No].map((s) => {
            const selected = s === side;
            const yes = s === Outcome.Yes;
            const Icon = yes ? CircleCheck : CircleX;
            return (
              <label
                key={s}
                className={clsx(
                  'flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-(--radius-control) border-2 text-base font-bold transition-colors',
                  selected && yes && 'border-yes bg-yes-soft text-yes',
                  selected && !yes && 'border-no bg-no-soft text-no',
                  !selected && 'border-line bg-surface text-muted hover:border-line-strong',
                )}
              >
                <input type="radio" name="side" className="sr-only" checked={selected} onChange={() => onSideChange(s)} />
                <Icon className="size-5" aria-hidden /> {yes ? 'Yes' : 'No'}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <label htmlFor="bet-amount" className="text-sm font-semibold">
            Amount
          </label>
          <span className="text-sm text-muted">
            Balance <strong className="font-semibold text-ink">{formatUsdc(balance)}</strong> USDC
          </span>
        </div>
        <div className="relative">
          <input
            id="bet-amount"
            className={clsx('field display pr-20 text-2xl', touched && (invalid || tooMuch) && 'border-no')}
            inputMode="decimal"
            autoComplete="off"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={touched && (invalid || tooMuch)}
            aria-describedby="bet-amount-help"
          />
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm font-semibold text-muted">USDC</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {QUICK.map((q) => (
            <button key={q} type="button" className="btn min-h-11 px-3" onClick={() => setInput(q)}>
              {q}
            </button>
          ))}
          <button type="button" className="btn min-h-11 px-3" onClick={() => setInput(formatUnits(balance, USDC_DECIMALS))} disabled={balance === 0n}>
            Max
          </button>
        </div>
        <p id="bet-amount-help" className={clsx('mt-2 text-sm', touched && (invalid || tooMuch) ? 'text-no' : 'text-muted')} role={touched && (invalid || tooMuch) ? 'alert' : undefined}>
          {touched && invalid
            ? 'Enter an amount above 0, with at most 6 decimals.'
            : tooMuch
              ? 'More than your balance. Get test USDC below, or bet less.'
              : 'Paid from your smart account. You sign, the relayer pays the gas.'}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-(--radius-control) border border-line bg-line text-sm">
        <div className="bg-sunken p-3">
          <dt className="text-muted">If {sideName} wins</dt>
          <dd className="display mt-0.5 text-xl">{formatUsdc(payout)}</dd>
        </div>
        <div className="bg-sunken p-3">
          <dt className="text-muted">Payout</dt>
          <dd className="display mt-0.5 text-xl">{multiplier(payout, amount ?? 0n).toFixed(2)}×</dd>
        </div>
      </dl>
      <p className="-mt-3 text-xs text-muted">
        Winners split the losing side's pool, minus a 2% fee. Odds move as others bet, so the final payout can differ.
      </p>

      {tooMuch && (
        <button type="button" className="btn" disabled={faucet.busy} onClick={() => account && faucet.run(faucetCall(account), 'Added 1,000 test USDC.')}>
          {faucet.busy ? <Spinner /> : <Droplets className="size-4" aria-hidden />} Get 1,000 test USDC
        </button>
      )}

      <button type="submit" className={clsx('btn min-h-13 text-base', side === Outcome.Yes ? 'bg-yes border-yes text-white hover:bg-yes/90' : 'bg-no border-no text-white hover:bg-no/90')} disabled={bet.busy || tooMuch || invalid}>
        {bet.busy ? <Spinner className="size-5" /> : <Zap className="size-5" aria-hidden />}
        {bet.step === 'signing' ? 'Sign to confirm…' : bet.step === 'relaying' ? 'Placing bet…' : amount ? `Bet ${formatUsdc(amount)} USDC on ${sideName}` : 'Enter an amount'}
      </button>
      <p className="-mt-3 text-center text-xs text-muted">No gas fee. Approval and bet go out as one transaction.</p>
    </form>
  );
}
