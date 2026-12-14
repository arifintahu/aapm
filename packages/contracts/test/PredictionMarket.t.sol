// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { Base } from "./Base.t.sol";
import { PredictionMarket } from "../src/PredictionMarket.sol";

contract PredictionMarketTest is Base {
    PredictionMarket.Outcome internal constant YES = PredictionMarket.Outcome.Yes;
    PredictionMarket.Outcome internal constant NO = PredictionMarket.Outcome.No;
    PredictionMarket.Outcome internal constant NONE = PredictionMarket.Outcome.None;

    // --- Event creation ---

    function test_createEvent() public {
        vm.expectEmit(true, false, false, true);
        emit PredictionMarket.EventCreated(0, "Will it rain tomorrow?", block.timestamp + DURATION);
        _createEvent();

        assertEq(market.eventCounter(), 1);
        PredictionMarket.Event memory e = market.getEvent(0);
        assertEq(e.question, "Will it rain tomorrow?");
        assertEq(e.endTime, block.timestamp + DURATION);
        assertEq(uint8(e.status), uint8(PredictionMarket.EventStatus.Active));
    }

    function test_createEvent_revertsOnEmptyQuestion() public {
        vm.expectRevert(bytes("Question cannot be empty"));
        market.createEvent("", DURATION);
    }

    function test_createEvent_revertsOnZeroDuration() public {
        vm.expectRevert(bytes("Duration must be positive"));
        market.createEvent("Question", 0);
    }

    function test_createEvent_onlyOwner() public {
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        market.createEvent("Question", DURATION);
    }

    // --- Betting ---

    function test_placeBet() public {
        uint256 id = _createEvent();
        vm.expectEmit(true, true, false, true);
        emit PredictionMarket.BetPlaced(id, alice, YES, BET);
        _bet(alice, id, YES, BET);

        PredictionMarket.Event memory e = market.getEvent(id);
        assertEq(e.totalYesBets, BET);
        assertEq(e.totalPool, BET);
        assertEq(usdc.balanceOf(address(market)), BET);
        assertEq(market.getEventBetCount(id), 1);
    }

    function test_placeBet_bothSides() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        _bet(bob, id, NO, BET);

        PredictionMarket.Event memory e = market.getEvent(id);
        assertEq(e.totalYesBets, BET);
        assertEq(e.totalNoBets, BET);
        assertEq(e.totalPool, 2 * BET);
    }

    function test_placeBet_revertsOnMissingEvent() public {
        vm.prank(alice);
        vm.expectRevert(bytes("Event does not exist"));
        market.placeBet(999, YES, BET);
    }

    function test_placeBet_revertsOnInvalidPrediction() public {
        uint256 id = _createEvent();
        vm.prank(alice);
        vm.expectRevert(bytes("Invalid prediction"));
        market.placeBet(id, NONE, BET);
    }

    function test_placeBet_revertsOnZeroAmount() public {
        uint256 id = _createEvent();
        vm.prank(alice);
        vm.expectRevert(bytes("Amount must be positive"));
        market.placeBet(id, YES, 0);
    }

    function test_placeBet_revertsAfterEnd() public {
        uint256 id = _createEvent();
        vm.warp(block.timestamp + DURATION);
        vm.prank(alice);
        vm.expectRevert(bytes("Event has ended"));
        market.placeBet(id, YES, BET);
    }

    // --- Resolution ---

    function test_resolveEvent() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        vm.warp(block.timestamp + DURATION);

        vm.expectEmit(true, false, false, true);
        emit PredictionMarket.EventResolved(id, YES);
        market.resolveEvent(id, YES);

        PredictionMarket.Event memory e = market.getEvent(id);
        assertEq(uint8(e.status), uint8(PredictionMarket.EventStatus.Resolved));
        assertEq(uint8(e.result), uint8(YES));
    }

    function test_resolveEvent_revertsBeforeEnd() public {
        uint256 id = _createEvent();
        vm.expectRevert(bytes("Event has not ended yet"));
        market.resolveEvent(id, YES);
    }

    function test_resolveEvent_revertsOnInvalidResult() public {
        uint256 id = _createEvent();
        vm.warp(block.timestamp + DURATION);
        vm.expectRevert(bytes("Invalid result"));
        market.resolveEvent(id, NONE);
    }

    function test_resolveEvent_revertsTwice() public {
        uint256 id = _createEvent();
        _endAndResolve(id, YES);
        vm.expectRevert(bytes("Event already resolved"));
        market.resolveEvent(id, NO);
    }

    function test_resolveEvent_onlyOwner() public {
        uint256 id = _createEvent();
        vm.warp(block.timestamp + DURATION);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        market.resolveEvent(id, YES);
    }

    // --- Claiming ---

    function test_claimWinnings_paysStakePlusShareOfLosingPoolMinusFee() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        _bet(bob, id, NO, BET);
        _endAndResolve(id, YES);

        uint256 fee = (BET * market.PLATFORM_FEE()) / market.BASIS_POINTS(); // 2% of the losing pool
        uint256 expected = BET + BET - fee;

        vm.expectEmit(true, true, false, true);
        emit PredictionMarket.WinningsClaimed(id, alice, expected);
        vm.prank(alice);
        market.claimWinnings(id);

        assertEq(usdc.balanceOf(alice), START_BALANCE - BET + expected);
        assertEq(usdc.balanceOf(address(market)), fee);
    }

    function test_claimWinnings_revertsTwice() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        _bet(bob, id, NO, BET);
        _endAndResolve(id, YES);

        vm.startPrank(alice);
        market.claimWinnings(id);
        vm.expectRevert(bytes("No winnings to claim"));
        market.claimWinnings(id);
        vm.stopPrank();
    }

    function test_claimWinnings_revertsWhenUnresolved() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        vm.prank(alice);
        vm.expectRevert(bytes("Event not resolved"));
        market.claimWinnings(id);
    }

    function test_claimWinnings_revertsForLoser() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        _bet(bob, id, NO, BET);
        _endAndResolve(id, YES);
        vm.prank(bob);
        vm.expectRevert(bytes("No winnings to claim"));
        market.claimWinnings(id);
    }

    /// Winners together never receive more than the pool, and what stays behind is exactly the platform fee
    /// (up to rounding dust of at most one unit per winning bet).
    function testFuzz_payoutsNeverExceedPool(uint96 yesA, uint96 yesB, uint96 no) public {
        uint256 a = bound(yesA, 1, START_BALANCE);
        uint256 b = bound(yesB, 1, START_BALANCE);
        uint256 n = bound(no, 1, START_BALANCE);
        address carol = makeAddr("carol");
        _fund(carol);

        uint256 id = _createEvent();
        _bet(alice, id, YES, a);
        _bet(carol, id, YES, b);
        _bet(bob, id, NO, n);
        _endAndResolve(id, YES);

        vm.prank(alice);
        market.claimWinnings(id);
        vm.prank(carol);
        market.claimWinnings(id);

        uint256 fee = (n * market.PLATFORM_FEE()) / market.BASIS_POINTS();
        uint256 left = usdc.balanceOf(address(market));
        assertGe(left, fee, "paid out more than pool minus fee");
        assertLe(left, fee + 2, "more than rounding dust left behind");
    }

    // --- Views ---

    function test_calculatePotentialWinnings() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        assertGt(market.calculatePotentialWinnings(id, NO, BET), BET);
        // No opposing bets yet: you would only get your stake back.
        assertEq(market.calculatePotentialWinnings(id, YES, BET), BET);
    }

    function test_getUserEventBets() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        _bet(alice, id, NO, 2 * BET);

        PredictionMarket.Bet[] memory bets = market.getUserEventBets(id, alice);
        assertEq(bets.length, 2);
        assertEq(bets[0].amount, BET);
        assertEq(uint8(bets[0].prediction), uint8(YES));
        assertEq(bets[1].amount, 2 * BET);
        assertEq(uint8(bets[1].prediction), uint8(NO));
    }
}
