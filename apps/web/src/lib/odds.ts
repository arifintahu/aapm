import { EventStatus, Outcome } from '@aapm/contracts';

/** `PredictionMarket.PLATFORM_FEE` / `BASIS_POINTS`: 2% of the losing pool. */
export const FEE_BPS = 200n;
export const BPS = 10_000n;

export interface Pools {
  totalYesBets: bigint;
  totalNoBets: bigint;
}

export interface UserBet {
  prediction: number;
  amount: bigint;
  claimed: boolean;
}

/** Share of the pool on YES, 0-100, or undefined while nobody has bet. */
export function yesPercent({ totalYesBets, totalNoBets }: Pools): number | undefined {
  const total = totalYesBets + totalNoBets;
  if (total === 0n) return undefined;
  return Number((totalYesBets * 10_000n) / total) / 100;
}

/**
 * What a bet of `amount` on `side` pays if it wins, with the bet added to the pool.
 * Mirrors `PredictionMarket.calculatePotentialWinnings`: a side with no opposing bets only returns the stake.
 */
export function potentialPayout(pools: Pools, side: Outcome, amount: bigint): bigint {
  const yes = pools.totalYesBets + (side === Outcome.Yes ? amount : 0n);
  const no = pools.totalNoBets + (side === Outcome.No ? amount : 0n);
  const winning = side === Outcome.Yes ? yes : no;
  const losing = side === Outcome.Yes ? no : yes;
  if (winning === 0n || losing === 0n) return amount;
  const distribution = losing - (losing * FEE_BPS) / BPS;
  return amount + (amount * distribution) / winning;
}

/** Payout per 1 staked, e.g. 1.62 (×100 precision). */
export function multiplier(payout: bigint, amount: bigint): number {
  if (amount === 0n) return 1;
  return Number((payout * 100n) / amount) / 100;
}

export interface Settled extends Pools {
  status: number;
  result: number;
}

/**
 * Whether every stake comes back instead of a payout: the market was cancelled or voided, or it resolved with
 * nobody on the winning side. Mirrors the `refund` branch of `PredictionMarket.claimWinnings`.
 */
export function isRefund(m: Settled): boolean {
  if (m.status === EventStatus.Cancelled) return true;
  if (m.status !== EventStatus.Resolved) return false;
  return (m.result === Outcome.Yes ? m.totalYesBets : m.totalNoBets) === 0n;
}

/**
 * What the account can claim now. Mirrors `PredictionMarket.claimWinnings`: refunds return every unclaimed stake;
 * otherwise each unclaimed winning bet gets its stake + its share of the losing pool after the fee (rounded down
 * per bet). Zero while the market is still active.
 */
export function claimable(m: Settled, bets: readonly UserBet[]): bigint {
  if (m.status === EventStatus.Active) return 0n;
  const refund = isRefund(m);
  const winning = m.result === Outcome.Yes ? m.totalYesBets : m.totalNoBets;
  const losing = m.result === Outcome.Yes ? m.totalNoBets : m.totalYesBets;
  const distribution = losing - (losing * FEE_BPS) / BPS;
  let total = 0n;
  for (const bet of bets) {
    if (bet.claimed) continue;
    if (refund) total += bet.amount;
    else if (bet.prediction === m.result) total += bet.amount + (bet.amount * distribution) / winning;
  }
  return total;
}
