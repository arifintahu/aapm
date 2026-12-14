import type { Address, Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

/** The key that owns the user's smart account. It only signs: the relayer pays gas and submits. */
export interface Signer {
  kind: 'guest' | 'social';
  owner: Address;
  /** Who is signed in, for display ("Guest", a name or an email). */
  label: string;
  avatar?: string;
  /** personal_sign of the smart account's transaction hash. */
  signHash(hash: Hex): Promise<Hex>;
  signOut(): Promise<void>;
}

const GUEST_KEY = 'aapm.guest-key';

/** Whether this browser already holds a guest key (so the session can resume without a click). */
export function hasGuestKey(): boolean {
  return localStorage.getItem(GUEST_KEY) !== null;
}

/**
 * A key generated and kept in this browser. Lets the app run with no login provider at all (local stack, demos).
 * Clearing site data loses it, so it is for test funds only.
 */
export function guestSigner(): Signer {
  let key = localStorage.getItem(GUEST_KEY) as Hex | null;
  if (!key) {
    key = generatePrivateKey();
    localStorage.setItem(GUEST_KEY, key);
  }
  const account = privateKeyToAccount(key);
  return {
    kind: 'guest',
    owner: account.address,
    label: 'Guest',
    signHash: (hash) => account.signMessage({ message: { raw: hash } }),
    signOut: async () => {
      // Keep the key: signing back in as a guest returns to the same account and balance.
    },
  };
}
