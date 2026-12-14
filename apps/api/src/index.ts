import { createPublicClient, createWalletClient, defineChain, formatEther, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { config } from './config.js';
import { buildApp } from './app.js';
import { ChainRelayer } from './relayer/relayer.js';

const chain = defineChain({
  id: config.chainId,
  name: `Chain ${config.chainId}`,
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [config.rpcUrl] } },
});

const transport = http(config.rpcUrl);
const publicClient = createPublicClient({ chain, transport });
const walletClient = createWalletClient({ chain, transport, account: privateKeyToAccount(config.relayerKey) });
const relayer = new ChainRelayer({ publicClient, walletClient, contracts: config.contracts });

const app = await buildApp({
  relayer,
  chainId: config.chainId,
  corsOrigins: config.corsOrigins,
  rateLimit: config.rateLimit,
  logger: {
    level: config.isDev ? 'debug' : 'info',
    transport: config.isDev ? { target: 'pino-pretty', options: { colorize: true } } : undefined,
  },
});

const rpcChainId = await publicClient.getChainId();
if (rpcChainId !== config.chainId) {
  app.log.fatal(`RPC_URL serves chain ${rpcChainId}, but CHAIN_ID is ${config.chainId}.`);
  process.exit(1);
}
const balance = await publicClient.getBalance({ address: relayer.gasPayer });
app.log.info({ gasPayer: relayer.gasPayer, balance: formatEther(balance), ...config.contracts }, 'Relayer ready');
if (balance === 0n) app.log.warn('The relayer wallet has no gas: fund it or every request will fail.');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ port: config.port, host: config.host });
