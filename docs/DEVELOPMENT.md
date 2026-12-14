# Development Guide

Setup and everyday commands are in the [README](../README.md). This page covers the toolchain, conventions and how
the pieces fit while you change them.

## Workspace

```
apps/api            @aapm/api        relayer (Fastify 5 + viem), Vitest
apps/web            @aapm/web        web app (Vite 8 + React 19 + Tailwind 4), Vitest
packages/contracts  @aapm/contracts  Foundry project + typed ABIs and deployment records
scripts/            local-chain helpers (pnpm market, chain:fund, chain:skip, wait-for-stack)
docs/               architecture, product, design, ADRs, images
```

## Toolchain

| Area | Tool |
|---|---|
| Package manager | pnpm 12 (pinned in `package.json#packageManager`) |
| Task runner | Turborepo (`build`, `dev`, `lint`, `typecheck`, `test`, `format`) |
| Contracts | Foundry 1.7 (forge, cast, anvil), Solidity 0.8.39, OpenZeppelin 5.7, `evm_version = cancun` |
| API | Node 24, Fastify 5, TypeBox, viem 2 |
| Web app | Vite 8, React 19, TypeScript 6, Tailwind CSS 4, viem 2, TanStack Query 5, Web3Auth 11 |
| Tests | Forge (unit, fuzz) and Vitest (relayer policy, signatures, routes; app math and formatting) |
| Local chain | Docker Compose: Anvil, deployer, API, web app, [Xylem](https://github.com/arifintahu/xylem) explorer |

Version holds: `typescript` stays on 6.0.x until typescript-eslint supports 6.1+ (TypeScript 7 is out). Web3Auth
pulls Solana packages that declare a TypeScript 5 peer; the warning is harmless.

## Contracts (`packages/contracts`)

```bash
cd packages/contracts
forge build --sizes
forge test -vv                  # FOUNDRY_PROFILE=ci raises fuzz runs to 5000
forge fmt                       # config in foundry.toml
pnpm abi                        # forge build + regenerate ts/abi.ts (commit it)
```

- `test/Base.t.sol` deploys the system with `relayer` as gas payer and funds `alice`/`bob`.
- `test/SmartAccount.t.sol` signs with `vm.sign`; `_sign(key, hash, true)` is a wallet `personal_sign`.
- Revert reasons are strings; assert them with `vm.expectRevert(bytes("..."))`.
- `script/Deploy.s.sol` deploys and, on chain 31337, seeds five markets with bets from the deployer.

## API (`apps/api`)

```bash
pnpm --filter @aapm/api dev       # http://localhost:3001, needs a chain with AAPM deployed
pnpm --filter @aapm/api test
```

On chain 31337 the relayer key defaults to Anvil account #1 and addresses to `LOCAL_DEPLOYMENT`, so no `.env` is
needed locally. Off the local chain, `RELAYER_PRIVATE_KEY` is required.

## Web app (`apps/web`)

```bash
pnpm --filter @aapm/web dev       # http://localhost:3000, needs the chain and the API
pnpm --filter @aapm/web test
```

- Without `VITE_WEB3AUTH_CLIENT_ID` only guest sign-in is offered; Web3Auth is never downloaded.
- To pick up web changes in the running Docker stack, rebuild only the web container:
  `docker compose up -d --build --no-deps web`. Without `--no-deps` Compose re-runs the deployer, which deploys a
  second set of contracts on the same chain.

## Local chain helpers

| Command | Purpose |
|---|---|
| `pnpm market list` | Markets with state, pool and end time |
| `pnpm market create "<question>" <duration>` | New market as the owner (Anvil #0); duration `Ns`/`Nm`/`Nh`/`Nd` |
| `pnpm market resolve <id> <yes\|no>` | Resolve an ended market |
| `pnpm market cancel <id>` | Cancel a market before resolution; every stake becomes refundable |
| `pnpm chain:skip [1d]` | Advance the Anvil clock |
| `pnpm chain:fund <address> [--usdc N] [--eth N]` | Mint test USDC (and set ETH) for any address |

All helpers refuse to run against any chain but 31337. Set `RPC_URL` if Anvil is not on port 8545.

## Conventions

- Conventional Commits (`type(scope): subject`), branches named `<type>/<slug>`.
- Done means `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass (contract lint/tests need Foundry).
