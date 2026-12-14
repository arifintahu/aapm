// Advances the local Anvil clock so markets end and can be resolved. Local chain only.
//   pnpm chain:skip        # 1 day
//   pnpm chain:skip 2h
import { assertLocalChain, fail, testClient } from './lib.mjs';

const arg = process.argv[2] ?? '1d';
const m = arg.match(/^(\d+)([smhd]?)$/);
if (!m) fail('Usage: pnpm chain:skip <seconds | Nm | Nh | Nd>');
const seconds = Number(m[1]) * { '': 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2]];

await assertLocalChain('change time');
await testClient.increaseTime({ seconds });
await testClient.mine({ blocks: 1 });
console.log(`Advanced the local chain by ${seconds}s. Markets can be resolved for 7 days after they end (pnpm market resolve <id> <yes|no>); after that anyone can void them.`);
