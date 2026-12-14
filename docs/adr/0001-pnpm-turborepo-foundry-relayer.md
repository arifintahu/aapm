# ADR 0001: pnpm + Turborepo monorepo, Foundry contracts, stateless relayer API

Date: 2026-12-14

## Context

The repo held three npm projects side by side (`contracts` on Hardhat 2, `backend` on Express 4 + Postgres,
`frontend` on Vite 6 + ethers + zustand), each with its own lockfile. ABIs were hand-copied into the frontend and
the backend kept a minimal ABI of its own, which had drifted (`/api/betting/place-bet` encoded
`placeBet(uint256,bool)`, a function the contract does not have). There was no one-command local environment.

The backend did three jobs:

1. **Auth**: `POST /api/auth/web3auth` created a user and a JWT session for whatever `walletAddress` the request
   named. It never checked a signature or the Web3Auth `idToken`, so anyone could get a session for any address.
2. **Shadow state**: events, bets and totals in Postgres, updated by the API rather than read from the chain.
   The frontend read the chain directly and did not use them.
3. **Relaying**: deploy smart accounts and submit owner-signed transactions, paying gas. This is the only part
   the frontend depended on (`get-tx-hash` + `send-bundle`).

## Decision

- pnpm workspaces + Turborepo, matching QuickLend and Vault Strategy: `apps/api`, `apps/web`,
  `packages/contracts`, `docs/`.
- Contracts move to Foundry (Solidity 0.8.39, OpenZeppelin 5.7 as a submodule). Logic is unchanged; files were
  only reformatted with `forge fmt`. Hardhat TypeScript tests are ported to Forge and extended with tests for
  the smart account and factory (signatures, replay, cross-account replay, atomic batches, fuzzing).
- `@aapm/contracts` exports typed ABIs (generated from Foundry artifacts) and deployment records. Both apps
  import them.
- `apps/api` becomes a **stateless relayer** on Fastify 5 + viem: `POST /accounts` (deploy the owner's account)
  and `POST /relay` (verify the owner's signature off-chain, check the calls against an allowlist, simulate,
  submit). The owner's signature over the exact batch and nonce is the authentication, so the JWT sessions and
  Postgres are removed. The allowlist means the sponsor wallet only pays for the app's own flows.
- The web app stays on Vite (a client-only dApp gains nothing from SSR), moves from ethers + zustand to viem +
  TanStack Query, and is redesigned with Tailwind 4. Web3Auth (v11) loads on demand when
  `VITE_WEB3AUTH_CLIENT_ID` is set; without it, a guest key in the browser lets the app run with no external
  service.
- One salt per owner (`bytes32(0)`; the factory already mixes the owner into the CREATE2 salt). The old backend
  derived the salt from the address string, so the same owner in different letter case got different accounts.
- `docker compose` runs Anvil, a one-shot deployer (seeds demo markets), the relayer, the web app and the Xylem
  explorer.
- Creating and resolving markets is owner-only on-chain, so it leaves the app UI (the old modal only worked for
  the deployer's EOA). Locally it is `pnpm market create|resolve|list`; on testnets, `cast send` with the owner
  key.

## Consequences

- One command (`pnpm local`) gives a chain, contracts, demo markets, relayer, app and explorer.
- CI runs Foundry and the apps in separate jobs and fails if `ts/abi.ts` is stale.
- No database to run or migrate. Anything the old API stored (profiles, bet history) comes from the chain or
  from the login provider.
- Contract issues found during the migration are not fixed here (no spec change without a decision); they are
  listed in [SECURITY.md](../../SECURITY.md).
- The old `vercel.json` for the backend pointed at `dist/app.js`, which no longer exists, and was removed. The web
  app's `vercel.json` stays.
