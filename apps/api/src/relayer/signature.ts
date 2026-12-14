import { isAddressEqual, recoverAddress, recoverMessageAddress, type Address, type Hex } from 'viem';

/**
 * Whether `signature` is the owner's signature over the account's transaction hash. Mirrors
 * `SmartAccount._verifySignature`: a wallet `personal_sign` of the hash, or a raw signature of the digest.
 * Checked before sending so the relayer never pays gas for a transaction that would revert on the signature.
 */
export async function isOwnerSignature(hash: Hex, signature: Hex, owner: Address): Promise<boolean> {
  for (const recover of [
    () => recoverMessageAddress({ message: { raw: hash }, signature }),
    () => recoverAddress({ hash, signature }),
  ]) {
    try {
      if (isAddressEqual(await recover(), owner)) return true;
    } catch {
      // malformed signature for this scheme: try the next one
    }
  }
  return false;
}
