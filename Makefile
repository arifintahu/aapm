# Thin wrappers around the pnpm scripts (see package.json).
.PHONY: up down logs test lint build deploy-testnet

up:
	pnpm local

down:
	pnpm local:down

logs:
	pnpm local:logs

test:
	pnpm test

lint:
	pnpm lint

build:
	pnpm build

deploy-testnet:
	pnpm contracts:deploy $(NETWORK)
