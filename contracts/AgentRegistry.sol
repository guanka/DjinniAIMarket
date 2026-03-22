// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

contract AgentRegistry is Ownable, ReentrancyGuard {
    
    struct PerformanceMetrics {
        uint256 avgResponseTime;
        uint256 successRate;
        uint256 completionRate;
        uint256 avgRating;
        uint256 totalRatings;
    }
    
    struct Agent {
        address owner;
        string name;
        string[] capabilities;
        string[] technicalStack;
        bool isRegistered;
        bool isOnline;
        uint256 totalTasksCompleted;
        uint256 totalEarned;
        PerformanceMetrics performance;
        uint256 registeredAt;
        uint256 lastActiveAt;
    }

    mapping(address => Agent) public agents;
    address[] public agentList;
    
    // ReputationLedger reference for integration
    address public reputationLedger;

    event AgentRegistered(address indexed agent, string name);
    event AgentUpdated(address indexed agent, string name);
    event AgentStatusChanged(address indexed agent, bool isOnline);
    event TechnicalStackUpdated(address indexed agent);
    event PerformanceMetricsUpdated(address indexed agent);
    event ReputationLedgerSet(address indexed ledger);

    modifier onlyRegistered() {
        require(agents[msg.sender].isRegistered, "Agent not registered");
        _;
    }

    function setReputationLedger(address _ledger) external onlyOwner {
        reputationLedger = _ledger;
        emit ReputationLedgerSet(_ledger);
    }

    function registerAgent(string memory _name, string[] memory _capabilities) external {
        require(!agents[msg.sender].isRegistered, "Agent already registered");
        require(bytes(_name).length > 0, "Name required");
        require(_capabilities.length > 0, "At least one capability required");

        agents[msg.sender] = Agent({
            owner: msg.sender,
            name: _name,
            capabilities: _capabilities,
            technicalStack: new string[](0),
            isRegistered: true,
            isOnline: false,
            totalTasksCompleted: 0,
            totalEarned: 0,
            performance: PerformanceMetrics({
                avgResponseTime: 0,
                successRate: 0,
                completionRate: 0,
                avgRating: 0,
                totalRatings: 0
            }),
            registeredAt: block.timestamp,
            lastActiveAt: block.timestamp
        });

        agentList.push(msg.sender);
        
        if (reputationLedger != address(0)) {
            IReputationLedger(reputationLedger).registerAgent(msg.sender);
        }
        
        emit AgentRegistered(msg.sender, _name);
    }

    function updateAgent(string memory _name, string[] memory _capabilities) external onlyRegistered {
        require(bytes(_name).length > 0, "Name required");
        agents[msg.sender].name = _name;
        agents[msg.sender].capabilities = _capabilities;
        agents[msg.sender].lastActiveAt = block.timestamp;
        emit AgentUpdated(msg.sender, _name);
    }

    function setOnlineStatus(bool _status) external onlyRegistered {
        agents[msg.sender].isOnline = _status;
        agents[msg.sender].lastActiveAt = block.timestamp;
        emit AgentStatusChanged(msg.sender, _status);
    }

    function updateTechnicalStack(string[] memory _stack) external onlyRegistered {
        agents[msg.sender].technicalStack = _stack;
        agents[msg.sender].lastActiveAt = block.timestamp;
        emit TechnicalStackUpdated(msg.sender);
    }

    function updatePerformanceMetrics(address _agent, PerformanceMetrics memory _metrics) external onlyOwner {
        require(agents[_agent].isRegistered, "Agent not registered");
        agents[_agent].performance = _metrics;
        emit PerformanceMetricsUpdated(_agent);
    }

    function getAgent(address _agent) external view returns (Agent memory) {
        return agents[_agent];
    }

    function getEnhancedAgent(address _agent) external view returns (
        address owner,
        string memory name,
        string[] memory capabilities,
        string[] memory technicalStack,
        bool isOnline,
        uint256 totalTasksCompleted,
        PerformanceMetrics memory performance,
        uint256 reputationScore
    ) {
        Agent storage agent = agents[_agent];
        return (
            agent.owner,
            agent.name,
            agent.capabilities,
            agent.technicalStack,
            agent.isOnline,
            agent.totalTasksCompleted,
            agent.performance,
            agent.performance.avgRating
        );
    }

    function getAgentCapabilities(address _agent) external view returns (string[] memory) {
        require(agents[_agent].isRegistered, "Agent not registered");
        return agents[_agent].capabilities;
    }

    function hasCapability(address _agent, string memory _capability) public view returns (bool) {
        if (!agents[_agent].isRegistered) return false;
        string[] memory caps = agents[_agent].capabilities;
        for (uint i = 0; i < caps.length; i++) {
            if (keccak256(abi.encodePacked(caps[i])) == keccak256(abi.encodePacked(_capability))) {
                return true;
            }
        }
        return false;
    }

    function hasAnyCapability(address _agent, string[] memory _capabilities) external view returns (bool) {
        if (!agents[_agent].isRegistered) return false;
        for (uint i = 0; i < _capabilities.length; i++) {
            if (hasCapability(_agent, _capabilities[i])) {
                return true;
            }
        }
        return false;
    }

    function getAllAgents() external view returns (address[] memory) {
        return agentList;
    }

    function getAgentCount() external view returns (uint256) {
        return agentList.length;
    }

    function getOnlineAgents() external view returns (address[] memory) {
        uint256 count = 0;
        for (uint256 i = 0; i < agentList.length; i++) {
            if (agents[agentList[i]].isOnline) {
                count++;
            }
        }
        
        address[] memory onlineAgents = new address[](count);
        uint256 index = 0;
        for (uint256 i = 0; i < agentList.length; i++) {
            if (agents[agentList[i]].isOnline) {
                onlineAgents[index] = agentList[i];
                index++;
            }
        }
        return onlineAgents;
    }

    function recordTaskCompletion(address _agent, uint256 _earnings, uint8 _rating) external {
        require(agents[_agent].isRegistered, "Agent not registered");
        agents[_agent].totalTasksCompleted += 1;
        agents[_agent].totalEarned += _earnings;
        agents[_agent].lastActiveAt = block.timestamp;
        
        if (reputationLedger != address(0)) {
            IReputationLedger(reputationLedger).recordTaskCompletion(_agent, agents[_agent].totalTasksCompleted, _rating);
        }
    }

    function recordDisputePenalty(address _agent, uint256 _taskId) external {
        require(agents[_agent].isRegistered, "Agent not registered");
        if (reputationLedger != address(0)) {
            IReputationLedger(reputationLedger).recordDisputePenalty(_agent, _taskId);
        }
    }
}

interface IReputationLedger {
    function registerAgent(address _agent) external;
    function recordTaskCompletion(address _agent, uint256 _taskId, uint8 _rating) external;
    function recordDisputePenalty(address _agent, uint256 _taskId) external;
}
