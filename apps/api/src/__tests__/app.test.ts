import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Address } from 'viem';
import { buildApp } from '../app.js';
import { RelayError } from '../relayer/errors.js';
import type { Relayer } from '../relayer/relayer.js';

const owner: Address = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const account: Address = '0x1111111111111111111111111111111111111111';
const signature = `0x${'ab'.repeat(65)}`;
const call = { to: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512', data: '0x12345678' };

function fakeRelayer(): Relayer {
  return {
    gasPayer: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
    getAccount: vi.fn(),
    ensureAccount: vi.fn(async () => ({ owner, address: account, deployed: true, nonce: 3n })),
    relay: vi.fn(async () => ({ txHash: `0x${'cd'.repeat(32)}` as const, account })),
  };
}

describe('API routes', () => {
  let app: FastifyInstance;
  let relayer: Relayer;

  beforeEach(async () => {
    relayer = fakeRelayer();
    app = await buildApp({ relayer, chainId: 31337, corsOrigins: ['http://localhost:3000'], rateLimit: { max: 1000, timeWindow: 60_000 } });
  });
  afterEach(() => app.close());

  it('GET /health reports the chain and gas payer', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', chainId: 31337, gasPayer: relayer.gasPayer });
  });

  it('POST /accounts returns the (deployed) account with the nonce as a string', async () => {
    const res = await app.inject({ method: 'POST', url: '/accounts', payload: { owner: owner.toLowerCase() } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ owner, address: account, deployed: true, nonce: '3' });
    expect(relayer.ensureAccount).toHaveBeenCalledWith(owner); // checksummed
  });

  it('POST /accounts rejects a bad address', async () => {
    const res = await app.inject({ method: 'POST', url: '/accounts', payload: { owner: '0x123' } });
    expect(res.statusCode).toBe(400);
  });

  it('POST /relay forwards parsed calls and returns the tx hash', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/relay',
      payload: { owner, calls: [call, { ...call, value: '0' }], signature },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ txHash: `0x${'cd'.repeat(32)}`, account });
    expect(relayer.relay).toHaveBeenCalledWith(
      owner,
      [
        { to: call.to, data: call.data, value: 0n },
        { to: call.to, data: call.data, value: 0n },
      ],
      signature,
    );
  });

  it('POST /relay validates the body', async () => {
    const bad = [
      { owner, calls: [], signature },
      { owner, calls: [call], signature: '0x1234' },
      { owner, calls: [{ ...call, value: '-1' }], signature },
    ];
    for (const payload of bad) {
      const res = await app.inject({ method: 'POST', url: '/relay', payload });
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect(relayer.relay).not.toHaveBeenCalled();
  });

  it('maps relayer errors to their status and message, and hides unexpected ones', async () => {
    vi.mocked(relayer.relay).mockRejectedValueOnce(new RelayError(403, 'Call 1: not sponsored.'));
    let res = await app.inject({ method: 'POST', url: '/relay', payload: { owner, calls: [call], signature } });
    expect(res.statusCode).toBe(403);
    expect(res.json().message).toBe('Call 1: not sponsored.');

    vi.mocked(relayer.relay).mockRejectedValueOnce(new Error('rpc down: secret detail'));
    res = await app.inject({ method: 'POST', url: '/relay', payload: { owner, calls: [call], signature } });
    expect(res.statusCode).toBe(500);
    expect(res.json().message).not.toContain('secret');
  });
});
