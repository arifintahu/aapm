import { describe, expect, it } from 'vitest';
import { errorMessage } from '../errors';

describe('errorMessage', () => {
  it('maps cancellations and network failures to plain language', () => {
    expect(errorMessage(new Error('User rejected the request.'))).toBe('Cancelled.');
    expect(errorMessage(new TypeError('Failed to fetch'))).toMatch(/Cannot reach the relayer/);
  });

  it('keeps other messages and handles non-errors', () => {
    expect(errorMessage(new Error('Event has ended'))).toBe('Event has ended');
    expect(errorMessage('plain')).toBe('plain');
    expect(errorMessage(42)).toBe('Something went wrong. Try again.');
  });
});
