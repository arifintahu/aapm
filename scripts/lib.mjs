// Shared helpers for the local-chain scripts. Local Anvil chain (31337) only.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createPublicClient, createTestClient, createWalletClient, getAddress, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { foundry } from 'viem/chains';
import { LOCAL_DEPLOYMENT } from '@aapm/contracts';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rpc = process.env.RPC_URL ?? 'http://127.0.0.1:8545';
// Anvil account #0: deployer and market owner. Publicly known test key.
const DEPLOYER_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

const transport = http(rpc);
export const publicClient = createPublicClient({ chain: foundry, transport });
export const testClient = createTestClient({ chain: foundry, mode: 'anvil', transport });
export const deployer = createWalletClient({ chain: foundry, transport, account: privateKeyToAccount(DEPLOYER_KEY) });

export function fail(message) {
  console.error(message);
  process.exit(1);
}

/** Refuses to touch anything but the local Anvil chain. */
export async function assertLocalChain(action) {
  let chainId;
  try {
    chainId = await publicClient.getChainId();
  } catch {
    fail(`No chain at ${rpc}. Start it with \`pnpm local\` (or \`anvil\`).`);
  }
  if (chainId !== 31337) fail(`Refusing to ${action} on chain ${chainId}; this is for the local Anvil chain only.`);
}

/** Contract addresses: the local deployment record when its contracts are live, else the deterministic defaults. */
export async function localDeployment() {
  const record = join(root, 'packages/contracts/deployments/31337.json');
  if (existsSync(record)) {
    const recorded = JSON.parse(readFileSync(record, 'utf8'));
    const code = await publicClient.getCode({ address: getAddress(recorded.predictionMarket) });
    if (code && code !== '0x') return recorded;
  }
  const code = await publicClient.getCode({ address: LOCAL_DEPLOYMENT.predictionMarket });
  if (!code || code === '0x') fail('AAPM is not deployed on this chain. Run `pnpm local` first.');
  return LOCAL_DEPLOYMENT;
}
