import { describe, expect, it } from 'vitest';
import { encodeFunctionData, type Address } from 'viem';
import { mockUsdcAbi, predictionMarketAbi, smartAccountAbi } from '@aapm/contracts';
import { checkCalls, MAX_CALLS, type Call } from '../relayer/policy.js';

const ctx = {
  account: '0x1111111111111111111111111111111111111111',
  mockUSDC: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
  predictionMarket: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512',
} as const satisfies Record<string, Address>;
const stranger: Address = '0x2222222222222222222222222222222222222222';

const usdc = (data: `0x${string}`): Call => ({ to: ctx.mockUSDC, data, value: 0n });
const market = (data: `0x${string}`): Call => ({ to: ctx.predictionMarket, data, value: 0n });

const approve = (spender: Address) =>
  usdc(encodeFunctionData({ abi: mockUsdcAbi, functionName: 'approve', args: [spender, 100n] }));
const faucetTo = (to: Address) => usdc(encodeFunctionData({ abi: mockUsdcAbi, functionName: 'faucetTo', args: [to] }));
const placeBet = market(encodeFunctionData({ abi: predictionMarketAbi, functionName: 'placeBet', args: [0n, 1, 100n] }));
const claim = market(encodeFunctionData({ abi: predictionMarketAbi, functionName: 'claimWinnings', args: [0n] }));
const voidEvent = market(encodeFunctionData({ abi: predictionMarketAbi, functionName: 'voidEvent', args: [0n] }));

describe('checkCalls', () => {
  it('sponsors the app flows: approve + bet, faucet, claim, void an abandoned event', () => {
    expect(checkCalls([approve(ctx.predictionMarket), placeBet], ctx)).toEqual({ ok: true });
    expect(checkCalls([faucetTo(ctx.account)], ctx)).toEqual({ ok: true });
    expect(checkCalls([claim], ctx)).toEqual({ ok: true });
    expect(checkCalls([voidEvent], ctx)).toEqual({ ok: true });
  });

  it('accepts addresses in any case', () => {
    const lower = { ...placeBet, to: ctx.predictionMarket.toLowerCase() as Address };
    expect(checkCalls([lower], ctx).ok).toBe(true);
  });

  it('rejects an approval for anyone but the market', () => {
    expect(checkCalls([approve(stranger)], ctx)).toEqual({
      ok: false,
      reason: 'Call 1: approve is only sponsored for the prediction market.',
    });
  });

  it('rejects token transfers', () => {
    const transfer = usdc(encodeFunctionData({ abi: mockUsdcAbi, functionName: 'transfer', args: [stranger, 1n] }));
    expect(checkCalls([transfer], ctx).ok).toBe(false);
  });

  it('rejects the faucet paying a third party', () => {
    expect(checkCalls([faucetTo(stranger)], ctx).ok).toBe(false);
  });

  it('rejects owner-only market functions', () => {
    const create = market(
      encodeFunctionData({ abi: predictionMarketAbi, functionName: 'createEvent', args: ['q', 60n] }),
    );
    expect(checkCalls([create], ctx).ok).toBe(false);
    const cancel = market(encodeFunctionData({ abi: predictionMarketAbi, functionName: 'cancelEvent', args: [0n] }));
    expect(checkCalls([cancel], ctx).ok).toBe(false);
  });

  it('rejects unknown contracts, native value, garbage calldata and oversized batches', () => {
    const other: Call = {
      to: stranger,
      data: encodeFunctionData({ abi: smartAccountAbi, functionName: 'nonce' }),
      value: 0n,
    };
    expect(checkCalls([other], ctx).ok).toBe(false);
    expect(checkCalls([{ ...placeBet, value: 1n }], ctx).ok).toBe(false);
    expect(checkCalls([market('0xdeadbeef')], ctx).ok).toBe(false);
    expect(checkCalls(Array(MAX_CALLS + 1).fill(claim), ctx).ok).toBe(false);
    expect(checkCalls([], ctx).ok).toBe(false);
  });
});
