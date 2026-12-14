import { formatUnits, parseUnits } from 'viem';
import { USDC_DECIMALS } from '@aapm/contracts';

const usd = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

/** 6-decimal token amount → "1,250.00". */
export function formatUsdc(amount: bigint): string {
  return usd.format(Number(formatUnits(amount, USDC_DECIMALS)));
}

/** 6-decimal token amount → "1.3K" for dense labels. */
export function formatUsdcCompact(amount: bigint): string {
  const value = Number(formatUnits(amount, USDC_DECIMALS));
  return value < 1000 ? usd.format(value) : compact.format(value);
}

/**
 * Parses what the user typed into 6-decimal units, without going through a float. Returns undefined for anything
 * that is not a positive amount with at most 6 decimals.
 */
export function parseUsdc(input: string): bigint | undefined {
  const value = input.trim().replace(/,/g, '');
  if (!/^\d*\.?\d*$/.test(value) || value === '' || value === '.') return undefined;
  const [, fraction = ''] = value.split('.');
  if (fraction.length > USDC_DECIMALS) return undefined;
  const units = parseUnits(value, USDC_DECIMALS);
  return units > 0n ? units : undefined;
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/** Seconds until `end` from chain time `now` → "3d 4h", "2h 05m", "12m", or undefined once it has passed. */
export function timeLeft(end: bigint, now: bigint): string | undefined {
  const s = Number(end - now);
  if (s <= 0) return undefined;
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${Math.max(m, 1)}m`;
}

export function formatDate(timestamp: bigint): string {
  return new Date(Number(timestamp) * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
