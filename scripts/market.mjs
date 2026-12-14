// Create, resolve and list markets on the local chain as the market owner (Anvil account #0).
//
//   pnpm market list
//   pnpm market create "Will it rain tomorrow?" 2d     # duration: Ns | Nm | Nh | Nd
//   pnpm market resolve 0 yes                          # after the market has ended (see pnpm chain:skip)
//   pnpm market cancel 0                               # before resolution; every stake becomes refundable
import { formatUnits } from 'viem';
import { EventStatus, Outcome, predictionMarketAbi, RESOLUTION_WINDOW, USDC_DECIMALS } from '@aapm/contracts';
import { assertLocalChain, deployer, fail, localDeployment, publicClient } from './lib.mjs';

const USAGE = 'Usage: pnpm market <list | create "<question>" <duration> | resolve <id> <yes|no> | cancel <id>>';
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
    const state =
      e.status === EventStatus.Resolved
        ? `resolved ${e.result === Outcome.Yes ? 'YES' : 'NO'}`
        : e.status === EventStatus.Cancelled
          ? 'cancelled, stakes refundable'
          : e.endTime > now
            ? 'open'
            : e.endTime + RESOLUTION_WINDOW > now
              ? 'ended, awaiting resolution'
              : 'resolution window missed, anyone can void it'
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
  const winningPool = result === Outcome.Yes ? e.totalYesBets : e.totalNoBets;
  console.log(
    winningPool === 0n
      ? `Resolved market #${id} as ${side.toUpperCase()}. Nobody bet on it, so every stake is refunded in the app.`
      : `Resolved market #${id} as ${side.toUpperCase()}. Winners can claim in the app.`,
  );
} else if (command === 'cancel') {
  const [id] = args;
  if (!/^\d+$/.test(id ?? '')) fail(USAGE);
  await send('cancelEvent', [BigInt(id)]);
  console.log(`Cancelled market #${id}. Bettors can claim their stakes back in the app.`);
} else {
  fail(USAGE);
}
