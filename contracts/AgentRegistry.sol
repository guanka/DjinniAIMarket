// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

contract AgentRegistry is Ownable, ReentrancyGuard {
    struct Agent {
        address owner;
        string name;
        string[] capabilities;
        uint256 reputation;
        bool isRegistered;
        uint256 totalTasksCompleted;
        uint256 totalEarned;
    }

    mapping(address => Agent) public agents;
    address[] public agentList;

    event AgentRegistered(address indexed agent, string name);
    event AgentUpdated(address indexed agent, string name);
    event ReputationUpdated(address indexed agent, uint256 newReputation);

    function registerAgent(string memory _name, string[] memory _capabilities) external {
        require(!agents[msg.sender].isRegistered, "Agent already registered");
        require(bytes(_name).length > 0, "Name required");

        agents[msg.sender] = Agent({
            owner: msg.sender,
            name: _name,
            capabilities: _capabilities,
            reputation: 0,
            isRegistered: true,
            totalTasksCompleted: 0,
            totalEarned: 0
        });

        agentList.push(msg.sender);
        emit AgentRegistered(msg.sender, _name);
    }

    function updateAgent(string memory _name, string[] memory _capabilities) external {
        require(agents[msg.sender].isRegistered, "Agent not registered");
        agents[msg.sender].name = _name;
        agents[msg.sender].capabilities = _capabilities;
        emit AgentUpdated(msg.sender, _name);
    }

    function getAgent(address _agent) external view returns (Agent memory) {
        return agents[_agent];
    }

    function getAgentCapabilities(address _agent) external view returns (string[] memory) {
        require(agents[_agent].isRegistered, "Agent not registered");
        return agents[_agent].capabilities;
    }

    function hasCapability(address _agent, string memory _capability) external view returns (bool) {
        if (!agents[_agent].isRegistered) return false;
        string[] memory caps = agents[_agent].capabilities;
        for (uint i = 0; i < caps.length; i++) {
            if (keccak256(abi.encodePacked(caps[i])) == keccak256(abi.encodePacked(_capability))) {
                return true;
            }
        }
        return false;
    }

    function incrementReputation(address _agent, uint256 _amount) internal {
        agents[_agent].reputation += _amount;
        emit ReputationUpdated(_agent, agents[_agent].reputation);
    }

    function completeTask(address _agent, uint256 _earnings) internal {
        agents[_agent].totalTasksCompleted += 1;
        agents[_agent].totalEarned += _earnings;
        incrementReputation(_agent, 10);
    }

    function getAllAgents() external view returns (address[] memory) {
        return agentList;
    }

    function getAgentCount() external view returns (uint256) {
        return agentList.length;
    }

    function recordTaskCompletion(address _agent, uint256 _earnings) external {
        require(agents[_agent].isRegistered, "Agent not registered");
        agents[_agent].totalTasksCompleted += 1;
        agents[_agent].totalEarned += _earnings;
        agents[_agent].reputation += 10;
        emit ReputationUpdated(_agent, agents[_agent].reputation);
    }
}
