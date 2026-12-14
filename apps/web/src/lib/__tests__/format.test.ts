import { describe, expect, it } from 'vitest';
import { formatUsdc, formatUsdcCompact, parseUsdc, shortAddress, timeLeft } from '../format';

describe('parseUsdc', () => {
  it('parses decimal strings exactly into 6-decimal units', () => {
    expect(parseUsdc('1')).toBe(1_000_000n);
    expect(parseUsdc('0.000001')).toBe(1n);
    expect(parseUsdc('1,250.5')).toBe(1_250_500_000n);
    expect(parseUsdc(' 12. ')).toBe(12_000_000n);
    expect(parseUsdc('.5')).toBe(500_000n);
  });

  it('rejects zero, negatives, junk and too many decimals', () => {
    for (const bad of ['', '.', '0', '0.0', '-1', 'abc', '1e3', '1.0000001', '1.2.3']) {
      expect(parseUsdc(bad), bad).toBeUndefined();
    }
  });
});

describe('formatting', () => {
  it('formats amounts', () => {
    expect(formatUsdc(1_250_500_000n)).toBe('1,250.50');
    expect(formatUsdc(0n)).toBe('0.00');
    expect(formatUsdcCompact(950_000_000n)).toBe('950.00');
    expect(formatUsdcCompact(5_500_000_000n)).toBe('5.5K');
  });

  it('shortens addresses', () => {
    expect(shortAddress('0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266')).toBe('0xf39F…2266');
  });

  it('describes time left on the chain clock', () => {
    expect(timeLeft(100n, 100n)).toBeUndefined();
    expect(timeLeft(100n, 200n)).toBeUndefined();
    expect(timeLeft(30n, 0n)).toBe('1m');
    expect(timeLeft(BigInt(2 * 3600 + 5 * 60), 0n)).toBe('2h 05m');
    expect(timeLeft(BigInt(3 * 86400 + 4 * 3600 + 59), 0n)).toBe('3d 4h');
  });
});
