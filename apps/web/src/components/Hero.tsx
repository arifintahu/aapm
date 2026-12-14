import { Fuel, MailCheck, Wallet } from 'lucide-react';

const POINTS = [
  { icon: MailCheck, title: 'Sign in with Google', body: 'No seed phrase, no extension.' },
  { icon: Fuel, title: 'Never pay gas', body: 'A relayer covers every transaction.' },
  { icon: Wallet, title: 'Just USDC', body: 'One balance. Bet, win, claim.' },
];

export function Hero({ onSignIn }: { onSignIn: () => void }) {
  return (
    <section className="mx-auto max-w-6xl px-4 pt-10 pb-4 sm:px-6 sm:pt-16" aria-labelledby="hero-title">
      <div className="max-w-3xl">
        <h1 id="hero-title" className="display text-[2.6rem] leading-[1.02] sm:text-6xl">
          Call it. <span className="text-yes">Yes</span> or <span className="text-no">no</span>.
        </h1>
        <p className="mt-4 max-w-xl text-lg text-muted">
          Prediction markets that feel like a normal app. Pick a side, stake USDC, collect if you are right.
        </p>
        <button type="button" className="btn btn-primary mt-6 min-h-13 rounded-full px-7 text-base" onClick={onSignIn}>
          Start betting
        </button>
      </div>
      <ul className="mt-10 grid gap-3 sm:grid-cols-3">
        {POINTS.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex items-start gap-3 rounded-(--radius-card) border border-line bg-surface/60 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-zap">
              <Icon className="size-5" aria-hidden />
            </span>
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="text-sm text-muted">{body}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
