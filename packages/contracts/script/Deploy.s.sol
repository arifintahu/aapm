// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Script, console } from "forge-std/Script.sol";
import { MockUSDC } from "../src/MockUSDC.sol";
import { PredictionMarket } from "../src/PredictionMarket.sol";
import { SmartAccountFactory } from "../src/SmartAccountFactory.sol";

/// @notice Deploys MockUSDC → PredictionMarket → SmartAccountFactory and records the addresses.
/// The factory's gas payer is RELAYER_ADDRESS (the API's sponsor wallet), or the deployer when unset.
/// Writes deployments/<chainId>.json; on the local chain (31337) also deployments/31337.env for the apps and seeds
/// demo markets with some bets so the app has something to show.
///
///   forge script script/Deploy.s.sol:DeployScript --rpc-url localhost --private-key <key> --broadcast
contract DeployScript is Script {
    uint256 internal constant USDC = 1e6;

    function run() external {
        uint256 startBlock = block.number;
        vm.startBroadcast();
        (, address deployer,) = vm.readCallers();
        address relayer = vm.envOr("RELAYER_ADDRESS", deployer);

        MockUSDC usdc = new MockUSDC();
        PredictionMarket market = new PredictionMarket(address(usdc));
        SmartAccountFactory factory = new SmartAccountFactory(relayer);

        if (block.chainid == 31_337) _seed(usdc, market);

        vm.stopBroadcast();

        console.log("MockUSDC:            ", address(usdc));
        console.log("PredictionMarket:    ", address(market));
        console.log("SmartAccountFactory: ", address(factory));
        console.log("Gas payer (relayer): ", relayer);

        _record(deployer, relayer, startBlock, address(usdc), address(market), address(factory));
    }

    /// Demo markets for the local chain. Bets come from the deployer, so pools and odds are not empty.
    function _seed(MockUSDC usdc, PredictionMarket market) internal {
        usdc.approve(address(market), type(uint256).max);

        market.createEvent("Will ETH close above $5,000 on Friday?", 3 days);
        market.placeBet(0, PredictionMarket.Outcome.Yes, 1250 * USDC);
        market.placeBet(0, PredictionMarket.Outcome.No, 830 * USDC);

        market.createEvent("Will the Fed cut rates at the next meeting?", 9 days);
        market.placeBet(1, PredictionMarket.Outcome.Yes, 2400 * USDC);
        market.placeBet(1, PredictionMarket.Outcome.No, 3100 * USDC);

        market.createEvent("Will a spot SOL ETF be approved this quarter?", 21 days);
        market.placeBet(2, PredictionMarket.Outcome.Yes, 640 * USDC);
        market.placeBet(2, PredictionMarket.Outcome.No, 310 * USDC);

        market.createEvent("Will Argentina win the next Copa America?", 45 days);
        market.placeBet(3, PredictionMarket.Outcome.Yes, 180 * USDC);

        market.createEvent("Will it snow in London on Christmas Day?", 2 hours);
    }

    function _record(
        address deployer,
        address relayer,
        uint256 startBlock,
        address usdc,
        address market,
        address factory
    ) internal {
        string memory network = vm.envOr("NETWORK", string("local"));
        string memory key = "deployment";
        vm.serializeString(key, "network", network);
        vm.serializeUint(key, "chainId", block.chainid);
        vm.serializeUint(key, "startBlock", startBlock);
        vm.serializeAddress(key, "deployer", deployer);
        vm.serializeAddress(key, "gasPayer", relayer);
        vm.serializeAddress(key, "mockUSDC", usdc);
        vm.serializeAddress(key, "predictionMarket", market);
        string memory json = vm.serializeAddress(key, "smartAccountFactory", factory);

        string memory base = string.concat(vm.projectRoot(), "/deployments/", vm.toString(block.chainid));
        vm.writeJson(json, string.concat(base, ".json"));

        if (block.chainid == 31_337) {
            // Read by the web app (VITE_*) and the API in the local stack.
            string memory env = string.concat(
                "VITE_MOCK_USDC_ADDRESS=",
                vm.toString(usdc),
                "\nVITE_PREDICTION_MARKET_ADDRESS=",
                vm.toString(market),
                "\nVITE_SMART_ACCOUNT_FACTORY_ADDRESS=",
                vm.toString(factory),
                "\nMOCK_USDC_ADDRESS=",
                vm.toString(usdc),
                "\nPREDICTION_MARKET_ADDRESS=",
                vm.toString(market),
                "\nSMART_ACCOUNT_FACTORY_ADDRESS=",
                vm.toString(factory),
                "\n"
            );
            vm.writeFile(string.concat(base, ".env"), env);
        }
    }
}
