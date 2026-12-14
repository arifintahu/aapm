// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { MockUSDC } from "../src/MockUSDC.sol";
import { PredictionMarket } from "../src/PredictionMarket.sol";
import { SmartAccount } from "../src/SmartAccount.sol";
import { SmartAccountFactory } from "../src/SmartAccountFactory.sol";

/// @notice Deploys the full system: token, market, account factory with `relayer` as gas payer.
abstract contract Base is Test {
    uint256 internal constant USDC = 1e6;
    uint256 internal constant START_BALANCE = 10_000 * USDC;
    uint256 internal constant BET = 100 * USDC;
    uint256 internal constant DURATION = 1 days;

    MockUSDC internal usdc;
    PredictionMarket internal market;
    SmartAccountFactory internal factory;

    address internal owner = address(this);
    address internal relayer = makeAddr("relayer");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");

    function setUp() public virtual {
        usdc = new MockUSDC();
        market = new PredictionMarket(address(usdc));
        factory = new SmartAccountFactory(relayer);

        _fund(alice);
        _fund(bob);
    }

    function _fund(address user) internal {
        usdc.mint(user, START_BALANCE);
        vm.prank(user);
        usdc.approve(address(market), type(uint256).max);
    }

    function _createEvent() internal returns (uint256 eventId) {
        eventId = market.eventCounter();
        market.createEvent("Will it rain tomorrow?", DURATION);
    }

    function _bet(address user, uint256 eventId, PredictionMarket.Outcome side, uint256 amount) internal {
        vm.prank(user);
        market.placeBet(eventId, side, amount);
    }

    function _endAndResolve(uint256 eventId, PredictionMarket.Outcome result) internal {
        vm.warp(block.timestamp + DURATION);
        market.resolveEvent(eventId, result);
    }
}
