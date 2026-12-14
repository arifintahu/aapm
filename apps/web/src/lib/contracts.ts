import { getAddress, type Address } from 'viem';
import {
  getDeployment,
  LOCAL_DEPLOYMENT,
  mockUsdcAbi,
  predictionMarketAbi,
  smartAccountAbi,
  smartAccountFactoryAbi,
} from '@aapm/contracts';
import { CHAIN_ID } from './chain';

const deployment = getDeployment(CHAIN_ID) ?? (CHAIN_ID === 31337 ? LOCAL_DEPLOYMENT : undefined);

function resolve(envValue: string | undefined, fallback: string | undefined, name: string): Address {
  const value = envValue || fallback;
  if (!value) throw new Error(`No ${name} address for chain ${CHAIN_ID}. Set it in apps/web/.env.local.`);
  return getAddress(value);
}

export const addresses = {
  mockUSDC: resolve(import.meta.env.VITE_MOCK_USDC_ADDRESS, deployment?.mockUSDC, 'MockUSDC'),
  predictionMarket: resolve(import.meta.env.VITE_PREDICTION_MARKET_ADDRESS, deployment?.predictionMarket, 'PredictionMarket'),
  smartAccountFactory: resolve(
    import.meta.env.VITE_SMART_ACCOUNT_FACTORY_ADDRESS,
    deployment?.smartAccountFactory,
    'SmartAccountFactory',
  ),
};

export const usdc = { address: addresses.mockUSDC, abi: mockUsdcAbi } as const;
export const market = { address: addresses.predictionMarket, abi: predictionMarketAbi } as const;
export const factory = { address: addresses.smartAccountFactory, abi: smartAccountFactoryAbi } as const;

export function accountAt(address: Address) {
  return { address, abi: smartAccountAbi } as const;
}
