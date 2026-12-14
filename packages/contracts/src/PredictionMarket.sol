// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title PredictionMarket
 * @dev A simple prediction market contract for binary outcomes
 */
contract PredictionMarket is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum EventStatus {
        Active,
        Resolved,
        /// Cancelled by the owner, or voided by anyone once the owner missed the resolution window. Every stake is
        /// refunded through claimWinnings and no fee is taken.
        Cancelled
    }
    enum Outcome {
        None,
        Yes,
        No
    }

    struct Event {
        string question;
        uint256 endTime;
        EventStatus status;
        Outcome result;
        uint256 totalYesBets;
        uint256 totalNoBets;
        uint256 totalPool;
    }

    struct Bet {
        uint256 eventId;
        address bettor;
        Outcome prediction;
        uint256 amount;
        bool claimed;
    }

    IERC20 public immutable bettingToken;
    uint256 public eventCounter;
    uint256 public constant PLATFORM_FEE = 200; // 2% in basis points
    uint256 public constant BASIS_POINTS = 10_000;
    /// @notice How long after `endTime` the owner has to resolve. After that the event can only be voided.
    uint256 public constant RESOLUTION_WINDOW = 7 days;
    /// @notice Platform fees earned by resolved events and not yet withdrawn. Only this amount is withdrawable:
    /// everything else the market holds backs active bets or unclaimed winnings.
    uint256 public accumulatedFees;

    mapping(uint256 => Event) public events;
    mapping(uint256 => Bet[]) public eventBets;
    mapping(address => uint256[]) public userBets;
    mapping(uint256 => mapping(address => uint256[])) public userEventBets;

    event EventCreated(uint256 indexed eventId, string question, uint256 endTime);
    event BetPlaced(uint256 indexed eventId, address indexed bettor, Outcome prediction, uint256 amount);
    event EventResolved(uint256 indexed eventId, Outcome result);
    event WinningsClaimed(uint256 indexed eventId, address indexed winner, uint256 amount);
    event FeesWithdrawn(address indexed to, uint256 amount);
    event EventCancelled(uint256 indexed eventId);

    constructor(address _bettingToken) Ownable(msg.sender) {
        require(_bettingToken != address(0), "Invalid token address");
        bettingToken = IERC20(_bettingToken);
    }

    /**
     * @dev Create a new prediction event
     * @param question The question for the prediction
     * @param duration Duration in seconds from now
     */
    function createEvent(string memory question, uint256 duration) external onlyOwner {
        require(bytes(question).length > 0, "Question cannot be empty");
        require(duration > 0, "Duration must be positive");

        uint256 eventId = eventCounter++;
        uint256 endTime = block.timestamp + duration;

        events[eventId] = Event({
            question: question,
            endTime: endTime,
            status: EventStatus.Active,
            result: Outcome.None,
            totalYesBets: 0,
            totalNoBets: 0,
            totalPool: 0
        });

        emit EventCreated(eventId, question, endTime);
    }

    /**
     * @dev Place a bet on an event
     * @param eventId The ID of the event
     * @param prediction The predicted outcome (Yes or No)
     * @param amount The amount to bet
     */
    function placeBet(uint256 eventId, Outcome prediction, uint256 amount) external nonReentrant {
        require(eventId < eventCounter, "Event does not exist");
        require(prediction == Outcome.Yes || prediction == Outcome.No, "Invalid prediction");
        require(amount > 0, "Amount must be positive");

        Event storage eventData = events[eventId];
        require(eventData.status == EventStatus.Active, "Event not active");
        require(block.timestamp < eventData.endTime, "Event has ended");

        // Transfer tokens from user
        bettingToken.safeTransferFrom(msg.sender, address(this), amount);

        // Create bet record
        Bet memory newBet =
            Bet({ eventId: eventId, bettor: msg.sender, prediction: prediction, amount: amount, claimed: false });

        eventBets[eventId].push(newBet);
        userBets[msg.sender].push(eventBets[eventId].length - 1);
        userEventBets[eventId][msg.sender].push(eventBets[eventId].length - 1);

        // Update event totals
        if (prediction == Outcome.Yes) {
            eventData.totalYesBets += amount;
        } else {
            eventData.totalNoBets += amount;
        }
        eventData.totalPool += amount;

        emit BetPlaced(eventId, msg.sender, prediction, amount);
    }

    /**
     * @dev Resolve an event with the final outcome
     * @param eventId The ID of the event
     * @param result The final outcome
     */
    function resolveEvent(uint256 eventId, Outcome result) external onlyOwner {
        require(eventId < eventCounter, "Event does not exist");
        require(result == Outcome.Yes || result == Outcome.No, "Invalid result");

        Event storage eventData = events[eventId];
        require(eventData.status == EventStatus.Active, "Event already resolved");
        require(block.timestamp >= eventData.endTime, "Event has not ended yet");
        require(block.timestamp < eventData.endTime + RESOLUTION_WINDOW, "Resolution window closed");

        eventData.status = EventStatus.Resolved;
        eventData.result = result;

        // Book the fee now, from the same pools claimWinnings pays out of. With no winning bets every stake is
        // refunded instead, so no fee is taken.
        uint256 winningPool = result == Outcome.Yes ? eventData.totalYesBets : eventData.totalNoBets;
        uint256 losingPool = result == Outcome.Yes ? eventData.totalNoBets : eventData.totalYesBets;
        if (winningPool > 0) accumulatedFees += (losingPool * PLATFORM_FEE) / BASIS_POINTS;

        emit EventResolved(eventId, result);
    }

    /**
     * @dev Cancel an event that has not been resolved (only owner). Every bettor can reclaim their stake.
     * @param eventId The ID of the event
     */
    function cancelEvent(uint256 eventId) external onlyOwner {
        _cancel(eventId);
    }

    /**
     * @dev Void an event the owner did not resolve within RESOLUTION_WINDOW after it ended. Callable by anyone, so
     * stakes cannot be held hostage by an absent owner. Every bettor can reclaim their stake.
     * @param eventId The ID of the event
     */
    function voidEvent(uint256 eventId) external {
        require(eventId < eventCounter, "Event does not exist");
        require(block.timestamp >= events[eventId].endTime + RESOLUTION_WINDOW, "Resolution window still open");
        _cancel(eventId);
    }

    function _cancel(uint256 eventId) internal {
        require(eventId < eventCounter, "Event does not exist");
        Event storage eventData = events[eventId];
        require(eventData.status == EventStatus.Active, "Event not active");

        eventData.status = EventStatus.Cancelled;
        emit EventCancelled(eventId);
    }

    /**
     * @dev Claim winnings for a specific event
     * @param eventId The ID of the event
     */
    function claimWinnings(uint256 eventId) external nonReentrant {
        require(eventId < eventCounter, "Event does not exist");

        Event storage eventData = events[eventId];
        require(eventData.status != EventStatus.Active, "Event not resolved");

        uint256 winningPool = eventData.result == Outcome.Yes ? eventData.totalYesBets : eventData.totalNoBets;
        uint256 losingPool = eventData.result == Outcome.Yes ? eventData.totalNoBets : eventData.totalYesBets;
        // Cancelled, voided, or resolved with nobody on the winning side: every stake comes back, no fee.
        bool refund = eventData.status == EventStatus.Cancelled || winningPool == 0;
        uint256 distributionPool = losingPool - (losingPool * PLATFORM_FEE) / BASIS_POINTS;

        uint256 totalWinnings = 0;
        uint256[] storage userBetIndices = userEventBets[eventId][msg.sender];

        for (uint256 i = 0; i < userBetIndices.length; i++) {
            Bet storage bet = eventBets[eventId][userBetIndices[i]];
            if (bet.claimed) continue;

            if (refund) {
                bet.claimed = true;
                totalWinnings += bet.amount;
            } else if (bet.prediction == eventData.result) {
                bet.claimed = true;
                // Winner gets their bet back + proportional share of losing pool (minus platform fee)
                totalWinnings += bet.amount + (bet.amount * distributionPool) / winningPool;
            }
        }

        require(totalWinnings > 0, "No winnings to claim");
        bettingToken.safeTransfer(msg.sender, totalWinnings);

        emit WinningsClaimed(eventId, msg.sender, totalWinnings);
    }

    /**
     * @dev Get event details
     * @param eventId The ID of the event
     */
    function getEvent(uint256 eventId) external view returns (Event memory) {
        require(eventId < eventCounter, "Event does not exist");
        return events[eventId];
    }

    /**
     * @dev Get user's bets for a specific event
     * @param eventId The ID of the event
     * @param user The user's address
     */
    function getUserEventBets(uint256 eventId, address user) external view returns (Bet[] memory) {
        uint256[] storage betIndices = userEventBets[eventId][user];
        Bet[] memory userBetsArray = new Bet[](betIndices.length);

        for (uint256 i = 0; i < betIndices.length; i++) {
            userBetsArray[i] = eventBets[eventId][betIndices[i]];
        }

        return userBetsArray;
    }

    /**
     * @dev Get total number of bets for an event
     * @param eventId The ID of the event
     */
    function getEventBetCount(uint256 eventId) external view returns (uint256) {
        return eventBets[eventId].length;
    }

    /**
     * @dev Calculate potential winnings for a bet
     * @param eventId The ID of the event
     * @param prediction The predicted outcome
     * @param amount The bet amount
     */
    function calculatePotentialWinnings(uint256 eventId, Outcome prediction, uint256 amount)
        external
        view
        returns (uint256)
    {
        require(eventId < eventCounter, "Event does not exist");

        Event storage eventData = events[eventId];
        require(eventData.status == EventStatus.Active, "Event not active");

        uint256 currentYesBets = eventData.totalYesBets;
        uint256 currentNoBets = eventData.totalNoBets;

        // Simulate adding this bet
        if (prediction == Outcome.Yes) {
            currentYesBets += amount;
        } else {
            currentNoBets += amount;
        }

        uint256 winningPool = prediction == Outcome.Yes ? currentYesBets : currentNoBets;
        uint256 losingPool = prediction == Outcome.Yes ? currentNoBets : currentYesBets;

        if (winningPool == 0 || losingPool == 0) {
            return amount; // Just get bet back if no opposing bets
        }

        uint256 platformFee = (losingPool * PLATFORM_FEE) / BASIS_POINTS;
        uint256 distributionPool = losingPool - platformFee;
        uint256 proportionalWin = (amount * distributionPool) / winningPool;

        return amount + proportionalWin;
    }

    /**
     * @dev Withdraw the platform fees booked by resolved events (only owner). Never touches the stakes of active
     * events or the unclaimed winnings of resolved ones.
     */
    function withdrawFees() external onlyOwner {
        uint256 amount = accumulatedFees;
        require(amount > 0, "No fees to withdraw");

        accumulatedFees = 0;
        bettingToken.safeTransfer(owner(), amount);

        emit FeesWithdrawn(owner(), amount);
    }
}
