import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Address } from 'viem';
import { errorMessage } from '@/lib/errors';
import { ensureAccount } from '@/lib/relay';
import { guestSigner, hasGuestKey, type Signer } from '@/lib/signer';
import { connectSocial, restoreSocial } from '@/lib/web3auth';

type Status = 'restoring' | 'signedOut' | 'connecting' | 'ready';

interface Session {
  status: Status;
  signer?: Signer;
  /** The user's smart account: holds the USDC and places the bets. */
  account?: Address;
  error?: string;
  signInGuest(): Promise<void>;
  signInSocial(): Promise<void>;
  signOut(): Promise<void>;
}

const SessionContext = createContext<Session | null>(null);
const LAST_LOGIN = 'aapm.last-login';

// eslint-disable-next-line react-refresh/only-export-components
export function useSession(): Session {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('restoring');
  const [signer, setSigner] = useState<Signer>();
  const [account, setAccount] = useState<Address>();
  const [error, setError] = useState<string>();

  const activate = useCallback(async (next: Signer) => {
    // The relayer creates the smart account on first sign-in, so this can take a block.
    const address = await ensureAccount(next.owner);
    setSigner(next);
    setAccount(address);
    setStatus('ready');
    localStorage.setItem(LAST_LOGIN, next.kind);
  }, []);

  const run = useCallback(
    async (connect: () => Promise<Signer>) => {
      setStatus('connecting');
      setError(undefined);
      try {
        await activate(await connect());
      } catch (err) {
        setStatus('signedOut');
        setError(errorMessage(err));
        throw err;
      }
    },
    [activate],
  );

  // Resume the previous session, if there was one.
  useEffect(() => {
    let cancelled = false;
    const last = localStorage.getItem(LAST_LOGIN);
    const restore = async (): Promise<Signer | undefined> => {
      if (last === 'guest' && hasGuestKey()) return guestSigner();
      if (last === 'social') return restoreSocial();
      return undefined;
    };
    restore()
      .then(async (restored) => {
        if (cancelled) return;
        if (restored) await activate(restored);
        else setStatus('signedOut');
      })
      .catch(() => !cancelled && setStatus('signedOut'));
    return () => {
      cancelled = true;
    };
  }, [activate]);

  const value = useMemo<Session>(
    () => ({
      status,
      signer,
      account,
      error,
      signInGuest: () => run(async () => guestSigner()),
      signInSocial: () => run(connectSocial),
      signOut: async () => {
        await signer?.signOut();
        localStorage.removeItem(LAST_LOGIN);
        setSigner(undefined);
        setAccount(undefined);
        setStatus('signedOut');
      },
    }),
    [status, signer, account, error, run],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
