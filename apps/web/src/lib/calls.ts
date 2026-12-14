import { encodeFunctionData, type Address, type Hex } from 'viem';
import type { Outcome } from '@aapm/contracts';
import { market, usdc } from './contracts';

export interface Call {
  to: Address;
  data: Hex;
  value: bigint;
}

/** Approve exactly the stake, then bet: one signature, one sponsored transaction. */
export function betCalls(eventId: bigint, side: Outcome, amount: bigint): Call[] {
  return [
    {
      to: usdc.address,
      data: encodeFunctionData({ abi: usdc.abi, functionName: 'approve', args: [market.address, amount] }),
      value: 0n,
    },
    {
      to: market.address,
      data: encodeFunctionData({ abi: market.abi, functionName: 'placeBet', args: [eventId, side, amount] }),
      value: 0n,
    },
  ];
}

export function faucetCall(account: Address): Call[] {
  return [{ to: usdc.address, data: encodeFunctionData({ abi: usdc.abi, functionName: 'faucetTo', args: [account] }), value: 0n }];
}

/** Anyone can void a market its owner did not resolve within the window; stakes then become refundable. */
export function voidCall(eventId: bigint): Call[] {
  return [{ to: market.address, data: encodeFunctionData({ abi: market.abi, functionName: 'voidEvent', args: [eventId] }), value: 0n }];
}

export function claimCall(eventId: bigint): Call[] {
  return [
    { to: market.address, data: encodeFunctionData({ abi: market.abi, functionName: 'claimWinnings', args: [eventId] }), value: 0n },
  ];
}
