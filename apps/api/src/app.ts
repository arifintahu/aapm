import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { Type, type Static } from '@sinclair/typebox';
import { getAddress, type Address, type Hex } from 'viem';
import type { Relayer } from './relayer/relayer.js';
import { RelayError } from './relayer/errors.js';
import { MAX_CALLS } from './relayer/policy.js';

const AddressSchema = Type.String({ pattern: '^0x[0-9a-fA-F]{40}$', description: 'EVM address' });
const HexSchema = Type.String({ pattern: '^0x([0-9a-fA-F]{2})*$', description: 'Hex bytes' });

const AccountBody = Type.Object({ owner: AddressSchema }, { additionalProperties: false });
const RelayBody = Type.Object(
  {
    owner: AddressSchema,
    calls: Type.Array(
      Type.Object(
        {
          to: AddressSchema,
          data: HexSchema,
          value: Type.Optional(Type.String({ pattern: '^[0-9]+$', description: 'Wei, decimal string' })),
        },
        { additionalProperties: false },
      ),
      { minItems: 1, maxItems: MAX_CALLS },
    ),
    signature: Type.String({ pattern: '^0x[0-9a-fA-F]{130}$', description: '65-byte signature' }),
  },
  { additionalProperties: false },
);

export interface AppOptions {
  relayer: Relayer;
  chainId: number;
  corsOrigins: string[];
  rateLimit: { max: number; timeWindow: number };
  logger?: FastifyServerOptions['logger'];
}

/** Routes take the relayer as a dependency, so tests run them against a fake without a chain. */
export async function buildApp(opts: AppOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: opts.logger ?? false });

  await app.register(cors, { origin: opts.corsOrigins, methods: ['GET', 'POST', 'OPTIONS'] });
  await app.register(rateLimit, {
    max: opts.rateLimit.max,
    timeWindow: opts.rateLimit.timeWindow,
    errorResponseBuilder: (_req, ctx) => ({
      statusCode: 429,
      error: 'Too Many Requests',
      message: `Too many requests. Try again in ${Math.ceil(ctx.ttl / 1000)}s.`,
    }),
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof RelayError) {
      return reply.status(err.statusCode).send({ statusCode: err.statusCode, message: err.message });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) {
      return reply.status(status).send({ statusCode: status, message: (err as Error).message });
    }
    req.log.error(err);
    return reply.status(500).send({ statusCode: 500, message: 'Relayer error. Try again in a moment.' });
  });

  app.get('/health', async () => ({ status: 'ok', chainId: opts.chainId, gasPayer: opts.relayer.gasPayer }));

  /** The owner's smart account. Deploys it (sponsored) on first sign-in. */
  app.post<{ Body: Static<typeof AccountBody> }>('/accounts', { schema: { body: AccountBody } }, async (req) => {
    const info = await opts.relayer.ensureAccount(getAddress(req.body.owner));
    return { owner: info.owner, address: info.address, deployed: info.deployed, nonce: info.nonce.toString() };
  });

  /** Submits an owner-signed batch from the owner's smart account, paying the gas. */
  app.post<{ Body: Static<typeof RelayBody> }>('/relay', { schema: { body: RelayBody } }, async (req) => {
    const calls = req.body.calls.map((c) => ({
      to: getAddress(c.to) as Address,
      data: c.data as Hex,
      value: BigInt(c.value ?? '0'),
    }));
    return opts.relayer.relay(getAddress(req.body.owner), calls, req.body.signature as Hex);
  });

  return app;
}
