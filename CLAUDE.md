# CLAUDE.md

Architecture and coding standards for AAPM. Setup, commands and deployment are in [README.md](README.md);
deeper docs are in [docs/](docs).

## Architecture

```
 Google / guest key ──signs──► apps/web (Vite + React) ──POST /accounts, /relay──► apps/api (relayer, Fastify)
                                   │ reads (viem)                                     │ pays gas, submits
                                   ▼                                                  ▼
                    PredictionMarket ◄──calls── SmartAccount (one per user) ◄── SmartAccountFactory
                                   ▲                    │ holds
                                   └──── MockUSDC ◄─────┘
 packages/contracts ─► typed ABIs + deployments ─► apps/web, apps/api
```

- `packages/contracts` is the single source of truth for ABIs (`ts/abi.ts`, generated) and deployed addresses
  (`deployments/<chainId>.json`, committed for testnets; `LOCAL_DEPLOYMENT` for Anvil). Both apps import
  `@aapm/contracts`; they never hand-copy ABIs or addresses. `*_ADDRESS` env vars only override.
- All market state comes from the chain. The API is stateless (no database): the owner's signature over the exact
  batch and nonce is the authentication.
- One smart account per owner: salt `ACCOUNT_SALT` (`bytes32(0)`). The factory mixes the owner into the CREATE2 salt.
- Gas payer: every account only accepts transactions from the factory's `defaultGasPayer` at creation time, which
  must be the relayer wallet (`RELAYER_ADDRESS` at deploy, `RELAYER_PRIVATE_KEY` in the API).

### Contracts (`packages/contracts/src`)

| Contract | Role |
|---|---|
| `PredictionMarket.sol` | Owner creates, resolves (within `RESOLUTION_WINDOW` after `endTime`) and cancels yes/no events; anyone bets USDC before `endTime` and can `voidEvent` once the window has passed; `claimWinnings` pays winners stake + share of the losing pool minus `PLATFORM_FEE` (2%), or refunds every stake when the event is cancelled or nobody backed the winner. |
| `SmartAccount.sol` | Owner-signed `executeTransaction` / `executeBatchTransaction`, callable only by `gasPayer`; `execute` / `executeBatch` for the owner directly (exit path); owner or gas payer can `changeGasPayer`. Hash is EIP-712 style over (calls, nonce) with the account address in the domain; accepts raw or `personal_sign` signatures. |
| `SmartAccountFactory.sol` | CREATE2 deployment, `getSmartAccountAddress`, registry of accounts. |
| `MockUSDC.sol` | 6-decimal test token, open `faucet` / `faucetTo` up to 10,000. |

Rules every contract change must keep:
- Units: USDC has 6 decimals; fees are basis points (`BASIS_POINTS = 10_000`).
- Winners never receive more than the pool (fuzz-tested in `testFuzz_payoutsNeverExceedPool`); refunds return
  exactly the stakes and take no fee (`testFuzz_cancelRefundsExactStakes`).
- Stakes can always leave: an event is resolved, cancelled, or voidable by anyone after `RESOLUTION_WINDOW`; an
  account owner can always execute directly. Do not remove these exit paths.
- A signature is valid for one account, one nonce and one exact batch; a failed call must not consume the nonce.
- Fees are booked at resolution in `accumulatedFees`; `withdrawFees` pays out only that, never stakes or unclaimed
  winnings (regression tests in `test/audit/`). Known issues are listed in [SECURITY.md](SECURITY.md);
  do not change economics or access control without a spec, and fix with a regression test.

### Relayer (`apps/api/src`)

- `relayer/policy.ts` decides what the sponsor wallet pays for: `approve(market)`, `faucetTo(own account)`,
  `placeBet`, `claimWinnings`, `voidEvent`; no native value; at most 4 calls. Any new app flow must be added here, with a test.
- `relayer/relayer.ts`: `ensureAccount` deploys; `relay` verifies the signature off-chain, simulates, sends and waits.
  All sends go through `SerialQueue` so the relayer's nonce never races.
- `app.ts` builds routes from an injected `Relayer`, so route tests use a fake. Errors: `RelayError(status, message)`
  for user-facing failures; anything else becomes a generic 500.

### Web (`apps/web/src`)

- `lib/`: pure logic and chain helpers. `odds.ts` mirrors the contract's payout math; keep it in sync and tested.
  `relay.ts` builds and signs batches; `signer.ts` (guest key) and `web3auth.ts` (lazy-loaded) produce a `Signer`.
- `hooks/`: `session.tsx` (sign-in state, smart account), `useMarkets.ts` (TanStack Query reads),
  `useRelay.ts` (sign → relay → refresh → toast).
- `components/`: feature components; `components/ui/` holds primitives (`Sheet` = native `<dialog>`, `Toast`).
- Market phase uses chain time (latest block), never `Date.now()`: `pnpm chain:skip` moves it.
- Amounts: parse input strings with `parseUsdc`; never round-trip through `number`. Use `bigint` in logic.
- Design tokens live in `index.css` `@theme`; see [docs/DESIGN.md](docs/DESIGN.md). Use tokens, not raw hex.

## Coding standards

### General
- TypeScript strict, ESM. Match the patterns of the package you touch; keep diffs surgical.
- Conventional Commits; branch names `<type>/<slug>`.

### Solidity
- Solidity 0.8.39, `evm_version = cancun`, OpenZeppelin 5.7 (submodule), `forge fmt` (config in `foundry.toml`).
- Checks-effects-interactions; prefer OpenZeppelin over custom math or auth.
- Fund-moving changes need unit tests plus fuzz tests for math or bounds. Assert string reverts with
  `vm.expectRevert(bytes("REASON"))`.
- After changing a contract interface, run `pnpm --filter @aapm/contracts abi` and commit `ts/abi.ts`.

### TypeScript / React
- No `any`; narrow `unknown` errors (see `lib/errors.ts`).
- No `setState` inside `useEffect` bodies (enforced by `eslint-plugin-react-hooks`).
- Accessible UI: visible labels, roles/`aria-*`, keyboard support, 44px touch targets, colour never the only signal.
- Mobile first; check 375px and desktop layouts.

### Tooling
- pnpm only (version pinned). Install-script permissions live in `pnpm-workspace.yaml`.
- Turborepo tasks: `build`, `dev`, `lint`, `typecheck`, `test`, `format`.
- Done means `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` all pass.
