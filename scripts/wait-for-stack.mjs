// Waits until the local stack answers, then prints where everything is. Used by `pnpm local`.
const port = (name, fallback) => process.env[name] ?? fallback;
const targets = [
  ['API', `http://localhost:${port('API_PORT', '3001')}/health`, 'api'],
  ['Web app', `http://localhost:${port('WEB_PORT', '3000')}`, 'web'],
  ['Explorer', `http://localhost:${port('EXPLORER_PORT', '3002')}`, 'explorer'],
];
const deadline = Date.now() + 10 * 60_000;

for (const [name, url, service] of targets) {
  process.stdout.write(`Waiting for ${name} (${url}) `);
  for (;;) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.status < 500) break;
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) {
      console.error(`\n${name} did not come up. Check: docker compose logs ${service}`);
      process.exit(1);
    }
    process.stdout.write('.');
    await new Promise((r) => setTimeout(r, 3000));
  }
  console.log(' up');
}

console.log(`
AAPM local stack is running:
  Web app   http://localhost:${port('WEB_PORT', '3000')}
  API       http://localhost:${port('API_PORT', '3001')}/health
  Explorer  http://localhost:${port('EXPLORER_PORT', '3002')}
  Anvil RPC http://localhost:${port('ANVIL_PORT', '8545')} (chain id 31337)

Open the web app and continue as a guest: no wallet, no gas.
Markets: pnpm market list | create "<question>" <duration> | resolve <id> <yes|no>
Clock:   pnpm chain:skip 1d     Stop: pnpm local:down`);
