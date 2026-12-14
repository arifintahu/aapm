# Product

## Problem

Prediction markets are a simple idea (bet on a yes/no question) wrapped in crypto friction: install a wallet,
save a seed phrase, buy a gas token, bridge, approve, then bet. Most people stop at step one.

## Users and job

- **Casual predictor**: wants to back an opinion with a small amount of money in under a minute, on a phone.
- **Builder** (this repo's other audience): wants a working reference for social login + smart accounts + gas
  sponsorship, runnable locally.

## What AAPM does

1. Sign in with Google (Web3Auth). Locally, a guest key works without any account.
2. Get a smart account automatically. It holds USDC; there is no gas token to manage.
3. Bet YES or NO. Approve and bet are one signature; the relayer pays gas.
4. When the market resolves, claim winnings in one tap.

## Market rules

- Parimutuel: all bets go into one pool per market. Winners get their stake back plus a share of the losing side,
  proportional to their stake, minus a 2% platform fee on the losing side.
- If nobody bet on the other side, a winning bet only returns the stake.
- If nobody bet on the side that wins, every stake is refunded and no fee is taken.
- Betting closes at the market's end time (chain time). The owner then has 7 days to resolve YES or NO.
- The owner can cancel a market before resolving it, and anyone can void a market the owner did not resolve in time.
  Either way every stake is refunded, without a fee.

## Success metrics (for a pilot)

- Time from landing to first bet (target: under 60 seconds with Google sign-in).
- Share of sign-ins that place a bet.
- Relayer cost per active user per week.

## Non-goals (this version)

- Market creation by users, categories, comments.
- Real-money deployment (see the README's "Before mainnet").
- Order books or early exit before resolution.
