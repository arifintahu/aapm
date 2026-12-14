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

Found while migrating to Foundry (2026-12-14). Contract logic was intentionally left unchanged; each needs a
decision on the intended behaviour before it is fixed.

| # | Severity | Where | Issue |
|---|---|---|---|
| 1 | High | `PredictionMarket.withdrawFees` | Counts only *active* events as locked. Once an event resolves, every unclaimed winning is treated as a fee, so the owner can withdraw winners' payouts before they claim. |
| 2 | Medium | `PredictionMarket.claimWinnings` | If nobody bet on the winning side, the losing pool can never be claimed; it is only reachable through `withdrawFees`. No refund or cancel path exists. |
| 3 | Medium | `SmartAccount` | Only the gas payer can execute. If the relayer is down or its key is lost, owners cannot move their funds; there is no owner-direct path or recovery. |
| 4 | Medium | `PredictionMarket` | The owner alone resolves outcomes, with no dispute window or oracle. |
| 5 | Low | `PredictionMarket.withdrawFees` | Loops over every event ever created: gas grows without bound. |
| 6 | Info | `MockUSDC.faucet` / `faucetTo` | Anyone can mint test tokens. Expected for a testnet mock; never deploy it next to real value. |

The relayer API only sponsors the app's own calls (approve the market, bet, claim, faucet into the caller's own
account). It checks the owner's signature before spending gas. See `apps/api/src/relayer/policy.ts`.
