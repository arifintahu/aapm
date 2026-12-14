// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { Base } from "../Base.t.sol";
import { PredictionMarket } from "../../src/PredictionMarket.sol";
import { SmartAccount } from "../../src/SmartAccount.sol";

/// SECURITY.md #2: with nobody on the winning side, the losing pool could never be claimed and went to the owner.
/// Now every stake is refunded and no fee is taken.
contract NoWinnersRefundTest is Base {
    PredictionMarket.Outcome internal constant YES = PredictionMarket.Outcome.Yes;
    PredictionMarket.Outcome internal constant NO = PredictionMarket.Outcome.No;

    function test_noWinners_losersAreRefunded() public {
        uint256 id = _createEvent();
        _bet(alice, id, NO, BET);
        _bet(bob, id, NO, 3 * BET);
        _endAndResolve(id, YES);

        assertEq(market.accumulatedFees(), 0, "no fee without winners");
        vm.prank(alice);
        market.claimWinnings(id);
        vm.prank(bob);
        market.claimWinnings(id);

        assertEq(usdc.balanceOf(alice), START_BALANCE);
        assertEq(usdc.balanceOf(bob), START_BALANCE);
        assertEq(usdc.balanceOf(address(market)), 0);
        vm.expectRevert(bytes("No fees to withdraw"));
        market.withdrawFees();
    }

    function test_noWinners_refundOnlyOnce() public {
        uint256 id = _createEvent();
        _bet(bob, id, NO, BET);
        _endAndResolve(id, YES);

        vm.startPrank(bob);
        market.claimWinnings(id);
        vm.expectRevert(bytes("No winnings to claim"));
        market.claimWinnings(id);
        vm.stopPrank();
    }
}

/// SECURITY.md #4: the owner alone decided whether and how an event resolved. The owner can now cancel an event
/// (everyone is refunded), and if the owner does not resolve within RESOLUTION_WINDOW after the end, anyone can void
/// it, so stakes can never be held hostage by an absent owner.
contract CancelAndVoidTest is Base {
    PredictionMarket.Outcome internal constant YES = PredictionMarket.Outcome.Yes;
    PredictionMarket.Outcome internal constant NO = PredictionMarket.Outcome.No;

    function _status(uint256 id) internal view returns (PredictionMarket.EventStatus) {
        return market.getEvent(id).status;
    }

    function test_cancel_refundsEveryone() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        _bet(alice, id, NO, 2 * BET);
        _bet(bob, id, NO, BET);

        vm.expectEmit(true, false, false, false);
        emit PredictionMarket.EventCancelled(id);
        market.cancelEvent(id);
        assertEq(uint8(_status(id)), uint8(PredictionMarket.EventStatus.Cancelled));

        vm.prank(alice);
        market.claimWinnings(id);
        vm.prank(bob);
        market.claimWinnings(id);
        assertEq(usdc.balanceOf(alice), START_BALANCE);
        assertEq(usdc.balanceOf(bob), START_BALANCE);
        assertEq(market.accumulatedFees(), 0);
    }

    function test_cancel_onlyOwner() public {
        uint256 id = _createEvent();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        market.cancelEvent(id);
    }

    function test_cancel_notAfterResolution() public {
        uint256 id = _createEvent();
        _endAndResolve(id, YES);
        vm.expectRevert(bytes("Event not active"));
        market.cancelEvent(id);
    }

    function test_cancelled_rejectsBetsAndResolution() public {
        uint256 id = _createEvent();
        market.cancelEvent(id);

        vm.prank(alice);
        vm.expectRevert(bytes("Event not active"));
        market.placeBet(id, YES, BET);

        vm.warp(block.timestamp + DURATION);
        vm.expectRevert(bytes("Event already resolved"));
        market.resolveEvent(id, YES);
    }

    function test_void_byAnyoneAfterResolutionWindow() public {
        uint256 id = _createEvent();
        _bet(alice, id, YES, BET);
        _bet(bob, id, NO, BET);

        vm.warp(block.timestamp + DURATION + market.RESOLUTION_WINDOW() - 1);
        vm.prank(bob);
        vm.expectRevert(bytes("Resolution window still open"));
        market.voidEvent(id);

        vm.warp(block.timestamp + 1);
        vm.prank(bob);
        market.voidEvent(id);
        assertEq(uint8(_status(id)), uint8(PredictionMarket.EventStatus.Cancelled));

        vm.prank(alice);
        market.claimWinnings(id);
        assertEq(usdc.balanceOf(alice), START_BALANCE);
    }

    function test_resolve_closedAfterWindow() public {
        uint256 id = _createEvent();
        vm.warp(block.timestamp + DURATION + market.RESOLUTION_WINDOW());
        vm.expectRevert(bytes("Resolution window closed"));
        market.resolveEvent(id, YES);
    }

    function test_void_notWhenResolved() public {
        uint256 id = _createEvent();
        _endAndResolve(id, YES);
        vm.warp(block.timestamp + market.RESOLUTION_WINDOW());
        vm.expectRevert(bytes("Event not active"));
        market.voidEvent(id);
    }

    /// Refunds return exactly what was staked, whatever the mix of bets.
    function testFuzz_cancelRefundsExactStakes(uint96 a1, uint96 a2, uint96 b1) public {
        uint256 x = bound(a1, 1, START_BALANCE / 2);
        uint256 y = bound(a2, 1, START_BALANCE / 2);
        uint256 z = bound(b1, 1, START_BALANCE);
        uint256 id = _createEvent();
        _bet(alice, id, YES, x);
        _bet(alice, id, NO, y);
        _bet(bob, id, YES, z);

        market.cancelEvent(id);
        vm.prank(alice);
        market.claimWinnings(id);
        vm.prank(bob);
        market.claimWinnings(id);

        assertEq(usdc.balanceOf(alice), START_BALANCE);
        assertEq(usdc.balanceOf(bob), START_BALANCE);
        assertEq(usdc.balanceOf(address(market)), 0);
    }
}

/// SECURITY.md #3: only the gas payer could execute, so a relayer outage or a lost relayer key froze every account.
/// The owner can now execute directly (paying their own gas) and move the account to another relayer.
contract OwnerExitTest is Base {
    uint256 internal ownerKey;
    address internal user;
    SmartAccount internal account;

    function setUp() public override {
        super.setUp();
        (user, ownerKey) = makeAddrAndKey("user");
        account = SmartAccount(payable(factory.createSmartAccount(user, bytes32(0))));
        usdc.mint(address(account), START_BALANCE);
    }

    function test_owner_executesWithoutRelayer() public {
        vm.prank(user);
        account.execute(address(usdc), 0, abi.encodeCall(usdc.transfer, (user, BET)));
        assertEq(usdc.balanceOf(user), BET);
        assertEq(account.nonce(), 1, "direct calls advance the nonce like relayed ones");
    }

    function test_owner_executesBatchWithoutRelayer() public {
        address[] memory to = new address[](2);
        uint256[] memory values = new uint256[](2);
        bytes[] memory data = new bytes[](2);
        to[0] = address(usdc);
        to[1] = address(usdc);
        data[0] = abi.encodeCall(usdc.transfer, (user, BET));
        data[1] = abi.encodeCall(usdc.transfer, (alice, BET));

        vm.prank(user);
        account.executeBatch(to, values, data);
        assertEq(usdc.balanceOf(user), BET);
        assertEq(usdc.balanceOf(alice), START_BALANCE + BET);
    }

    function test_directExecute_onlyOwner() public {
        bytes memory data = abi.encodeCall(usdc.transfer, (alice, BET));
        vm.prank(alice);
        vm.expectRevert(bytes("SmartAccount: caller is not the owner"));
        account.execute(address(usdc), 0, data);

        // The relayer cannot use the signature-free path either.
        vm.prank(relayer);
        vm.expectRevert(bytes("SmartAccount: caller is not the owner"));
        account.execute(address(usdc), 0, data);
    }

    function test_owner_switchesRelayer() public {
        address newRelayer = makeAddr("newRelayer");
        vm.prank(user);
        account.changeGasPayer(newRelayer);
        assertEq(account.gasPayer(), newRelayer);

        // The old relayer is locked out of the signed path.
        vm.prank(relayer);
        vm.expectRevert(bytes("SmartAccount: caller is not the gas payer"));
        account.executeTransaction(address(usdc), 0, "", "");
    }

    function test_changeGasPayer_strangerRejected() public {
        vm.prank(alice);
        vm.expectRevert(bytes("SmartAccount: caller is not the owner or gas payer"));
        account.changeGasPayer(alice);
    }
}
