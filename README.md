<div align="center">

<img src="docs/images/logo.svg" alt="AAPM logo" width="96" height="96" />

# AAPM

**Prediction markets that feel like a normal app: Google login, no wallet, no gas, just USDC**

[Run locally](#run-locally) | [Deploy to a testnet](#deploy-to-a-testnet) | [Development](docs/DEVELOPMENT.md) | [Security](SECURITY.md) | [Architecture](docs/ARCHITECTURE.md)

[![CI](https://github.com/arifintahu/aapm/actions/workflows/ci.yml/badge.svg)](https://github.com/arifintahu/aapm/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE) ![Status: demo](https://img.shields.io/badge/status-demo-orange)

</div>

**AAPM** (Account Abstraction for Prediction Markets) is an open source yes/no prediction market where the
crypto stays out of the way. You sign in with Google, the app gives you a smart account, and every action
(claim test USDC, approve and bet, claim winnings) is a single signature that a relayer submits and pays gas for.
Winners split the losing side's pool minus a 2% fee. It ships with the contracts, a relayer API, a mobile-first web
app and a block explorer, and runs on your laptop with one command.

<div align="center">
  <img src="docs/images/markets.png" alt="AAPM markets board with five open markets, each showing a countdown chip, the question, a YES/NO odds bar (for example 58% yes and 42% no on 'Will ETH close above $5,000 on Friday?'), the pool size, the account's own stake, and Bet Yes and Bet No buttons; the header shows a 750.00 USDC balance" width="860" />
</div>

## Why AAPM?

AAPM is for you if you are...

- 🧭 building a consumer dApp and want a working account abstraction flow, not a slide
- 🎯 exploring parimutuel prediction markets with readable, tested contracts
- 🔑 evaluating social login (Web3Auth) plus a gas-sponsoring relayer end to end
- 🧪 testing a wallet, bot or indexer against smart accounts on a local chain
- ⚡ tired of wiring a chain, contracts, a relayer, an explorer and a UI together by hand

## Features

- ✅ Sign in with Google through Web3Auth, or as a guest with a key kept in the browser (no setup needed locally)
- ✅ One smart account per user, deployed by a CREATE2 factory the first time they sign in
- ✅ Gasless: users sign, the relayer submits and pays; approve + bet go out as one atomic batch
- ✅ Relayer checks the owner's signature and an allowlist of calls before spending gas, and simulates first
- ✅ Parimutuel YES/NO markets: winners take their stake plus a share of the losing pool, minus 2%
- ✅ Refunds when a market is cancelled, nobody backed the winning side, or the owner misses the 7-day resolution window
- ✅ Owners can always exit: call their smart account directly or switch relayers
- ✅ Live odds bar, payout preview that mirrors the contract math, one-tap claim of winnings
- ✅ Test USDC faucet in the app (1,000 at a time)
- ✅ Mobile first: bottom sheets on phones, 44px touch targets, WCAG AA colours, reduced-motion support
- ✅ One-command local stack: Anvil, deployed and seeded contracts, relayer, web app and the [Xylem](https://github.com/arifintahu/xylem) explorer
- ✅ Forge unit and fuzz tests, Vitest for the relayer and app logic; CI on every pull request

## Technology stack

AAPM is a [pnpm](https://pnpm.io) workspace orchestrated by [Turborepo](https://turborepo.com).

### Contracts

[Solidity](https://soliditylang.org) 0.8.39 with [OpenZeppelin](https://openzeppelin.com/contracts) 5.7, built
and tested with [Foundry](https://getfoundry.sh). The package also exports typed ABIs and deployment records
(`@aapm/contracts`) so the apps never copy ABIs by hand.

### Relayer API

[Fastify](https://fastify.dev) 5 and [viem](https://viem.sh) on Node 24. Stateless: no database. It deploys smart
accounts and submits owner-signed batches from a sponsor wallet.

### Frontend

[Vite](https://vite.dev) 8, [React](https://react.dev) 19 and [TypeScript](https://www.typescriptlang.org) 6,
styled with [Tailwind CSS](https://tailwindcss.com) 4. Chain reads through viem and
[TanStack Query](https://tanstack.com/query); social login through [Web3Auth](https://web3auth.io) 11, loaded only
when configured.

### Local infrastructure

[Docker Compose](https://docs.docker.com/compose/) runs [Anvil](https://getfoundry.sh/anvil/overview), a
one-shot deployer that also seeds demo markets, the relayer, the web app and the
[Xylem](https://github.com/arifintahu/xylem) block explorer, which names the deployed contracts and decodes their
calls from the Foundry build output.

## Run locally

Requirements: Node 22+, pnpm (Corepack or `npm i -g pnpm`) and Docker. Foundry is only needed to run the contract
tests on your machine.

```bash
git clone --recursive https://github.com/arifintahu/aapm.git
cd aapm
pnpm install
pnpm local          # builds and starts the stack, then waits until it answers
```

| Service | URL |
|---|---|
| Web app | http://localhost:3000 |
| Relayer API | http://localhost:3001/health |
| Explorer (Xylem) | http://localhost:3002 |
| Anvil RPC | http://localhost:8545 (chain id 31337) |

Open the app, choose **Continue as guest**, tap **Get 1,000 test USDC** and place a bet. No wallet extension and
no ETH needed. To try Google sign-in, put a [Web3Auth](https://dashboard.web3auth.io) client id in
`VITE_WEB3AUTH_CLIENT_ID` (in a root `.env` for Docker, or `apps/web/.env.local`).

Markets are created and resolved by the market owner. On the local chain:

```bash
pnpm market list
pnpm market create "Will it rain tomorrow?" 1d
pnpm chain:skip 1d                  # move the chain clock past the end
pnpm market resolve 5 yes           # winners can now claim in the app
pnpm market cancel 2                # every stake becomes refundable
pnpm chain:fund <address>           # mint 10,000 test USDC to any address
```

`pnpm local:logs` follows the logs and `pnpm local:down` stops the stack and wipes the chain. `make up`,
`make down` and `make logs` wrap the same commands. Ports in use? Set `WEB_PORT`, `API_PORT`, `EXPLORER_PORT` or
`ANVIL_PORT` (for example in `.env`).

<details>
<summary>Without Docker</summary>

```bash
anvil                                         # terminal 1
pnpm --filter @aapm/contracts deploy:local    # deploys + seeds, relayer = Anvil account #1
pnpm dev                                      # API on :3001, web app on :3000
```

</details>

## Deploy to a testnet

Ethereum Sepolia and BNB Smart Chain testnet are configured. Contracts are verified when an Etherscan V2 key is set.

```bash
cd packages/contracts
cp .env.example .env                                   # set RELAYER_ADDRESS, ETHERSCAN_API_KEY, RPC URLs
cast wallet import aapm-deployer --interactive         # keystore signer, never a raw key in .env
pnpm contracts:deploy sepolia --dry-run                # simulate
pnpm contracts:deploy sepolia                          # broadcast + verify, writes deployments/11155111.json
```

Commit `packages/contracts/deployments/` and `ts/deployments.ts`. Then run the relayer with `CHAIN_ID`,
`RPC_URL` and `RELAYER_PRIVATE_KEY` (the wallet at `RELAYER_ADDRESS`, funded with gas), and build the web app with
`VITE_CHAIN_ID`, `VITE_RPC_URL`, `VITE_API_URL` and `VITE_WEB3AUTH_CLIENT_ID`. Each app's `.env.example` lists
every variable.

## How it works

<div align="center">
  <img src="docs/images/mobile-home.png" alt="AAPM on a phone, signed out: the headline 'Call it. Yes or no.', a Start betting button and three points: sign in with Google, never pay gas, just USDC" width="280" />
  &nbsp;&nbsp;
  <img src="docs/images/mobile-bet.png" alt="Bet sheet on a phone for 'Will ETH close above $5,000 on Friday?': Yes selected, 100 USDC entered, a payout of 164.61 USDC (1.64x) if Yes wins, and a 'Bet 100.00 USDC on Yes' button noting there is no gas fee" width="280" />
</div>

- **Sign in:** Google (via Web3Auth) or a guest key gives you a signing key. The relayer deploys your smart
  account through `SmartAccountFactory`; it holds your USDC and places your bets.
- **Sign, don't pay:** the app reads the account's EIP-712 hash for the exact batch and nonce, you sign it, and
  the relayer checks the signature and the calls, simulates, and submits `executeBatchTransaction`, paying gas.
- **Bet:** approve + `placeBet` in one transaction. The odds bar shows each side's share of the pool.
- **Resolve and claim:** the market owner resolves within 7 days of the end time. Winners get their stake plus a
  share of the losing pool, minus 2%, and claim in one tap. Cancelled markets, markets nobody won, and markets the
  owner fails to resolve in time (anyone can void them) refund every stake.

<div align="center">
  <img src="docs/images/my-bets.png" alt="My bets after markets close: 364.67 USDC to claim in total; a snow market that resolved Yes with nobody on Yes offers 'Claim refund 40.00 USDC'; a SOL ETF market not resolved within 7 days of closing offers 'Void and refund'; a Fed market that resolved Yes offers 'Claim 264.67 USDC'; and a cancelled ETH market offers 'Claim refund 60.00 USDC'" width="860" />
</div>

| Contract | Role |
|---|---|
| `PredictionMarket` | Yes/no markets in USDC: create, resolve and cancel (owner), bet, void after a missed deadline (anyone), claim winnings or refunds; 2% fee on the losing pool |
| `SmartAccount` | Per-user account: executes owner-signed batches submitted by the gas payer, or calls from the owner directly |
| `SmartAccountFactory` | Deploys accounts with CREATE2 at a predictable address per owner |
| `MockUSDC` | 6-decimal test token with an open faucet |

| Relayer endpoint | Purpose |
|---|---|
| `GET /health` | Chain id and the gas payer address |
| `POST /accounts` | `{ owner }`: deploy (if needed) and return the owner's smart account |
| `POST /relay` | `{ owner, calls, signature }`: verify, check the allowlist, simulate and submit |

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/PRODUCT.md](docs/PRODUCT.md).

## Security

AAPM is **not audited**. Known contract issues found during the migration are listed in
[SECURITY.md](SECURITY.md#known-issues). All are fixed except one: the market owner still decides every outcome.
Report vulnerabilities as described there.

### Before mainnet

1. Replace owner resolution with an oracle or a dispute process: the owner can still pick a dishonest outcome
   ([SECURITY.md #4](SECURITY.md#known-issues)).
2. Consider ERC-4337 (EntryPoint + paymaster) so users can switch relayers without holding gas; today the owner exit
   path needs the owner key and ETH.
3. Run the relayer key in a KMS or HSM, with per-user rate limits and spend caps.
4. Replace `MockUSDC` with real USDC and get an independent third-party audit.

## Development

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for the workspace layout, commands and tests, and
[docs/DESIGN.md](docs/DESIGN.md) for the app's design language. Architecture rules for contributors and coding
agents are in [CLAUDE.md](CLAUDE.md).

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, and report security issues privately
as described in [SECURITY.md](SECURITY.md).

## License

© AAPM contributors. Licensed under the [MIT License](LICENSE).
