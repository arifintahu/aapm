// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { MessageHashUtils } from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import { Base } from "./Base.t.sol";
import { PredictionMarket } from "../src/PredictionMarket.sol";
import { MockUSDC } from "../src/MockUSDC.sol";
import { SmartAccount } from "../src/SmartAccount.sol";

contract SmartAccountTest is Base {
    uint256 internal ownerKey;
    address internal user;
    SmartAccount internal account;

    function setUp() public override {
        super.setUp();
        (user, ownerKey) = makeAddrAndKey("user");
        account = SmartAccount(payable(factory.createSmartAccount(user, bytes32(0))));
        usdc.mint(address(account), START_BALANCE);
        market.createEvent("Will it rain tomorrow?", DURATION);
    }

    /// Wallet-style signature over the account's hash: personal_sign (prefixed) or a raw digest signature.
    function _sign(uint256 key, bytes32 hash, bool prefixed) internal pure returns (bytes memory) {
        bytes32 digest = prefixed ? MessageHashUtils.toEthSignedMessageHash(hash) : hash;
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    function _betCalls(uint256 amount)
        internal
        view
        returns (address[] memory to, uint256[] memory values, bytes[] memory data)
    {
        to = new address[](2);
        values = new uint256[](2);
        data = new bytes[](2);
        to[0] = address(usdc);
        data[0] = abi.encodeCall(usdc.approve, (address(market), amount));
        to[1] = address(market);
        data[1] = abi.encodeCall(market.placeBet, (0, PredictionMarket.Outcome.Yes, amount));
    }

    // --- Factory ---

    function test_factory_predictsAddress() public {
        (address other,) = makeAddrAndKey("other");
        address predicted = factory.getSmartAccountAddress(other, bytes32(0));
        address created = factory.createSmartAccount(other, bytes32(0));
        assertEq(created, predicted);
        assertTrue(factory.isValidSmartAccount(created));
        assertEq(SmartAccount(payable(created)).owner(), other);
        assertEq(SmartAccount(payable(created)).gasPayer(), relayer);
        assertEq(factory.getUserSmartAccountCount(other), 1);
    }

    function test_factory_revertsOnDuplicate() public {
        vm.expectRevert(bytes("Factory: smart account creation failed"));
        factory.createSmartAccount(user, bytes32(0));
    }

    function test_factory_updateGasPayer_onlyOwner() public {
        vm.prank(alice);
        vm.expectRevert();
        factory.updateDefaultGasPayer(alice);
    }

    // --- Single transaction ---

    function test_execute_withPersonalSign() public {
        bytes memory data = abi.encodeCall(usdc.approve, (address(market), BET));
        bytes32 hash = account.getTransactionHash(address(usdc), 0, data, account.nonce());

        vm.prank(relayer);
        account.executeTransaction(address(usdc), 0, data, _sign(ownerKey, hash, true));

        assertEq(usdc.allowance(address(account), address(market)), BET);
        assertEq(account.nonce(), 1);
    }

    function test_execute_withRawDigestSignature() public {
        bytes memory data = abi.encodeCall(MockUSDC.faucetTo, (user));
        bytes32 hash = account.getTransactionHash(address(usdc), 0, data, account.nonce());

        vm.prank(relayer);
        account.executeTransaction(address(usdc), 0, data, _sign(ownerKey, hash, false));
        assertEq(usdc.balanceOf(user), 1000 * USDC);
    }

    function test_execute_onlyGasPayer() public {
        bytes memory data = abi.encodeCall(usdc.approve, (address(market), BET));
        bytes32 hash = account.getTransactionHash(address(usdc), 0, data, account.nonce());
        bytes memory sig = _sign(ownerKey, hash, true);

        vm.prank(alice);
        vm.expectRevert(bytes("SmartAccount: caller is not the gas payer"));
        account.executeTransaction(address(usdc), 0, data, sig);
    }

    function test_execute_rejectsOtherSigner() public {
        (, uint256 mallory) = makeAddrAndKey("mallory");
        bytes memory data = abi.encodeCall(usdc.transfer, (alice, START_BALANCE));
        bytes32 hash = account.getTransactionHash(address(usdc), 0, data, account.nonce());

        vm.prank(relayer);
        vm.expectRevert(bytes("SmartAccount: invalid signature"));
        account.executeTransaction(address(usdc), 0, data, _sign(mallory, hash, true));
    }

    function test_execute_rejectsReplay() public {
        bytes memory data = abi.encodeCall(usdc.transfer, (alice, BET));
        bytes32 hash = account.getTransactionHash(address(usdc), 0, data, account.nonce());
        bytes memory sig = _sign(ownerKey, hash, true);

        vm.startPrank(relayer);
        account.executeTransaction(address(usdc), 0, data, sig);
        vm.expectRevert(bytes("SmartAccount: invalid signature"));
        account.executeTransaction(address(usdc), 0, data, sig);
        vm.stopPrank();
        assertEq(usdc.balanceOf(alice), START_BALANCE + BET);
    }

    /// The EIP-712 domain includes the account address: a signature for one account is useless on another.
    function test_execute_rejectsSignatureForAnotherAccount() public {
        SmartAccount second = SmartAccount(payable(factory.createSmartAccount(user, bytes32(uint256(1)))));
        bytes memory data = abi.encodeCall(usdc.transfer, (alice, BET));
        bytes32 hash = account.getTransactionHash(address(usdc), 0, data, 0);

        vm.prank(relayer);
        vm.expectRevert(bytes("SmartAccount: invalid signature"));
        second.executeTransaction(address(usdc), 0, data, _sign(ownerKey, hash, true));
    }

    function test_execute_revertsWhenCallFails() public {
        bytes memory data = abi.encodeCall(usdc.transfer, (alice, START_BALANCE + 1));
        bytes32 hash = account.getTransactionHash(address(usdc), 0, data, account.nonce());

        vm.prank(relayer);
        vm.expectRevert(bytes("SmartAccount: transaction execution failed"));
        account.executeTransaction(address(usdc), 0, data, _sign(ownerKey, hash, true));
        assertEq(account.nonce(), 0, "failed call must not consume the nonce");
    }

    // --- Batch: the app's approve + placeBet flow ---

    function test_batch_approveAndBet() public {
        (address[] memory to, uint256[] memory values, bytes[] memory data) = _betCalls(BET);
        bytes32 hash = account.getBatchTransactionHash(to, values, data, account.nonce());

        vm.prank(relayer);
        account.executeBatchTransaction(to, values, data, _sign(ownerKey, hash, true));

        assertEq(usdc.balanceOf(address(account)), START_BALANCE - BET);
        PredictionMarket.Bet[] memory bets = market.getUserEventBets(0, address(account));
        assertEq(bets.length, 1);
        assertEq(bets[0].bettor, address(account));
        assertEq(account.nonce(), 1);
    }

    function test_batch_isAtomic() public {
        (address[] memory to, uint256[] memory values, bytes[] memory data) = _betCalls(START_BALANCE + 1);
        bytes32 hash = account.getBatchTransactionHash(to, values, data, account.nonce());

        vm.prank(relayer);
        vm.expectRevert(bytes("SmartAccount: batch transaction failed"));
        account.executeBatchTransaction(to, values, data, _sign(ownerKey, hash, true));
        assertEq(usdc.allowance(address(account), address(market)), 0, "approve must roll back");
    }

    function test_batch_revertsOnLengthMismatch() public {
        (address[] memory to,, bytes[] memory data) = _betCalls(BET);
        uint256[] memory values = new uint256[](1);
        vm.prank(relayer);
        vm.expectRevert(bytes("SmartAccount: arrays length mismatch"));
        account.executeBatchTransaction(to, values, data, "");
    }

    /// A signed batch binds every target and calldata: changing one call invalidates the signature.
    function testFuzz_batch_signatureBindsCalls(uint256 amount) public {
        amount = bound(amount, 1, BET);
        (address[] memory to, uint256[] memory values, bytes[] memory data) = _betCalls(BET);
        bytes memory sig = _sign(ownerKey, account.getBatchTransactionHash(to, values, data, 0), true);

        data[1] = abi.encodeCall(market.placeBet, (0, PredictionMarket.Outcome.No, amount));
        vm.prank(relayer);
        vm.expectRevert(bytes("SmartAccount: invalid signature"));
        account.executeBatchTransaction(to, values, data, sig);
    }

    // --- Admin ---

    function test_changeGasPayer_onlyOwnerOrGasPayer() public {
        vm.prank(alice);
        vm.expectRevert(bytes("SmartAccount: caller is not the owner or gas payer"));
        account.changeGasPayer(alice);

        vm.prank(relayer);
        account.changeGasPayer(alice);
        assertEq(account.gasPayer(), alice);
    }
}
