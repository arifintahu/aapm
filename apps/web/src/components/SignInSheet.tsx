import { KeyRound, UserRound } from 'lucide-react';
import { useSession } from '@/hooks/session';
import { socialLoginEnabled } from '@/lib/web3auth';
import { Sheet } from './ui/Sheet';
import { Spinner } from './ui/Spinner';

interface SignInSheetProps {
  open: boolean;
  onClose: () => void;
  /** Called once sign-in succeeds, before the sheet closes. */
  onSignedIn?: () => void;
}

export function SignInSheet({ open, onClose, onSignedIn }: SignInSheetProps) {
  const { status, error, signInGuest, signInSocial } = useSession();
  const busy = status === 'connecting';

  const go = (fn: () => Promise<void>) => () =>
    fn().then(
      () => {
        onSignedIn?.();
        onClose();
      },
      () => undefined,
    );

  return (
    <Sheet open={open} onClose={onClose} title="Sign in to bet" description="No wallet to install, no gas to buy. We create a smart account for you.">
      <div className="flex flex-col gap-3">
        {socialLoginEnabled && (
          <button type="button" className="btn btn-primary min-h-13 text-base" onClick={go(signInSocial)} disabled={busy}>
            {busy ? <Spinner className="size-5" /> : <GoogleIcon />} Continue with Google
          </button>
        )}
        <button type="button" className={`btn min-h-13 text-base ${socialLoginEnabled ? '' : 'btn-primary'}`} onClick={go(signInGuest)} disabled={busy}>
          {busy && !socialLoginEnabled ? <Spinner className="size-5" /> : <UserRound className="size-5" aria-hidden />} Continue as guest
        </button>
        {error && (
          <p role="alert" className="rounded-(--radius-control) bg-no-soft px-3 py-2 text-sm text-no">
            {error}
          </p>
        )}
        <p className="flex gap-2 text-sm text-muted">
          <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden />
          {socialLoginEnabled
            ? 'Google gives you a key through Web3Auth. A guest key lives only in this browser: good for trying things out with test USDC.'
            : 'A guest key lives only in this browser. Set VITE_WEB3AUTH_CLIENT_ID to enable Google sign-in.'}
        </p>
      </div>
    </Sheet>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#fff" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z" />
      <path fill="#fff" opacity=".85" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" />
      <path fill="#fff" opacity=".7" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" />
      <path fill="#fff" opacity=".55" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6Z" />
    </svg>
  );
}
