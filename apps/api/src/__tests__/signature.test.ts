import { describe, expect, it } from 'vitest';
import { keccak256, toHex } from 'viem';
import { generatePrivateKey, privateKeyToAccount, sign } from 'viem/accounts';
import { isOwnerSignature } from '../relayer/signature.js';

const ownerKey = generatePrivateKey();
const owner = privateKeyToAccount(ownerKey);
const other = privateKeyToAccount(generatePrivateKey());
const hash = keccak256(toHex('batch'));

describe('isOwnerSignature', () => {
  it('accepts a personal_sign signature of the hash', async () => {
    const signature = await owner.signMessage({ message: { raw: hash } });
    expect(await isOwnerSignature(hash, signature, owner.address)).toBe(true);
  });

  it('accepts a raw signature of the digest', async () => {
    const signature = await sign({ hash, privateKey: ownerKey, to: 'hex' });
    expect(await isOwnerSignature(hash, signature, owner.address)).toBe(true);
  });

  it('rejects another signer and another hash', async () => {
    const byOther = await other.signMessage({ message: { raw: hash } });
    expect(await isOwnerSignature(hash, byOther, owner.address)).toBe(false);

    const otherHash = await owner.signMessage({ message: { raw: keccak256(toHex('other')) } });
    expect(await isOwnerSignature(hash, otherHash, owner.address)).toBe(false);
  });

  it('rejects a malformed signature without throwing', async () => {
    expect(await isOwnerSignature(hash, `0x${'00'.repeat(65)}`, owner.address)).toBe(false);
  });
});
