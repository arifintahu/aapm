const STEPS = [
  { n: '1', title: 'Sign in', body: 'Google (via Web3Auth) or a guest key gives you a signing key. The relayer deploys a smart account for it.' },
  { n: '2', title: 'Sign, don’t pay', body: 'Each action is one signature over a batch, like approve + bet. The relayer submits it and pays the gas.' },
  { n: '3', title: 'Collect', body: 'When a market resolves, winners split the losing pool minus 2%. Claim straight into your balance.' },
];

export function HowItWorks() {
  return (
    <footer className="mt-8 border-t border-line">
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6" aria-labelledby="how-title">
        <h2 id="how-title" className="display text-2xl">
          How it works
        </h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="flex gap-4">
              <span className="display grid size-10 shrink-0 place-items-center rounded-full border-2 border-ink text-lg">{s.n}</span>
              <span>
                <span className="block font-semibold">{s.title}</span>
                <span className="text-sm text-muted">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-10 text-xs text-muted">
          Demo on test networks with mock USDC. Not audited, not financial advice. Open source under the MIT license.
        </p>
      </section>
    </footer>
  );
}
