import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_URL } from '../chain';
import { ensureAccount } from '../relay';

const owner = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const account = '0x1111111111111111111111111111111111111111';

afterEach(() => vi.unstubAllGlobals());

describe('relayer requests', () => {
  it('returns the account the relayer reports', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ address: account }), { status: 200 })));
    await expect(ensureAccount(owner)).resolves.toBe(account);
  });

  it('names the relayer URL when it cannot be reached (down, wrong port, blocked by CORS)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    const err = await ensureAccount(owner).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe(
      `Cannot reach the relayer at ${API_URL}. Check that the API is running and that VITE_API_URL points to it.`,
    );
  });

  it('names the relayer URL when something else answers (a non-JSON error page)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Not Found</html>', { status: 404 })));
    await expect(ensureAccount(owner)).rejects.toThrow(`Relayer error (404) at ${API_URL}.`);
  });

  it('passes the relayer’s own message through', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ message: 'Too many requests. Try again in 30s.' }), { status: 429 })),
    );
    await expect(ensureAccount(owner)).rejects.toThrow('Too many requests. Try again in 30s.');
  });
});
