import { useState } from 'react';
import { Outcome } from '@aapm/contracts';
import { AccountSheet } from '@/components/AccountSheet';
import { BetSheet } from '@/components/BetSheet';
import { Header } from '@/components/Header';
import { Hero } from '@/components/Hero';
import { HowItWorks } from '@/components/HowItWorks';
import { MarketBoard } from '@/components/MarketBoard';
import { SignInSheet } from '@/components/SignInSheet';
import { useSession } from '@/hooks/session';
import type { Market } from '@/hooks/useMarkets';

export default function App() {
  const { status } = useSession();
  const [signInOpen, setSignInOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [betting, setBetting] = useState<{ market: Market; side: Outcome }>();
  // A bet the user started while signed out: it opens as soon as they sign in.
  const [pendingBet, setPendingBet] = useState<{ market: Market; side: Outcome }>();

  const signedIn = status === 'ready';

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-white">
        Skip to markets
      </a>
      <Header onSignIn={() => setSignInOpen(true)} onAccount={() => setAccountOpen(true)} />
      <main id="main">
        {!signedIn && status !== 'restoring' && <Hero onSignIn={() => setSignInOpen(true)} />}
        <MarketBoard
          onBet={(market, side) => {
            if (signedIn) return setBetting({ market, side });
            setPendingBet({ market, side });
            setSignInOpen(true);
          }}
        />
      </main>
      <HowItWorks />

      <SignInSheet
        open={signInOpen}
        onSignedIn={() => {
          if (pendingBet) setBetting(pendingBet);
          setPendingBet(undefined);
        }}
        onClose={() => {
          setSignInOpen(false);
          setPendingBet(undefined);
        }}
      />
      <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} />
      <BetSheet
        market={betting?.market}
        side={betting?.side ?? Outcome.Yes}
        onSideChange={(side) => setBetting((b) => (b ? { ...b, side } : b))}
        onClose={() => setBetting(undefined)}
      />
    </>
  );
}
