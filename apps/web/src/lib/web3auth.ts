import { createWalletClient, custom, getAddress, type EIP1193Provider } from 'viem';
import { chain, CHAIN_ID, EXPLORER_URL, RPC_URL } from './chain';
import type { Signer } from './signer';

export const WEB3AUTH_CLIENT_ID = import.meta.env.VITE_WEB3AUTH_CLIENT_ID;
export const socialLoginEnabled = Boolean(WEB3AUTH_CLIENT_ID);

type Web3AuthModule = typeof import('@web3auth/modal');
type Web3AuthInstance = InstanceType<Web3AuthModule['Web3Auth']>;
let instance: Promise<Web3AuthInstance> | undefined;

/** Web3Auth is only downloaded when social login is configured and used. */
function web3auth(): Promise<Web3AuthInstance> {
  instance ??= (async () => {
    const { Web3Auth, WEB3AUTH_NETWORK, CHAIN_NAMESPACES } = await import('@web3auth/modal');
    const network =
      import.meta.env.VITE_WEB3AUTH_NETWORK === 'sapphire_mainnet'
        ? WEB3AUTH_NETWORK.SAPPHIRE_MAINNET
        : WEB3AUTH_NETWORK.SAPPHIRE_DEVNET;
    const chainIdHex = `0x${CHAIN_ID.toString(16)}`;
    const w3a = new Web3Auth({
      clientId: WEB3AUTH_CLIENT_ID ?? '',
      web3AuthNetwork: network,
      chains: [
        {
          chainNamespace: CHAIN_NAMESPACES.EIP155,
          chainId: chainIdHex,
          rpcTarget: RPC_URL,
          displayName: chain.name,
          blockExplorerUrl: EXPLORER_URL ?? '',
          ticker: 'ETH',
          tickerName: 'Ether',
          logo: '',
        },
      ],
      defaultChainId: chainIdHex,
    });
    await w3a.init();
    return w3a;
  })();
  return instance;
}

async function toSigner(w3a: Web3AuthInstance): Promise<Signer> {
  const provider = w3a.provider as EIP1193Provider | null;
  if (!provider) throw new Error('Login finished without a wallet. Try again.');
  const wallet = createWalletClient({ chain, transport: custom(provider) });
  const [address] = await wallet.requestAddresses();
  if (!address) throw new Error('Login finished without an address. Try again.');
  const owner = getAddress(address);
  const info = await w3a.getUserInfo().catch(() => undefined);

  return {
    kind: 'social',
    owner,
    label: info?.name || info?.email || 'Signed in',
    avatar: info?.profileImage || undefined,
    signHash: (hash) => wallet.signMessage({ account: owner, message: { raw: hash } }),
    signOut: () => w3a.logout(),
  };
}

/** Opens the Web3Auth modal (Google and the other methods enabled on the dashboard). */
export async function connectSocial(): Promise<Signer> {
  const w3a = await web3auth();
  if (!w3a.connected) await w3a.connect();
  return toSigner(w3a);
}

/** A session Web3Auth kept from an earlier visit, if any. */
export async function restoreSocial(): Promise<Signer | undefined> {
  if (!socialLoginEnabled) return undefined;
  const w3a = await web3auth();
  return w3a.connected ? toSigner(w3a) : undefined;
}
