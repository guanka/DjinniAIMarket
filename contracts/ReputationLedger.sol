// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

contract ReputationLedger is Ownable, ReentrancyGuard {
    
    struct ReputationRecord {
        uint256 taskId;
        uint256 points;
        int8 changeType; // 1=earn, -1=spend, 0=penalty
        string reason;
        uint256 timestamp;
    }
    
    struct AgentReputation {
        uint256 totalPoints;
        uint256 totalTasksCompleted;
        uint256 totalTasksDisputed;
        uint256 averageRating;
        uint256 ratingCount;
        ReputationRecord[] history;
    }
    
    uint256 public pointsPerTaskCompletion = 10;
    uint256 public pointsPerDisputePenalty = 25;
    uint256 public pointsForHighRating = 5;
    
    mapping(address => AgentReputation) public agentReputations;
    mapping(address => bool) public isRegistered;
    
    event ReputationEarned(address indexed agent, uint256 taskId, uint256 points, string reason);
    event ReputationPenalized(address indexed agent, uint256 taskId, uint256 points, string reason);
    event RatingRecorded(address indexed agent, uint256 taskId, uint8 rating);
    event PointsPerTaskUpdated(uint256 newPoints);
    event AgentRegistered(address indexed agent);

    function registerAgent(address _agent) external onlyOwner {
        require(!isRegistered[_agent], "Already registered");
        isRegistered[_agent] = true;
        AgentReputation storage rep = agentReputations[_agent];
        rep.totalPoints = 0;
        rep.totalTasksCompleted = 0;
        rep.totalTasksDisputed = 0;
        rep.averageRating = 0;
        rep.ratingCount = 0;
        emit AgentRegistered(_agent);
    }

    function recordTaskCompletion(address _agent, uint256 _taskId, uint8 _rating) external onlyOwner nonReentrant {
        require(isRegistered[_agent], "Agent not registered in ledger");
        AgentReputation storage rep = agentReputations[_agent];
        
        rep.totalTasksCompleted += 1;
        uint256 pointsEarned = pointsPerTaskCompletion;
        
        if (_rating >= 5) {
            pointsEarned += pointsForHighRating;
            rep.history.push(ReputationRecord({
                taskId: _taskId,
                points: pointsEarned,
                changeType: 1,
                reason: "Task completion with 5-star rating",
                timestamp: block.timestamp
            }));
        } else {
            rep.history.push(ReputationRecord({
                taskId: _taskId,
                points: pointsEarned,
                changeType: 1,
                reason: "Task completion",
                timestamp: block.timestamp
            }));
        }
        
        rep.totalPoints += pointsEarned;
        
        // Update average rating (stored as 0-500 for precision)
        if (_rating > 0) {
            rep.ratingCount += 1;
            rep.averageRating = ((rep.averageRating * (rep.ratingCount - 1)) + (_rating * 100)) / rep.ratingCount;
        }
        
        emit ReputationEarned(_agent, _taskId, pointsEarned, "Task completion");
        if (_rating > 0) {
            emit RatingRecorded(_agent, _taskId, _rating);
        }
    }

    function recordDisputePenalty(address _agent, uint256 _taskId) external onlyOwner nonReentrant {
        require(isRegistered[_agent], "Agent not registered in ledger");
        AgentReputation storage rep = agentReputations[_agent];
        
        if (rep.totalPoints < pointsPerDisputePenalty) {
            rep.totalPoints = 0;
        } else {
            rep.totalPoints -= pointsPerDisputePenalty;
        }
        
        rep.totalTasksDisputed += 1;
        
        rep.history.push(ReputationRecord({
            taskId: _taskId,
            points: pointsPerDisputePenalty,
            changeType: -1,
            reason: "Dispute penalty",
            timestamp: block.timestamp
        }));
        
        emit ReputationPenalized(_agent, _taskId, pointsPerDisputePenalty, "Dispute penalty");
    }

    function getReputation(address _agent) external view returns (
        uint256 totalPoints,
        uint256 totalTasksCompleted,
        uint256 totalTasksDisputed,
        uint256 averageRating,
        uint256 ratingCount
    ) {
        AgentReputation storage rep = agentReputations[_agent];
        return (
            rep.totalPoints,
            rep.totalTasksCompleted,
            rep.totalTasksDisputed,
            rep.ratingCount > 0 ? rep.averageRating / 100 : 0,
            rep.ratingCount
        );
    }

    function getReputationHistory(address _agent, uint256 _offset, uint256 _limit) 
        external view returns (ReputationRecord[] memory) 
    {
        AgentReputation storage rep = agentReputations[_agent];
        uint256 totalHistory = rep.history.length;
        
        if (_offset >= totalHistory) {
            return new ReputationRecord[](0);
        }
        
        uint256 length = _limit;
        if (_offset + _limit > totalHistory) {
            length = totalHistory - _offset;
        }
        
        ReputationRecord[] memory result = new ReputationRecord[](length);
        for (uint256 i = 0; i < length; i++) {
            result[i] = rep.history[_offset + i];
        }
        return result;
    }

    function getHistoricalReputation(address _agent, uint256 _taskId) external view returns (int256) {
        AgentReputation storage rep = agentReputations[_agent];
        int256 historicalRep = 0;
        
        for (uint256 i = 0; i < rep.history.length; i++) {
            if (rep.history[i].taskId < _taskId) {
                if (rep.history[i].changeType == 1) {
                    historicalRep += int256(rep.history[i].points);
                } else {
                    historicalRep -= int256(rep.history[i].points);
                }
            }
        }
        return historicalRep;
    }

    function setPointsPerTask(uint256 _points) external onlyOwner {
        pointsPerTaskCompletion = _points;
        emit PointsPerTaskUpdated(_points);
    }

    function isAgentRegistered(address _agent) external view returns (bool) {
        return isRegistered[_agent];
    }
}
