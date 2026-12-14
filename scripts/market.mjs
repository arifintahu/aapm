// Create, resolve and list markets on the local chain as the market owner (Anvil account #0).
//
//   pnpm market list
//   pnpm market create "Will it rain tomorrow?" 2d     # duration: Ns | Nm | Nh | Nd
//   pnpm market resolve 0 yes                          # after the market has ended (see pnpm chain:skip)
import { formatUnits } from 'viem';
import { Outcome, predictionMarketAbi, USDC_DECIMALS } from '@aapm/contracts';
import { assertLocalChain, deployer, fail, localDeployment, publicClient } from './lib.mjs';

const USAGE = 'Usage: pnpm market <list | create "<question>" <duration> | resolve <id> <yes|no>>';
const [command, ...args] = process.argv.slice(2);

await assertLocalChain('manage markets');
const { predictionMarket: address } = await localDeployment();
const market = { address, abi: predictionMarketAbi };

async function send(functionName, fnArgs) {
  const { request } = await publicClient.simulateContract({ ...market, account: deployer.account, functionName, args: fnArgs });
  const hash = await deployer.writeContract(request);
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

function parseDuration(value) {
  const m = value?.match(/^(\d+)([smhd]?)$/);
  if (!m) fail(`Bad duration "${value}". ${USAGE}`);
  return BigInt(Number(m[1]) * { '': 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2]]);
}

if (command === 'list') {
  const count = await publicClient.readContract({ ...market, functionName: 'eventCounter' });
  const { timestamp: now } = await publicClient.getBlock();
  for (let id = 0n; id < count; id++) {
    const e = await publicClient.readContract({ ...market, functionName: 'getEvent', args: [id] });
    const state = e.status === 1 ? `resolved ${e.result === Outcome.Yes ? 'YES' : 'NO'}` : e.endTime > now ? 'open' : 'ended, awaiting resolution';
    console.log(`#${id}  ${e.question}\n     ${state} · pool ${formatUnits(e.totalPool, USDC_DECIMALS)} mUSDC · ends ${new Date(Number(e.endTime) * 1000).toISOString()}`);
  }
  if (count === 0n) console.log('No markets yet.');
} else if (command === 'create') {
  const [question, duration] = args;
  if (!question) fail(USAGE);
  const id = await publicClient.readContract({ ...market, functionName: 'eventCounter' });
  await send('createEvent', [question, parseDuration(duration ?? '7d')]);
  console.log(`Created market #${id}: ${question}`);
} else if (command === 'resolve') {
  const [id, side] = args;
  const result = { yes: Outcome.Yes, no: Outcome.No }[side?.toLowerCase()];
  if (!/^\d+$/.test(id ?? '') || !result) fail(USAGE);
  const e = await publicClient.readContract({ ...market, functionName: 'getEvent', args: [BigInt(id)] });
  const { timestamp: now } = await publicClient.getBlock();
  if (e.endTime > now) {
    fail(`Market #${id} is still open for ${Number(e.endTime - now)}s. Skip ahead first: pnpm chain:skip ${Number(e.endTime - now)}`);
  }
  await send('resolveEvent', [BigInt(id), result]);
  console.log(`Resolved market #${id} as ${side.toUpperCase()}. Winners can claim in the app.`);
} else {
  fail(USAGE);
}
