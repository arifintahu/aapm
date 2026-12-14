import { useQuery } from '@tanstack/react-query';
import type { Address } from 'viem';
import { EventStatus, RESOLUTION_WINDOW } from '@aapm/contracts';
import { publicClient } from '@/lib/chain';
import { market, usdc } from '@/lib/contracts';
import type { UserBet } from '@/lib/odds';

export interface Market {
  id: bigint;
  question: string;
  endTime: bigint;
  status: number;
  result: number;
  totalYesBets: bigint;
  totalNoBets: bigint;
  totalPool: bigint;
}

export type Phase = 'open' | 'awaiting' | 'voidable' | 'resolved' | 'cancelled';

/**
 * Open until endTime on the chain clock, then awaiting the owner's resolution. If the owner misses the resolution
 * window, anyone can void the market and everyone gets their stake back.
 */
export function phaseOf(m: Market, now: bigint): Phase {
  if (m.status === EventStatus.Resolved) return 'resolved';
  if (m.status === EventStatus.Cancelled) return 'cancelled';
  if (now < m.endTime) return 'open';
  return now < m.endTime + RESOLUTION_WINDOW ? 'awaiting' : 'voidable';
}

export function useMarkets() {
  return useQuery({
    queryKey: ['markets'],
    queryFn: async (): Promise<Market[]> => {
      const count = await publicClient.readContract({ ...market, functionName: 'eventCounter' });
      const ids = Array.from({ length: Number(count) }, (_, i) => BigInt(i));
      const events = await Promise.all(ids.map((id) => publicClient.readContract({ ...market, functionName: 'getEvent', args: [id] })));
      return events.map((e, i) => ({ id: ids[i]!, ...e }));
    },
  });
}

/** Latest block timestamp. Markets open and close on chain time (which `pnpm chain:skip` moves). */
export function useChainTime() {
  return useQuery({
    queryKey: ['chain-time'],
    queryFn: async () => (await publicClient.getBlock()).timestamp,
  });
}

export function useBalance(account: Address | undefined) {
  return useQuery({
    queryKey: ['balance', account],
    enabled: Boolean(account),
    queryFn: () => publicClient.readContract({ ...usdc, functionName: 'balanceOf', args: [account!] }),
  });
}

/** The account's bets, per market id. */
export function useMyBets(account: Address | undefined, marketCount: number | undefined) {
  return useQuery({
    queryKey: ['bets', account, marketCount],
    enabled: Boolean(account) && marketCount !== undefined,
    queryFn: async (): Promise<Map<bigint, UserBet[]>> => {
      const ids = Array.from({ length: marketCount ?? 0 }, (_, i) => BigInt(i));
      const all = await Promise.all(
        ids.map((id) => publicClient.readContract({ ...market, functionName: 'getUserEventBets', args: [id, account!] })),
      );
      return new Map(ids.map((id, i) => [id, all[i]!.map((b) => ({ prediction: b.prediction, amount: b.amount, claimed: b.claimed }))]));
    },
  });
}
