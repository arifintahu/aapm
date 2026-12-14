export type Address = `0x${string}`;

/** Shape of deployments/<chainId>.json written by script/Deploy.s.sol. */
export interface Deployment {
  network: string;
  chainId: number;
  startBlock: number;
  deployer: Address;
  /** Relayer wallet allowed to submit transactions for every smart account. */
  gasPayer: Address;
  mockUSDC: Address;
  predictionMarket: Address;
  smartAccountFactory: Address;
}

/** Matches `PredictionMarket.Outcome`. */
export const Outcome = { None: 0, Yes: 1, No: 2 } as const;
export type Outcome = (typeof Outcome)[keyof typeof Outcome];

/** Matches `PredictionMarket.EventStatus`. */
export const EventStatus = { Active: 0, Resolved: 1, Cancelled: 2 } as const;
export type EventStatus = (typeof EventStatus)[keyof typeof EventStatus];

/** `PredictionMarket.RESOLUTION_WINDOW`: after `endTime + RESOLUTION_WINDOW` anyone can void an unresolved event. */
export const RESOLUTION_WINDOW = 7n * 24n * 60n * 60n;

/** MockUSDC decimals. */
export const USDC_DECIMALS = 6;

/** Salt the apps pass to `SmartAccountFactory`: one account per owner. */
export const ACCOUNT_SALT = '0x0000000000000000000000000000000000000000000000000000000000000000' as const;
