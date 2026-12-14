// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Base } from "../Base.t.sol";
import { PredictionMarket } from "../../src/PredictionMarket.sol";

/// SECURITY.md #1: `withdrawFees` treated every token not locked in an *active* event as a fee, so after resolution
/// the owner could withdraw winners' unclaimed payouts. Fees must be exactly 2% of each resolved losing pool.
contract WithdrawFeesTest is Base {
    PredictionMarket.Outcome internal constant YES = PredictionMarket.Outcome.Yes;
    PredictionMarket.Outcome internal constant NO = PredictionMarket.Outcome.No;

    function _fee(uint256 losingPool) internal view returns (uint256) {
        return (losingPool * market.PLATFORM_FEE()) / market.BASIS_POINTS();
    }

    function test_withdrawFees_cannotTakeUnclaimedWinnings() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        _bet(bob, id, NO, BET);
        _endAndResolve(id, YES);

        uint256 ownerBefore = usdc.balanceOf(owner);
        market.withdrawFees();
        assertEq(usdc.balanceOf(owner) - ownerBefore, _fee(BET), "owner took more than the fee");

        // The winner can still claim in full after the owner withdrew.
        vm.prank(alice);
        market.claimWinnings(id);
        assertEq(usdc.balanceOf(alice), START_BALANCE - BET + 2 * BET - _fee(BET));
    }

    function test_withdrawFees_onlyOncePerFee() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        _bet(bob, id, NO, BET);
        _endAndResolve(id, YES);

        market.withdrawFees();
        vm.expectRevert(bytes("No fees to withdraw"));
        market.withdrawFees();
    }

    function test_withdrawFees_nothingBeforeResolution() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        _bet(bob, id, NO, BET);
        vm.expectRevert(bytes("No fees to withdraw"));
        market.withdrawFees();
    }

    function test_withdrawFees_accruesAcrossEvents() public {
        uint256 a = _createEvent();
        uint256 b = _createEvent();
        _bet(alice, a, YES, BET);
        _bet(bob, a, NO, 3 * BET);
        _bet(alice, b, NO, 2 * BET);
        _bet(bob, b, YES, 5 * BET);
        vm.warp(block.timestamp + DURATION);
        market.resolveEvent(a, YES); // losing pool 300
        market.resolveEvent(b, NO); // losing pool 500

        assertEq(market.accumulatedFees(), _fee(3 * BET) + _fee(5 * BET));
        uint256 ownerBefore = usdc.balanceOf(owner);
        market.withdrawFees();
        assertEq(usdc.balanceOf(owner) - ownerBefore, _fee(3 * BET) + _fee(5 * BET));
        assertEq(market.accumulatedFees(), 0);
    }

    /// Unchanged behaviour (SECURITY.md #2, still open): with nobody on the winning side no one can claim, so the
    /// whole losing pool stays withdrawable by the owner, as before this fix.
    function test_withdrawFees_noWinnersPoolGoesToFees() public {
        uint256 id = _createEvent();
        _bet(bob, id, NO, BET);
        _endAndResolve(id, YES);

        assertEq(market.accumulatedFees(), BET);
        market.withdrawFees();
        assertEq(usdc.balanceOf(address(market)), 0);
    }

    /// Whatever the bets and whenever the owner withdraws, every winner can still claim and the market never pays
    /// out more than it holds.
    function testFuzz_withdrawFeesNeverBlocksClaims(
        uint96 yesA,
        uint96 yesB,
        uint96 no,
        bool yesWins,
        bool earlyWithdraw
    ) public {
        uint256 a = bound(yesA, 1, START_BALANCE - BET); // alice also bets BET on the open event
        uint256 b = bound(yesB, 1, START_BALANCE);
        uint256 n = bound(no, 1, START_BALANCE);
        address carol = makeAddr("carol");
        _fund(carol);

        uint256 id = _createEvent();
        _bet(alice, id, YES, a);
        _bet(carol, id, YES, b);
        _bet(bob, id, NO, n);
        // A second, still active event must stay fully backed too.
        uint256 open = _createEvent();
        _bet(alice, open, NO, BET);

        _endAndResolve(id, yesWins ? YES : NO);
        uint256 losing = yesWins ? n : a + b;
        assertEq(market.accumulatedFees(), _fee(losing));

        if (earlyWithdraw && _fee(losing) > 0) market.withdrawFees();

        if (yesWins) {
            vm.prank(alice);
            market.claimWinnings(id);
            vm.prank(carol);
            market.claimWinnings(id);
        } else {
            vm.prank(bob);
            market.claimWinnings(id);
        }

        if (!earlyWithdraw && _fee(losing) > 0) market.withdrawFees();

        // Left behind: the open event's stake plus at most one unit of rounding dust per winning bet.
        uint256 left = usdc.balanceOf(address(market));
        assertGe(left, BET, "open event no longer fully backed");
        assertLe(left, BET + 2, "more than rounding dust left behind");
    }
}
