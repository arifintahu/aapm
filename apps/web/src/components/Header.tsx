import { CircleUserRound } from 'lucide-react';
import { formatUsdc } from '@/lib/format';
import { useBalance } from '@/hooks/useMarkets';
import { useSession } from '@/hooks/session';
import { BrandMark } from './BrandMark';
import { Spinner } from './ui/Spinner';

export function Header({ onSignIn, onAccount }: { onSignIn: () => void; onAccount: () => void }) {
  const { status, signer, account } = useSession();
  const balance = useBalance(account).data;

  return (
    <header className="sticky top-0 z-20 border-b border-line/70 bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <a href="/" className="flex min-h-11 items-center gap-2.5" aria-label="AAPM home">
          <BrandMark />
          <span className="display text-xl">AAPM</span>
          <span className="chip hidden bg-zap text-ink sm:inline-flex">Gasless</span>
        </a>

        {status === 'ready' && signer ? (
          <button type="button" className="btn gap-2.5 rounded-full pr-2 pl-4" onClick={onAccount} aria-label="Open account">
            <span className="display text-base">{balance === undefined ? '…' : formatUsdc(balance)}</span>
            <span className="text-xs font-semibold text-muted">USDC</span>
            {signer.avatar ? (
              <img src={signer.avatar} alt="" className="size-8 rounded-full" referrerPolicy="no-referrer" />
            ) : (
              <CircleUserRound className="size-8 text-muted" strokeWidth={1.5} aria-hidden />
            )}
          </button>
        ) : (
          <button type="button" className="btn btn-primary rounded-full px-5" onClick={onSignIn} disabled={status === 'restoring' || status === 'connecting'}>
            {status === 'restoring' || status === 'connecting' ? <Spinner /> : null} Sign in
          </button>
        )}
      </div>
    </header>
  );
}
