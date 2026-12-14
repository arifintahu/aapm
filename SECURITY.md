# Security

AAPM holds user funds in smart contracts and runs a wallet that pays gas for everyone, so security reports get
priority.

## Reporting a vulnerability

Please **do not open a public issue**. Report privately through
[GitHub security advisories](https://github.com/arifintahu/aapm/security/advisories/new) with a description, the
affected contract or file, and steps or a test that reproduces it. You should get a reply within a few days.

## Status

- A demo: it runs on a local chain and can be deployed to testnets with mock USDC. No mainnet deployment.
- Not audited. The contracts are tested (unit + fuzz) but have not had a security review.

## Known issues

Found while migrating to Foundry (2026-12-14). Fixed issues have regression tests in
`packages/contracts/test/audit/` (`WithdrawFees.t.sol`, `OpenIssues.t.sol`).

| # | Severity | Where | Issue |
|---|---|---|---|
| 1 | High | `PredictionMarket.withdrawFees` | **Fixed.** Counted only *active* events as locked, so after resolution the owner could withdraw winners' unclaimed payouts as fees. Fees are now booked at resolution (`accumulatedFees`) and only that amount is withdrawable. Regression: `test/audit/WithdrawFees.t.sol`. |
| 2 | Medium | `PredictionMarket.claimWinnings` | **Fixed.** If nobody bet on the winning side, the losing pool could never be claimed and went to the owner as fees. Now every stake is refunded through `claimWinnings` and no fee is booked. |
| 3 | Medium | `SmartAccount` | **Fixed.** Only the gas payer could execute, so a relayer outage or lost relayer key froze every account. The owner can now call `execute` / `executeBatch` directly (paying their own gas) and `changeGasPayer` to move to another relayer. Using this path needs the owner key and some ETH; the app has no button for it, so it is done with a wallet or `cast`. Accounts deployed before this fix do not have it. |
| 4 | Medium | `PredictionMarket` | **Mitigated.** The owner can `cancelEvent` (full refunds), and if the owner does not resolve within `RESOLUTION_WINDOW` (7 days) after the end, anyone can `voidEvent` and every stake is refunded, so an absent owner can no longer lock funds. **Still open:** the owner alone picks the outcome; a dishonest resolution needs an oracle or dispute process to prevent. |
| 5 | Low | `PredictionMarket.withdrawFees` | **Fixed** with #1: no longer loops over every event. |
| 6 | Info | `MockUSDC.faucet` / `faucetTo` | **By design.** Anyone can mint test tokens: that is the token's purpose on a local chain or testnet. Never deploy it next to real value. |

The relayer API only sponsors the app's own calls (approve the market, bet, claim winnings or refunds, void an
abandoned event, faucet into the caller's own account). It checks the owner's signature before spending gas. See `apps/api/src/relayer/policy.ts`.
