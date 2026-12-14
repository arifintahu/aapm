import 'dotenv/config';
import { getAddress, isHex, type Address, type Hex } from 'viem';
import { getDeployment, LOCAL_DEPLOYMENT } from '@aapm/contracts';

/** Anvil account #1: the local relayer. Publicly known test key, accepted on chain 31337 only. */
const ANVIL_RELAYER_KEY: Hex = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d';

const chainId = Number.parseInt(process.env.CHAIN_ID ?? '31337', 10);
const isLocal = chainId === 31337;
// Committed deployment record for the chain (testnets), else the deterministic Anvil addresses; env vars override.
const deployment = getDeployment(chainId) ?? (isLocal ? LOCAL_DEPLOYMENT : undefined);

function address(envName: string, fallback: string | undefined): Address {
  const value = process.env[envName] || fallback;
  if (!value) throw new Error(`${envName} is not set and there is no deployment record for chain ${chainId}.`);
  return getAddress(value);
}

function relayerKey(): Hex {
  const key = process.env.RELAYER_PRIVATE_KEY || (isLocal ? ANVIL_RELAYER_KEY : undefined);
  if (!key || !isHex(key) || key.length !== 66) {
    throw new Error('RELAYER_PRIVATE_KEY must be a 32-byte hex private key (it pays gas for every user).');
  }
  return key;
}

export const config = {
  port: Number.parseInt(process.env.PORT ?? '3001', 10),
  host: process.env.HOST ?? '0.0.0.0',
  isDev: process.env.NODE_ENV !== 'production',

  rpcUrl: process.env.RPC_URL ?? 'http://127.0.0.1:8545',
  chainId,
  relayerKey: relayerKey(),

  contracts: {
    mockUSDC: address('MOCK_USDC_ADDRESS', deployment?.mockUSDC),
    predictionMarket: address('PREDICTION_MARKET_ADDRESS', deployment?.predictionMarket),
    smartAccountFactory: address('SMART_ACCOUNT_FACTORY_ADDRESS', deployment?.smartAccountFactory),
  },

  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000').split(',').map((o) => o.trim()),
  rateLimit: {
    max: Number.parseInt(process.env.RATE_LIMIT_MAX ?? '60', 10),
    timeWindow: Number.parseInt(process.env.RATE_LIMIT_WINDOW_MS ?? '60000', 10),
  },
} as const;

export type Config = typeof config;
