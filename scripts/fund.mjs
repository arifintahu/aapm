// Gives a local address ETH and test mUSDC. Handy for a smart account (the app's faucet gives 1,000 mUSDC at a
// time) or for your own wallet. Local chain only.
//
//   pnpm chain:fund <address>                 # 10,000 mUSDC
//   pnpm chain:fund <address> --usdc 500 --eth 1
import { isAddress, parseUnits } from 'viem';
import { mockUsdcAbi, USDC_DECIMALS } from '@aapm/contracts';
import { assertLocalChain, deployer, fail, localDeployment, publicClient, testClient } from './lib.mjs';

const [target, ...rest] = process.argv.slice(2);
const flags = {};
for (let i = 0; i < rest.length; i += 2) flags[rest[i]?.replace(/^--/, '')] = rest[i + 1];
const usage = 'Usage: pnpm chain:fund <address> [--usdc <amount>] [--eth <amount>]';
if (!isAddress(target ?? '')) fail(target ? `"${target}" is not an address. ${usage}` : usage);

const amount = (value, decimals, name) => {
  if (!/^\d+(\.\d+)?$/.test(value)) fail(`--${name} must be a non-negative number, got "${value}".`);
  return parseUnits(value, decimals);
};
const usdc = amount(flags.usdc ?? '10000', USDC_DECIMALS, 'usdc');
const eth = flags.eth === undefined ? undefined : amount(flags.eth, 18, 'eth');

await assertLocalChain('fund accounts');
const { mockUSDC } = await localDeployment();

if (eth !== undefined) {
  await testClient.setBalance({ address: target, value: eth });
  console.log(`Set ETH balance of ${target} to ${flags.eth} ETH.`);
}
if (usdc > 0n) {
  const hash = await deployer.writeContract({ address: mockUSDC, abi: mockUsdcAbi, functionName: 'mint', args: [target, usdc] });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') fail(`mint transaction ${hash} failed`);
  console.log(`Minted ${flags.usdc ?? '10000'} mUSDC to ${target}.`);
}
