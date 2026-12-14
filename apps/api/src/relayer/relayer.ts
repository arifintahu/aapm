import {
  BaseError,
  ContractFunctionRevertedError,
  type Account,
  type Address,
  type Chain,
  type Hash,
  type Hex,
  type PublicClient,
  type Transport,
  type WalletClient,
} from 'viem';
import { ACCOUNT_SALT, smartAccountAbi, smartAccountFactoryAbi } from '@aapm/contracts';
import { checkCalls, type Call } from './policy.js';
import { isOwnerSignature } from './signature.js';
import { RelayError } from './errors.js';
import { SerialQueue } from './queue.js';

export interface AccountInfo {
  owner: Address;
  address: Address;
  deployed: boolean;
  nonce: bigint;
}

export interface RelayResult {
  txHash: Hash;
  account: Address;
}

/** What the routes need from the relayer; the tests swap in a fake. */
export interface Relayer {
  readonly gasPayer: Address;
  getAccount(owner: Address): Promise<AccountInfo>;
  ensureAccount(owner: Address): Promise<AccountInfo>;
  relay(owner: Address, calls: readonly Call[], signature: Hex): Promise<RelayResult>;
}

export interface ChainRelayerOptions {
  publicClient: PublicClient<Transport, Chain>;
  walletClient: WalletClient<Transport, Chain, Account>;
  contracts: { mockUSDC: Address; predictionMarket: Address; smartAccountFactory: Address };
}

/** Sponsors gas for smart-account transactions: deploys accounts and submits owner-signed batches. */
export class ChainRelayer implements Relayer {
  private readonly queue = new SerialQueue();

  constructor(private readonly opts: ChainRelayerOptions) {}

  get gasPayer(): Address {
    return this.opts.walletClient.account.address;
  }

  async getAccount(owner: Address): Promise<AccountInfo> {
    const { publicClient, contracts } = this.opts;
    const address = await publicClient.readContract({
      address: contracts.smartAccountFactory,
      abi: smartAccountFactoryAbi,
      functionName: 'getSmartAccountAddress',
      args: [owner, ACCOUNT_SALT],
    });
    const code = await publicClient.getCode({ address });
    const deployed = code !== undefined && code !== '0x';
    const nonce = deployed
      ? await publicClient.readContract({ address, abi: smartAccountAbi, functionName: 'nonce' })
      : 0n;
    return { owner, address, deployed, nonce };
  }

  async ensureAccount(owner: Address): Promise<AccountInfo> {
    return this.queue.run(async () => {
      const info = await this.getAccount(owner);
      if (info.deployed) return info;

      const { publicClient, walletClient, contracts } = this.opts;
      const hash = await walletClient.writeContract({
        address: contracts.smartAccountFactory,
        abi: smartAccountFactoryAbi,
        functionName: 'createSmartAccount',
        args: [owner, ACCOUNT_SALT],
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== 'success') throw new RelayError(502, 'Creating your account failed on-chain.');
      return { ...info, deployed: true };
    });
  }

  async relay(owner: Address, calls: readonly Call[], signature: Hex): Promise<RelayResult> {
    const account = await this.ensureAccount(owner);
    const { publicClient, walletClient, contracts } = this.opts;

    const policy = checkCalls(calls, { account: account.address, ...contracts });
    if (!policy.ok) throw new RelayError(403, policy.reason);

    const args = [calls.map((c) => c.to), calls.map((c) => c.value), calls.map((c) => c.data)] as const;

    return this.queue.run(async () => {
      // Read the nonce inside the queue: the hash the owner signed must match the next transaction exactly.
      const nonce = await publicClient.readContract({
        address: account.address,
        abi: smartAccountAbi,
        functionName: 'nonce',
      });
      const hash = await publicClient.readContract({
        address: account.address,
        abi: smartAccountAbi,
        functionName: 'getBatchTransactionHash',
        args: [...args, nonce],
      });
      if (!(await isOwnerSignature(hash, signature, owner))) {
        throw new RelayError(401, 'Signature does not match this transaction. Sign it again.');
      }

      try {
        const { request } = await publicClient.simulateContract({
          account: walletClient.account,
          address: account.address,
          abi: smartAccountAbi,
          functionName: 'executeBatchTransaction',
          args: [...args, signature],
        });
        const txHash = await walletClient.writeContract(request);
        const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
        if (receipt.status !== 'success') throw new RelayError(502, 'The transaction reverted on-chain.');
        return { txHash, account: account.address };
      } catch (err) {
        throw toRelayError(err);
      }
    });
  }
}

/** Turns a viem revert into a 422 with the contract's reason; anything else stays a server error. */
function toRelayError(err: unknown): unknown {
  if (err instanceof RelayError) return err;
  if (err instanceof BaseError) {
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      return new RelayError(422, revert.reason ?? revert.shortMessage);
    }
  }
  return err;
}
