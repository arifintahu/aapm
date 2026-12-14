# Contributing

Thanks for helping. A few things keep changes easy to review:

1. Open an issue first for anything bigger than a small fix, so we agree on the approach.
2. Branch from `main` with a name like `feat/<slug>` or `fix/<slug>`, and use
   [Conventional Commits](https://www.conventionalcommits.org) (`fix(contracts): ...`).
3. Follow the architecture and coding standards in [CLAUDE.md](CLAUDE.md). Changes to fund-moving contract code
   or to the relayer's call policy need tests; contract math and bounds need fuzz tests.
4. Before opening a PR, make sure these pass (see [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)):
   `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
5. In the PR, say what changed, why, and how you verified it.

Security issues: please follow [SECURITY.md](SECURITY.md) instead of opening an issue.
