import { getAddress, type Address, type Hash } from 'viem';
import { API_URL, publicClient } from './chain';
import { accountAt } from './contracts';
import type { Call } from './calls';
import type { Signer } from './signer';

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    // The browser reports a down server, a wrong port and a CORS refusal all as the same opaque TypeError.
    throw new Error(`Cannot reach the relayer at ${API_URL}. Check that the API is running and that VITE_API_URL points to it.`);
  }
  const json = (await res.json().catch(() => ({}))) as { message?: string } & T;
  if (!res.ok) throw new Error(json.message ?? `Relayer error (${res.status}) at ${API_URL}.`);
  return json;
}

/** The owner's smart account address. The relayer deploys it (and pays for it) the first time. */
export async function ensureAccount(owner: Address): Promise<Address> {
  const { address } = await post<{ address: string }>('/accounts', { owner });
  return getAddress(address);
}

/**
 * Runs `calls` from the smart account without gas: read the account's hash for this exact batch and nonce, have
 * the owner sign it, hand it to the relayer, then wait until it is mined.
 */
export async function sendCalls(signer: Signer, account: Address, calls: Call[]): Promise<Hash> {
  const contract = accountAt(account);
  const args = [calls.map((c) => c.to), calls.map((c) => c.value), calls.map((c) => c.data)] as const;
  const nonce = await publicClient.readContract({ ...contract, functionName: 'nonce' });
  const hash = await publicClient.readContract({ ...contract, functionName: 'getBatchTransactionHash', args: [...args, nonce] });
  const signature = await signer.signHash(hash);

  const { txHash } = await post<{ txHash: Hash }>('/relay', {
    owner: signer.owner,
    calls: calls.map((c) => ({ to: c.to, data: c.data, value: c.value.toString() })),
    signature,
  });
  await publicClient.waitForTransactionReceipt({ hash: txHash });
  return txHash;
}
