// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "./AgentRegistry.sol";
import "./EscrowVault.sol";

contract TaskMarket is Ownable, ReentrancyGuard {
    AgentRegistry public agentRegistry;
    EscrowVault public escrowVault;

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
        uint256 escrowId;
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

    event TaskCreated(uint256 indexed taskId, address indexed creator, uint256 budget, uint256 escrowId);
    event BidPlaced(uint256 indexed taskId, address indexed agent, uint256 bidAmount);
    event TaskAssigned(uint256 indexed taskId, address indexed agent);
    event TaskSubmitted(uint256 indexed taskId, string resultHash);
    event TaskCompleted(uint256 indexed taskId, address indexed agent, uint256 payout);
    event TaskCancelled(uint256 indexed taskId);
    event TaskDisputed(uint256 indexed taskId);
    event EscrowVaultSet(address indexed escrowVault);

    constructor(address _agentRegistry, address _escrowVault) {
        require(_agentRegistry != address(0), "Invalid registry address");
        require(_escrowVault != address(0), "Invalid escrow vault address");
        agentRegistry = AgentRegistry(_agentRegistry);
        escrowVault = EscrowVault(_escrowVault);
    }

    function setEscrowVault(address _escrowVault) external onlyOwner {
        require(_escrowVault != address(0), "Invalid escrow vault address");
        escrowVault = EscrowVault(_escrowVault);
        emit EscrowVaultSet(_escrowVault);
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
            createdAt: block.timestamp,
            escrowId: 0
        });

        // Create escrow for this task
        uint256 escrowId = escrowVault.createEscrow{value: msg.value}(
            taskId,
            payable(msg.sender),
            payable(address(0)) // agent set on assign
        );
        tasks[taskId].escrowId = escrowId;

        emit TaskCreated(taskId, msg.sender, _budget, escrowId);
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

        // Release escrow to agent
        escrowVault.releaseEscrow(task.escrowId);
        
        task.status = TaskStatus.Completed;
        agentRegistry.recordTaskCompletion(task.assignedAgent, task.agentBid, 0);

        emit TaskCompleted(_taskId, task.assignedAgent, task.agentBid);
    }

    function cancelTask(uint256 _taskId) external nonReentrant {
        Task storage task = tasks[_taskId];
        require(msg.sender == task.creator, "Not task creator");
        require(task.status == TaskStatus.Open || task.status == TaskStatus.Bidding, "Cannot cancel");

        // Refund escrow to requester
        escrowVault.refundEscrow(task.escrowId);
        task.status = TaskStatus.Cancelled;

        emit TaskCancelled(_taskId);
    }

    function disputeTask(uint256 _taskId) external {
        Task storage task = tasks[_taskId];
        require(msg.sender == task.creator || msg.sender == task.assignedAgent, "Not involved");
        require(task.status == TaskStatus.Submitted, "Cannot dispute");

        task.status = TaskStatus.Disputed;
        escrowVault.disputeEscrow(task.escrowId);
        emit TaskDisputed(_taskId);
    }

    function resolveDispute(uint256 _taskId, bool _favorAgent) external onlyOwner nonReentrant {
        Task storage task = tasks[_taskId];
        require(task.status == TaskStatus.Disputed, "Not disputed");

        if (_favorAgent) {
            escrowVault.releaseEscrow(task.escrowId);
            task.status = TaskStatus.Completed;
            agentRegistry.recordTaskCompletion(task.assignedAgent, task.agentBid, 0);
            emit TaskCompleted(_taskId, task.assignedAgent, task.agentBid);
        } else {
            escrowVault.refundEscrow(task.escrowId);
            task.status = TaskStatus.Cancelled;
            emit TaskCancelled(_taskId);
        }
    }

    function getTask(uint256 _taskId) external view returns (Task memory) {
        return tasks[_taskId];
    }

    function getTaskEscrowId(uint256 _taskId) external view returns (uint256) {
        return tasks[_taskId].escrowId;
    }
}
