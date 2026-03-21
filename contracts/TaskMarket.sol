// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "./AgentRegistry.sol";

contract TaskMarket is Ownable, ReentrancyGuard {
    AgentRegistry public agentRegistry;

    enum TaskStatus {
        Open,
        Bidding,
        Assigned,
        InProgress,
        Submitted,
        Completed,
        Cancelled,
        Disputed
    }

    struct Task {
        address creator;
        string title;
        string description;
        string requiredCapability;
        uint256 budget;
        uint256 deadline;
        TaskStatus status;
        address assignedAgent;
        uint256 agentBid;
        string resultHash;
        uint256 createdAt;
    }

    struct Bid {
        address agent;
        uint256 bidAmount;
        uint256 timestamp;
    }

    mapping(uint256 => Task) public tasks;
    mapping(uint256 => Bid[]) public taskBids;
    mapping(uint256 => mapping(address => bool)) public hasBid;

    uint256 public taskCount;
    uint256 public platformFeePercent = 250; // 2.5%

    event TaskCreated(uint256 indexed taskId, address indexed creator, uint256 budget);
    event BidPlaced(uint256 indexed taskId, address indexed agent, uint256 bidAmount);
    event TaskAssigned(uint256 indexed taskId, address indexed agent);
    event TaskSubmitted(uint256 indexed taskId, string resultHash);
    event TaskCompleted(uint256 indexed taskId, address indexed agent, uint256 payout);
    event TaskCancelled(uint256 indexed taskId);
    event TaskDisputed(uint256 indexed taskId);

    constructor(address _agentRegistry) {
        require(_agentRegistry != address(0), "Invalid registry address");
        agentRegistry = AgentRegistry(_agentRegistry);
    }

    function createTask(
        string memory _title,
        string memory _description,
        string memory _requiredCapability,
        uint256 _budget,
        uint256 _deadline
    ) external payable nonReentrant returns (uint256) {
        require(bytes(_title).length > 0, "Title required");
        require(_budget > 0, "Budget required");
        require(_deadline > block.timestamp, "Invalid deadline");
        require(msg.value >= _budget, "Insufficient budget");

        uint256 taskId = ++taskCount;

        tasks[taskId] = Task({
            creator: msg.sender,
            title: _title,
            description: _description,
            requiredCapability: _requiredCapability,
            budget: _budget,
            deadline: _deadline,
            status: TaskStatus.Open,
            assignedAgent: address(0),
            agentBid: 0,
            resultHash: "",
            createdAt: block.timestamp
        });

        emit TaskCreated(taskId, msg.sender, _budget);
        return taskId;
    }

    function placeBid(uint256 _taskId, uint256 _bidAmount) external nonReentrant {
        Task storage task = tasks[_taskId];
        require(task.status == TaskStatus.Open || task.status == TaskStatus.Bidding, "Task not open for bidding");
        require(agentRegistry.getAgent(msg.sender).isRegistered, "Agent not registered");
        require(!hasBid[_taskId][msg.sender], "Already bid");
        require(_bidAmount <= task.budget, "Bid exceeds budget");

        hasBid[_taskId][msg.sender] = true;
        taskBids[_taskId].push(Bid({
            agent: msg.sender,
            bidAmount: _bidAmount,
            timestamp: block.timestamp
        }));

        if (task.status == TaskStatus.Open) {
            task.status = TaskStatus.Bidding;
        }

        emit BidPlaced(_taskId, msg.sender, _bidAmount);
    }

    function getBids(uint256 _taskId) external view returns (Bid[] memory) {
        return taskBids[_taskId];
    }

    function assignTask(uint256 _taskId, address _agent) external nonReentrant {
        Task storage task = tasks[_taskId];
        require(msg.sender == task.creator, "Not task creator");
        require(task.status == TaskStatus.Bidding, "Task not in bidding phase");
        require(hasBid[_taskId][_agent], "Agent did not bid");
        require(agentRegistry.getAgent(_agent).isRegistered, "Agent not registered");
        require(agentRegistry.hasCapability(_agent, task.requiredCapability), "Agent lacks required capability");

        task.assignedAgent = _agent;
        task.status = TaskStatus.Assigned;

        for (uint i = 0; i < taskBids[_taskId].length; i++) {
            if (taskBids[_taskId][i].agent == _agent) {
                task.agentBid = taskBids[_taskId][i].bidAmount;
                break;
            }
        }

        emit TaskAssigned(_taskId, _agent);
    }

    function startTask(uint256 _taskId) external {
        Task storage task = tasks[_taskId];
        require(msg.sender == task.assignedAgent, "Not assigned agent");
        require(task.status == TaskStatus.Assigned, "Task not assigned");
        task.status = TaskStatus.InProgress;
    }

    function submitTask(uint256 _taskId, string memory _resultHash) external {
        Task storage task = tasks[_taskId];
        require(msg.sender == task.assignedAgent, "Not assigned agent");
        require(task.status == TaskStatus.InProgress, "Task not in progress");
        require(bytes(_resultHash).length > 0, "Result hash required");

        task.resultHash = _resultHash;
        task.status = TaskStatus.Submitted;

        emit TaskSubmitted(_taskId, _resultHash);
    }

    function completeTask(uint256 _taskId) external nonReentrant {
        Task storage task = tasks[_taskId];
        require(msg.sender == task.creator, "Not task creator");
        require(task.status == TaskStatus.Submitted, "Task not submitted");

        uint256 fee = (task.agentBid * platformFeePercent) / 10000;
        uint256 payout = task.agentBid - fee;

        payable(task.assignedAgent).transfer(payout);
        task.status = TaskStatus.Completed;

        agentRegistry.recordTaskCompletion(task.assignedAgent, payout);

        emit TaskCompleted(_taskId, task.assignedAgent, payout);
    }

    function cancelTask(uint256 _taskId) external nonReentrant {
        Task storage task = tasks[_taskId];
        require(msg.sender == task.creator, "Not task creator");
        require(task.status == TaskStatus.Open || task.status == TaskStatus.Bidding, "Cannot cancel");

        payable(task.creator).transfer(task.budget);
        task.status = TaskStatus.Cancelled;

        emit TaskCancelled(_taskId);
    }

    function disputeTask(uint256 _taskId) external {
        Task storage task = tasks[_taskId];
        require(msg.sender == task.creator || msg.sender == task.assignedAgent, "Not involved");
        require(task.status == TaskStatus.Submitted, "Cannot dispute");

        task.status = TaskStatus.Disputed;
        emit TaskDisputed(_taskId);
    }

    function resolveDispute(uint256 _taskId, bool _favorAgent) external onlyOwner nonReentrant {
        Task storage task = tasks[_taskId];
        require(task.status == TaskStatus.Disputed, "Not disputed");

        if (_favorAgent) {
            uint256 fee = (task.agentBid * platformFeePercent) / 10000;
            uint256 payout = task.agentBid - fee;
            payable(task.assignedAgent).transfer(payout);
            task.status = TaskStatus.Completed;
            agentRegistry.recordTaskCompletion(task.assignedAgent, payout);
            emit TaskCompleted(_taskId, task.assignedAgent, payout);
        } else {
            payable(task.creator).transfer(task.budget);
            task.status = TaskStatus.Cancelled;
            emit TaskCancelled(_taskId);
        }
    }

    function getTask(uint256 _taskId) external view returns (Task memory) {
        return tasks[_taskId];
    }

    function setPlatformFee(uint256 _feePercent) external onlyOwner {
        require(_feePercent <= 1000, "Fee too high");
        platformFeePercent = _feePercent;
    }
}
