import { decodeFunctionData, isAddressEqual, type Address, type Hex } from 'viem';
import { mockUsdcAbi, predictionMarketAbi } from '@aapm/contracts';

export interface Call {
  to: Address;
  data: Hex;
  value: bigint;
}

export interface PolicyContext {
  /** The smart account the calls run from. */
  account: Address;
  mockUSDC: Address;
  predictionMarket: Address;
}

export type PolicyResult = { ok: true } | { ok: false; reason: string };

export const MAX_CALLS = 4;

/**
 * Which calls the relayer pays gas for. Only the app's own flows qualify, so the sponsor wallet cannot be used to
 * run arbitrary transactions: approve the market, claim from the faucet into the account, bet, claim winnings or
 * refunds, and void an event its owner left unresolved.
 */
export function checkCalls(calls: readonly Call[], ctx: PolicyContext): PolicyResult {
  if (calls.length === 0) return { ok: false, reason: 'No calls to relay.' };
  if (calls.length > MAX_CALLS) return { ok: false, reason: `At most ${MAX_CALLS} calls per transaction.` };

  for (const [i, call] of calls.entries()) {
    const result = checkCall(call, ctx);
    if (!result.ok) return { ok: false, reason: `Call ${i + 1}: ${result.reason}` };
  }
  return { ok: true };
}

function checkCall(call: Call, ctx: PolicyContext): PolicyResult {
  if (call.value !== 0n) return { ok: false, reason: 'sending native currency is not sponsored.' };

  if (isAddressEqual(call.to, ctx.mockUSDC)) {
    const fn = decode(mockUsdcAbi, call.data);
    if (fn?.functionName === 'approve') {
      const [spender] = fn.args as readonly [Address, bigint];
      return isAddressEqual(spender, ctx.predictionMarket)
        ? { ok: true }
        : { ok: false, reason: 'approve is only sponsored for the prediction market.' };
    }
    if (fn?.functionName === 'faucetTo') {
      const [to] = fn.args as readonly [Address];
      return isAddressEqual(to, ctx.account)
        ? { ok: true }
        : { ok: false, reason: 'the faucet can only pay into your own account.' };
    }
    return { ok: false, reason: 'this token function is not sponsored.' };
  }

  if (isAddressEqual(call.to, ctx.predictionMarket)) {
    const fn = decode(predictionMarketAbi, call.data);
    if (fn?.functionName === 'placeBet' || fn?.functionName === 'claimWinnings' || fn?.functionName === 'voidEvent') {
      return { ok: true };
    }
    return { ok: false, reason: 'this market function is not sponsored.' };
  }

  return { ok: false, reason: `${call.to} is not a sponsored contract.` };
}

function decode<const TAbi extends typeof mockUsdcAbi | typeof predictionMarketAbi>(abi: TAbi, data: Hex) {
  try {
    return decodeFunctionData({ abi, data });
  } catch {
    return undefined;
  }
}
