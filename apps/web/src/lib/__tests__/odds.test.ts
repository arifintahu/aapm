import { describe, expect, it } from 'vitest';
import { EventStatus, Outcome } from '@aapm/contracts';
import { claimable, isRefund, multiplier, potentialPayout, yesPercent } from '../odds';

const U = 1_000_000n;

describe('yesPercent', () => {
  it('is the YES share of the pool, undefined while empty', () => {
    expect(yesPercent({ totalYesBets: 0n, totalNoBets: 0n })).toBeUndefined();
    expect(yesPercent({ totalYesBets: 1250n * U, totalNoBets: 830n * U })).toBe(60.09);
    expect(yesPercent({ totalYesBets: 0n, totalNoBets: 5n })).toBe(0);
  });
});

describe('potentialPayout (mirrors calculatePotentialWinnings)', () => {
  it('only returns the stake when nobody is on the other side', () => {
    expect(potentialPayout({ totalYesBets: 0n, totalNoBets: 0n }, Outcome.Yes, 100n * U)).toBe(100n * U);
    expect(potentialPayout({ totalYesBets: 100n * U, totalNoBets: 0n }, Outcome.Yes, 50n * U)).toBe(50n * U);
  });

  it('adds the bet to its side, then pays a share of the losing pool minus 2%', () => {
    // 100 on YES already; 100 on NO wins 100 + 100 * 98 / 100 = 198.
    expect(potentialPayout({ totalYesBets: 100n * U, totalNoBets: 0n }, Outcome.No, 100n * U)).toBe(198n * U);
    // 300 YES / 100 NO; 100 more on YES: 100 + 100 * 98 / 400 = 124.5
    expect(potentialPayout({ totalYesBets: 300n * U, totalNoBets: 100n * U }, Outcome.Yes, 100n * U)).toBe(124_500_000n);
  });

  it('expresses payouts as a multiplier', () => {
    expect(multiplier(198n * U, 100n * U)).toBe(1.98);
    expect(multiplier(0n, 0n)).toBe(1);
  });
});

describe('claimable (mirrors claimWinnings)', () => {
  const pools = { totalYesBets: 200n * U, totalNoBets: 100n * U };
  const resolved = (result: number) => ({ ...pools, status: EventStatus.Resolved, result });

  it('sums unclaimed winning bets', () => {
    const bets = [
      { prediction: Outcome.Yes, amount: 50n * U, claimed: false },
      { prediction: Outcome.Yes, amount: 150n * U, claimed: false },
      { prediction: Outcome.No, amount: 10n * U, claimed: false },
    ];
    // Each YES bet gets stake + stake * 98 / 200.
    expect(claimable(resolved(Outcome.Yes), bets)).toBe(50n * U + 24_500_000n + 150n * U + 73_500_000n);
  });

  it('is zero for losers and for already-claimed bets', () => {
    expect(claimable(resolved(Outcome.No), [{ prediction: Outcome.Yes, amount: U, claimed: false }])).toBe(0n);
    expect(claimable(resolved(Outcome.Yes), [{ prediction: Outcome.Yes, amount: U, claimed: true }])).toBe(0n);
  });

  it('is zero while the market is active', () => {
    const active = { ...pools, status: EventStatus.Active, result: Outcome.None };
    expect(claimable(active, [{ prediction: Outcome.Yes, amount: U, claimed: false }])).toBe(0n);
  });

  it('refunds every unclaimed stake when cancelled or voided', () => {
    const cancelled = { ...pools, status: EventStatus.Cancelled, result: Outcome.None };
    const bets = [
      { prediction: Outcome.Yes, amount: 30n * U, claimed: false },
      { prediction: Outcome.No, amount: 20n * U, claimed: false },
      { prediction: Outcome.No, amount: 5n * U, claimed: true },
    ];
    expect(isRefund(cancelled)).toBe(true);
    expect(claimable(cancelled, bets)).toBe(50n * U);
  });

  it('refunds losers when nobody was on the winning side', () => {
    const noWinners = { totalYesBets: 0n, totalNoBets: 100n * U, status: EventStatus.Resolved, result: Outcome.Yes };
    expect(isRefund(noWinners)).toBe(true);
    expect(claimable(noWinners, [{ prediction: Outcome.No, amount: 40n * U, claimed: false }])).toBe(40n * U);
    expect(isRefund(resolved(Outcome.Yes))).toBe(false);
  });
});
