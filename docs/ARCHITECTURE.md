# Architecture

## Components

| Package | What it is | Talks to |
|---|---|---|
| `packages/contracts` | Foundry project + `@aapm/contracts` (typed ABIs, deployment records) | – |
| `apps/api` | Stateless relayer (Fastify + viem) holding the sponsor wallet | Chain (RPC) |
| `apps/web` | Vite + React client | Chain (reads), API (writes), Web3Auth (login) |

## A bet, end to end

```
 web                          chain                          api (relayer)
  │ sign in (guest / Web3Auth) │                                 │
  │──── POST /accounts {owner} ───────────────────────────────►  │ getSmartAccountAddress(owner, 0)
  │                            │ ◄──────── createSmartAccount ── │ (only if no code yet)
  │ nonce(), getBatchTransactionHash([usdc, market], …, nonce)   │
  │ ──── read ───────────────► │                                 │
  │ signer.signHash(hash)  (personal_sign, no gas)               │
  │──── POST /relay {owner, calls, signature} ─────────────────► │ policy: approve(market) + placeBet ✓
  │                            │ ◄──── read hash, recover signer │ signature == owner ✓
  │                            │ ◄──── simulate + executeBatch ─ │ pays gas
  │ ◄──────────────────────────────────────────── { txHash } ─── │
  │ waitForTransactionReceipt, refresh reads                     │
```

The account address is in the EIP-712 domain and the nonce is in the hash, so a signature is good for one
account, one nonce and one exact batch. The relayer serializes its own sends to keep its nonce in order.

## Trust model

- **Users trust the relayer for gasless convenience only.** It cannot move funds without a fresh owner signature.
  If it goes down, owners can call their account directly (paying gas) or point it at another relayer
  (SECURITY.md #3).
- **The sponsor wallet trusts nobody.** It pays only for allow-listed calls with a valid owner signature, after a
  successful simulation, under a per-IP rate limit.
- **Users trust the market owner** to resolve honestly (SECURITY.md #4, still open). They do not have to trust the
  owner to show up: an event left unresolved 7 days after it ends can be voided by anyone, refunding every stake.
  `withdrawFees` can only take booked fees, never stakes or unclaimed winnings (SECURITY.md #1).

## Configuration

Addresses resolve in this order in both apps: explicit env var → committed `deployments/<chainId>.json` →
`LOCAL_DEPLOYMENT` (deterministic Anvil addresses) on chain 31337. See each app's `.env.example`.

## Local stack (`docker-compose.yml`)

`anvil` → `deployer` (one-shot: `forge script --broadcast --slow`, seeds markets, writes `/artifacts/local.env`,
copies build output for the explorer) → `api` + `explorer` → `web`. The deployer runs with `--slow` because
broadcasting the seed transactions in parallel can drop one and stall the rest behind a nonce gap.
