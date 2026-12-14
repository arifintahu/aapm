import { useState } from 'react';
import { Check, Copy, Droplets, ExternalLink, LogOut } from 'lucide-react';
import { explorerAddressUrl } from '@/lib/chain';
import { faucetCall } from '@/lib/calls';
import { formatUsdc, shortAddress } from '@/lib/format';
import { useBalance } from '@/hooks/useMarkets';
import { useRelay } from '@/hooks/useRelay';
import { useSession } from '@/hooks/session';
import { Sheet } from './ui/Sheet';
import { Spinner } from './ui/Spinner';

/** Faucet stops at 10,000 USDC (`MockUSDC.faucetTo`). */
const FAUCET_CAP = 10_000n * 1_000_000n;

export function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signer, account, signOut } = useSession();
  const balance = useBalance(account).data;
  const faucet = useRelay();
  if (!signer || !account) return null;

  return (
    <Sheet open={open} onClose={onClose} title="Your account" description={signer.kind === 'guest' ? 'Guest key in this browser' : `Signed in as ${signer.label}`}>
      <div className="flex flex-col gap-5">
        <div className="rounded-(--radius-card) bg-ink p-5 text-white">
          <p className="text-sm text-white/70">Balance</p>
          <p className="display mt-1 text-4xl">
            {balance === undefined ? '…' : formatUsdc(balance)} <span className="text-lg text-white/70">USDC</span>
          </p>
          <button
            type="button"
            className="btn mt-4 w-full border-zap bg-zap text-ink hover:bg-[#C6E64A]"
            disabled={faucet.busy || (balance ?? 0n) >= FAUCET_CAP}
            onClick={() => faucet.run(faucetCall(account), 'Added 1,000 test USDC.')}
          >
            {faucet.busy ? <Spinner /> : <Droplets className="size-4" aria-hidden />}
            {(balance ?? 0n) >= FAUCET_CAP ? 'Faucet limit reached' : 'Get 1,000 test USDC'}
          </button>
        </div>

        <dl className="flex flex-col gap-3 text-sm">
          <AddressRow label="Smart account" hint="Holds your USDC and places bets" address={account} />
          <AddressRow label="Signing key" hint="Approves each transaction, never pays gas" address={signer.owner} />
        </dl>

        <button type="button" className="btn btn-ghost text-no" onClick={() => signOut().then(onClose)}>
          <LogOut className="size-4" aria-hidden /> Sign out
        </button>
      </div>
    </Sheet>
  );
}

function AddressRow({ label, hint, address }: { label: string; hint: string; address: string }) {
  const [copied, setCopied] = useState(false);
  const url = explorerAddressUrl(address);
  return (
    <div className="flex items-center justify-between gap-3 rounded-(--radius-control) border border-line p-3">
      <div className="min-w-0">
        <dt className="font-semibold">{label}</dt>
        <dd className="text-muted">
          <span className="font-mono text-ink">{shortAddress(address)}</span> · {hint}
        </dd>
      </div>
      <div className="flex shrink-0">
        <button
          type="button"
          className="btn btn-ghost min-w-11 px-0"
          aria-label={`Copy ${label.toLowerCase()} address`}
          onClick={() => navigator.clipboard.writeText(address).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          })}
        >
          {copied ? <Check className="size-4 text-yes" aria-hidden /> : <Copy className="size-4" aria-hidden />}
        </button>
        {url && (
          <a className="btn btn-ghost min-w-11 px-0" href={url} target="_blank" rel="noreferrer" aria-label={`View ${label.toLowerCase()} in the explorer`}>
            <ExternalLink className="size-4" aria-hidden />
          </a>
        )}
      </div>
    </div>
  );
}
