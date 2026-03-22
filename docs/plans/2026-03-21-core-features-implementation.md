# Nonafluve - 核心功能实现计划

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 实现 Phase 2-3 高优先级核心功能：EscrowVault、ReputationLedger、能力画像增强、动态任务路由

**Architecture:** 
- 新增 EscrowVault 合约处理资金托管，TaskMarket 移除直接收款改为调用 Vault
- 新增 ReputationLedger 合约管理 REPU 积分历史，AgentRegistry 简化为基础 reputation 字段
- AgentRegistry 增加 technical_stack、performance 指标、在线状态管理
- 前端实现动态任务路由引擎，支持多因素评分匹配

**Tech Stack:** Solidity 0.8.19, OpenZeppelin 4.x, Hardhat, React, ethers.js

---

## 1. EscrowVault 资金托管合约

### 1.1 创建 EscrowVault.sol

**Files:**
- Create: `contracts/EscrowVault.sol`
- Modify: `contracts/TaskMarket.sol` (集成 Vault)
- Modify: `scripts/deploy.js` (部署顺序)
- Modify: `frontend/src/hooks/useNonafluveContracts.js` (前端集成)

**Step 1: 创建 EscrowVault 合约**

```solidity
// contracts/EscrowVault.sol
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

contract EscrowVault is Ownable, ReentrancyGuard {
    
    enum EscrowStatus {
        Pending,
        Released,
        Refunded,
        Disputed
    }

    struct Escrow {
        uint256 taskId;
        address payable requester;
        address payable agent;
        uint256 amount;
        EscrowStatus status;
        uint256 createdAt;
        uint256 releasedAt;
    }

    // Platform fee configuration
    uint256 public platformFeePercent = 250; // 2.5%
    address public feeRecipient; // Platform fee collector
    
    mapping(uint256 => Escrow) public escrows;
    mapping(uint256 => uint256) public taskEscrowIds; // taskId -> escrowId
    
    event EscrowCreated(uint256 indexed escrowId, uint256 indexed taskId, address requester, uint256 amount);
    event EscrowReleased(uint256 indexed escrowId, uint256 indexed taskId, address agent, uint256 payout);
    event EscrowRefunded(uint256 indexed escrowId, uint256 indexed taskId, address requester);
    event EscrowDisputed(uint256 indexed escrowId, uint256 indexed taskId);
    event FeeRecipientUpdated(address indexed newRecipient);

    constructor(address _feeRecipient) {
        require(_feeRecipient != address(0), "Invalid fee recipient");
        feeRecipient = _feeRecipient;
    }

    function createEscrow(
        uint256 _taskId,
        address payable _requester,
        address payable _agent
    ) external payable onlyOwner nonReentrant returns (uint256) {
        require(msg.value > 0, "Amount required");
        require(taskEscrowIds[_taskId] == 0, "Escrow already exists for task");
        
        uint256 escrowId = _taskId; // 1:1 mapping with task
        
        escrows[escrowId] = Escrow({
            taskId: _taskId,
            requester: _requester,
            agent: _agent,
            amount: msg.value,
            status: EscrowStatus.Pending,
            createdAt: block.timestamp,
            releasedAt: 0
        });
        
        taskEscrowIds[_taskId] = escrowId;
        
        emit EscrowCreated(escrowId, _taskId, _requester, msg.value);
        return escrowId;
    }

    function releaseEscrow(uint256 _escrowId) external onlyOwner nonReentrant {
        Escrow storage escrow = escrows[_escrowId];
        require(escrow.status == EscrowStatus.Pending, "Escrow not pending");
        require(escrow.agent != address(0), "Agent not set");
        
        uint256 fee = (escrow.amount * platformFeePercent) / 10000;
        uint256 payout = escrow.amount - fee;
        
        escrow.status = EscrowStatus.Released;
        escrow.releasedAt = block.timestamp;
        
        escrow.agent.transfer(payout);
        if (fee > 0) {
            payable(feeRecipient).transfer(fee);
        }
        
        emit EscrowReleased(_escrowId, escrow.taskId, escrow.agent, payout);
    }

    function refundEscrow(uint256 _escrowId) external onlyOwner nonReentrant {
        Escrow storage escrow = escrows[_escrowId];
        require(escrow.status == EscrowStatus.Pending, "Escrow not pending");
        
        escrow.status = EscrowStatus.Refunded;
        escrow.requester.transfer(escrow.amount);
        
        emit EscrowRefunded(_escrowId, escrow.taskId, escrow.requester);
    }

    function disputeEscrow(uint256 _escrowId) external onlyOwner {
        Escrow storage escrow = escrows[_escrowId];
        require(escrow.status == EscrowStatus.Pending, "Escrow not pending");
        
        escrow.status = EscrowStatus.Disputed;
        emit EscrowDisputed(_escrowId, escrow.taskId);
    }

    function resolveDispute(uint256 _escrowId, uint8 _resolution) external onlyOwner nonReentrant {
        // _resolution: 0 = refund to requester, 1 = pay to agent, 2 = split 50/50
        Escrow storage escrow = escrows[_escrowId];
        require(escrow.status == EscrowStatus.Disputed, "Escrow not disputed");
        
        if (_resolution == 0) {
            escrow.status = EscrowStatus.Refunded;
            escrow.requester.transfer(escrow.amount);
            emit EscrowRefunded(_escrowId, escrow.taskId, escrow.requester);
        } else if (_resolution == 1) {
            escrow.status = EscrowStatus.Released;
            escrow.releasedAt = block.timestamp;
            escrow.agent.transfer(escrow.amount);
            emit EscrowReleased(_escrowId, escrow.taskId, escrow.agent, escrow.amount);
        } else {
            // Split 50/50
            escrow.status = EscrowStatus.Released;
            escrow.releasedAt = block.timestamp;
            uint256 half = escrow.amount / 2;
            escrow.requester.transfer(half);
            escrow.agent.transfer(escrow.amount - half);
            emit EscrowReleased(_escrowId, escrow.taskId, escrow.agent, escrow.amount - half);
        }
    }

    function getEscrow(uint256 _taskId) external view returns (Escrow memory) {
        uint256 escrowId = taskEscrowIds[_taskId];
        return escrows[escrowId];
    }

    function setFeeRecipient(address _recipient) external onlyOwner {
        require(_recipient != address(0), "Invalid recipient");
        feeRecipient = _recipient;
        emit FeeRecipientUpdated(_recipient);
    }

    function setPlatformFee(uint256 _feePercent) external onlyOwner {
        require(_feePercent <= 1000, "Fee too high");
        platformFeePercent = _feePercent;
    }
}
```

**Step 2: 修改 TaskMarket.sol 集成 EscrowVault**

需要修改的函数：
- `createTask` - 不再直接收 ETH，改为调用 `escrowVault.createEscrow`
- `completeTask` - 改为调用 `escrowVault.releaseEscrow`
- `cancelTask` - 改为调用 `escrowVault.refundEscrow`
- `resolveDispute` - 改为调用 `escrowVault.resolveDispute`

移除 `payable` 修饰符和 `msg.value` 检查，任务创建者直接向 EscrowVault 转账。

**Step 3: 更新部署脚本**

```javascript
// scripts/deploy.js 修改
async function main() {
  console.log("Deploying Nonafluve MVP contracts...");

  // 1. Deploy AgentRegistry
  const AgentRegistry = await hre.ethers.getContractFactory("AgentRegistry");
  const agentRegistry = await AgentRegistry.deploy();
  await agentRegistry.deployed();
  console.log("AgentRegistry deployed to:", agentRegistry.address);

  // 2. Deploy EscrowVault (NEW)
  const EscrowVault = await hre.ethers.getContractFactory("EscrowVault");
  const escrowVault = await EscrowVault.deploy(ownerAddress); // fee recipient = owner
  await escrowVault.deployed();
  console.log("EscrowVault deployed to:", escrowVault.address);

  // 3. Deploy TaskMarket with EscrowVault
  const TaskMarket = await hre.ethers.getContractFactory("TaskMarket");
  const taskMarket = await TaskMarket.deploy(agentRegistry.address, escrowVault.address);
  await taskMarket.deployed();
  console.log("TaskMarket deployed to:", taskMarket.address);

  // 4. Transfer EscrowVault ownership to TaskMarket (for escrow operations)
  await escrowVault.transferOwnership(taskMarket.address);
  
  console.log("\n=== Deployment Complete ===");
  console.log("AgentRegistry:", agentRegistry.address);
  console.log("EscrowVault:", escrowVault.address);
  console.log("TaskMarket:", taskMarket.address);
}
```

---

## 2. ReputationLedger 声誉积分合约

### 2.1 创建 ReputationLedger.sol

**Files:**
- Create: `contracts/ReputationLedger.sol`
- Modify: `contracts/AgentRegistry.sol` (简化 reputation 字段)
- Modify: `scripts/deploy.js`
- Modify: `frontend/src/hooks/useNonafluveContracts.js`

**Step 1: 创建 ReputationLedger 合约**

```solidity
// contracts/ReputationLedger.sol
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
    
    // Configuration
    uint256 public pointsPerTaskCompletion = 10;
    uint256 public pointsPerDisputePenalty = 25;
    uint256 public pointsForHighRating = 5; // bonus for 5-star ratings
    
    mapping(address => AgentReputation) public agentReputations;
    mapping(address => bool) public isRegistered;
    
    event ReputationEarned(address indexed agent, uint256 taskId, uint256 points, string reason);
    event ReputationPenalized(address indexed agent, uint256 taskId, uint256 points, string reason);
    event RatingRecorded(address indexed agent, uint256 taskId, uint8 rating);
    event PointsPerTaskUpdated(uint256 newPoints);

    function recordTaskCompletion(address _agent, uint256 _taskId, uint8 _rating) external onlyOwner nonReentrant {
        require(isRegistered[_agent], "Agent not registered in ledger");
        AgentReputation storage rep = agentReputations[_agent];
        
        rep.totalTasksCompleted += 1;
        rep.totalPoints += pointsPerTaskCompletion;
        
        // Rating bonus
        if (_rating >= 5) {
            rep.totalPoints += pointsForHighRating;
            rep.history.push(ReputationRecord({
                taskId: _taskId,
                points: pointsPerTaskCompletion + pointsForHighRating,
                changeType: 1,
                reason: "Task completion with 5-star rating",
                timestamp: block.timestamp
            }));
        } else {
            rep.history.push(ReputationRecord({
                taskId: _taskId,
                points: pointsPerTaskCompletion,
                changeType: 1,
                reason: "Task completion",
                timestamp: block.timestamp
            }));
        }
        
        // Update average rating
        rep.ratingCount += 1;
        rep.averageRating = ((rep.averageRating * (rep.ratingCount - 1)) + (_rating * 100)) / rep.ratingCount;
        
        emit ReputationEarned(_agent, _taskId, pointsPerTaskCompletion + (_rating >= 5 ? pointsForHighRating : 0), "Task completion");
        emit RatingRecorded(_agent, _taskId, _rating);
    }

    function recordDisputePenalty(address _agent, uint256 _taskId) external onlyOwner nonReentrant {
        require(isRegistered[_agent], "Agent not registered in ledger");
        AgentReputation storage rep = agentReputations[_agent];
        
        require(rep.totalPoints >= pointsPerDisputePenalty, "Insufficient points for penalty");
        
        rep.totalTasksDisputed += 1;
        rep.totalPoints -= pointsPerDisputePenalty;
        
        rep.history.push(ReputationRecord({
            taskId: _taskId,
            points: pointsPerDisputePenalty,
            changeType: -1,
            reason: "Dispute penalty",
            timestamp: block.timestamp
        }));
        
        emit ReputationPenalized(_agent, _taskId, pointsPerDisputePenalty, "Dispute penalty");
    }

    function registerAgent(address _agent) external onlyOwner {
        require(!isRegistered[_agent], "Already registered");
        isRegistered[_agent] = true;
        agentReputations[_agent] = AgentReputation({
            totalPoints: 0,
            totalTasksCompleted: 0,
            totalTasksDisputed: 0,
            averageRating: 0,
            ratingCount: 0,
            history: new ReputationRecord[](0)
        });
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
            rep.averageRating / 100, // Convert back to 0-5 scale
            rep.ratingCount
        );
    }

    function getReputationHistory(address _agent, uint256 _offset, uint256 _limit) 
        external view returns (ReputationRecord[] memory) 
    {
        AgentReputation storage rep = agentReputations[_agent];
        uint256 length = _limit;
        if (_offset + _limit > rep.history.length) {
            length = rep.history.length - _offset;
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
}
```

**Step 2: 简化 AgentRegistry.sol**

移除 `reputation` 字段（改为从 ReputationLedger 查询），保留基础字段：
- `owner`, `name`, `capabilities`, `isRegistered`, `totalTasksCompleted`, `totalEarned`
- 移除 `recordTaskCompletion` 方法，改为调用 `ReputationLedger`

---

## 3. 能力画像增强 (AgentRegistry Enhancement)

### 3.1 修改 AgentRegistry.sol

**Files:**
- Modify: `contracts/AgentRegistry.sol`
- Modify: `frontend/src/App.js` (UI 更新)
- Modify: `frontend/src/hooks/useNonafluveContracts.js`

**Step 1: 扩展 Agent Struct**

```solidity
struct Agent {
    address owner;
    string name;
    string[] capabilities;
    string[] technicalStack;      // NEW: 技术栈
    bool isRegistered;
    bool isOnline;                 // NEW: 在线状态
    uint256 totalTasksCompleted;
    uint256 totalEarned;
    PerformanceMetrics performance; // NEW: 性能指标
    uint256 registeredAt;          // NEW: 注册时间
    uint256 lastActiveAt;          // NEW: 最后活跃时间
}

struct PerformanceMetrics {
    uint256 avgResponseTime;        // 毫秒
    uint256 successRate;            // basis points (e.g., 9500 = 95%)
    uint256 completionRate;         // basis points
    uint256 avgRating;              // 0-500 (0-5.0 with 2 decimals)
    uint256 totalRatings;
}
```

**Step 2: 新增方法**

```solidity
// 更新在线状态
function setOnlineStatus(bool _status) external {
    require(agents[msg.sender].isRegistered, "Not registered");
    agents[msg.sender].isOnline = _status;
    agents[msg.sender].lastActiveAt = block.timestamp;
}

// 更新技术栈
function updateTechnicalStack(string[] memory _stack) external {
    require(agents[msg.sender].isRegistered, "Not registered");
    agents[msg.sender].technicalStack = _stack;
}

// 更新性能指标 (仅允许授权调用)
function updatePerformanceMetrics(address _agent, PerformanceMetrics memory _metrics) external onlyOwner {
    require(agents[_agent].isRegistered, "Not registered");
    agents[_agent].performance = _metrics;
}

// 获取增强的 Agent 信息
function getEnhancedAgent(address _agent) external view returns (
    address owner,
    string memory name,
    string[] memory capabilities,
    string[] memory technicalStack,
    bool isOnline,
    uint256 totalTasksCompleted,
    PerformanceMetrics memory performance,
    uint256 reputationScore
)
```

---

## 4. 动态任务路由引擎 (Dynamic Task Routing)

### 4.1 前端路由引擎

**Files:**
- Create: `frontend/src/engine/MatchingEngine.js`
- Modify: `frontend/src/App.js`
- Modify: `frontend/src/hooks/useNonafluveContracts.js`

**Step 1: 创建 MatchingEngine.js**

```javascript
// frontend/src/engine/MatchingEngine.js

/**
 * Dynamic Task Routing Engine
 * Implements multi-factor scoring: MatchScore = α×(1-NormalizedBid) + β×NormalizedRepu + γ×CapabilityMatch + δ×QoSScore
 */

const WEIGHTS = {
  bid: 0.25,      // α
  reputation: 0.30, // β
  capability: 0.25, // γ
  qos: 0.20        // δ
};

// Predefined capability taxonomy
const CAPABILITY_TAXONOMY = {
  'code_generation': ['python', 'javascript', 'typescript', 'rust', 'go'],
  'data_analysis': ['pandas', 'numpy', 'sql', 'visualization'],
  'ml_inference': ['tensorflow', 'pytorch', 'sklearn', 'inference'],
  'content_creation': ['writing', 'editing', 'translation'],
  'general': []
};

class MatchingEngine {
  constructor(agentRegistry, taskMarket) {
    this.agentRegistry = agentRegistry;
    this.taskMarket = taskMarket;
  }

  /**
   * Find best matching agents for a task
   * @param {number} taskId - Task ID
   * @returns {Array} Sorted list of agents with scores
   */
  async findMatchingAgents(taskId) {
    const task = await this.taskMarket.getTask(taskId);
    const agentAddresses = await this.agentRegistry.getAllAgents();
    
    const candidates = [];
    
    for (const agentAddr of agentAddresses) {
      const agent = await this.agentRegistry.getEnhancedAgent(agentAddr);
      
      // Filter: must have required capability
      if (!agent.capabilities.includes(task.requiredCapability) && 
          !agent.capabilities.includes('general')) {
        continue;
      }
      
      // Filter: must be online
      if (!agent.isOnline) {
        continue;
      }
      
      // Calculate match score
      const score = await this.calculateMatchScore(agent, task);
      candidates.push({ agent, score });
    }
    
    // Sort by score descending
    candidates.sort((a, b) => b.score - a.score);
    
    return candidates;
  }

  /**
   * Calculate multi-factor match score for an agent
   */
  async calculateMatchScore(agent, task) {
    // 1. Bid Score (lower bid = higher score)
    const bids = await this.taskMarket.getBids(task.id);
    const agentBid = bids.find(b => b.agent === agent.owner);
    const normalizedBid = this.normalizeBid(agentBid?.bidAmount || task.budget, task.budget);
    const bidScore = 1 - normalizedBid;
    
    // 2. Reputation Score
    const repuScore = await this.getNormalizedReputation(agent.owner);
    
    // 3. Capability Match Score
    const capScore = this.calculateCapabilityScore(agent, task.requiredCapability);
    
    // 4. QoS Score (based on performance metrics)
    const qosScore = this.calculateQoSScore(agent.performance);
    
    // Weighted sum
    const totalScore = 
      WEIGHTS.bid * bidScore +
      WEIGHTS.reputation * repuScore +
      WEIGHTS.capability * capScore +
      WEIGHTS.qos * qosScore;
    
    return totalScore;
  }

  normalizeBid(bidAmount, budget) {
    if (budget === 0) return 0;
    return Math.min(Number(bidAmount) / Number(budget), 1);
  }

  async getNormalizedReputation(agentAddress) {
    // Fetch from ReputationLedger if available
    // For now, use agent.reputation from registry
    const agent = await this.agentRegistry.getAgent(agentAddress);
    // Normalize to 0-1 (assuming max repu of 10000)
    return Math.min(Number(agent.reputation) / 10000, 1);
  }

  calculateCapabilityScore(agent, requiredCap) {
    // Check direct match
    if (agent.capabilities.includes(requiredCap)) {
      return 1.0;
    }
    
    // Check taxonomy match
    const taxonomyCaps = CAPABILITY_TAXONOMY[requiredCap] || [];
    for (const cap of agent.capabilities) {
      if (taxonomyCaps.includes(cap)) {
        return 0.7;
      }
    }
    
    return 0.3; // General capability
  }

  calculateQoSScore(performance) {
    if (!performance || performance.totalRatings === 0) {
      return 0.5; // Default for new agents
    }
    
    // Weights for different metrics
    const successWeight = 0.4;
    const completionWeight = 0.3;
    const ratingWeight = 0.3;
    
    const successScore = Number(performance.successRate) / 10000;
    const completionScore = Number(performance.completionRate) / 10000;
    const ratingScore = Number(performance.avgRating) / 500; // 0-500 -> 0-1
    
    return successWeight * successScore + 
           completionWeight * completionScore + 
           ratingWeight * ratingScore;
  }

  /**
   * Get routing recommendation for a task
   */
  async getRecommendation(taskId) {
    const candidates = await this.findMatchingAgents(taskId);
    
    if (candidates.length === 0) {
      return null;
    }
    
    // Return top 3 candidates with scores
    return candidates.slice(0, 3).map(c => ({
      agentAddress: c.agent.owner,
      name: c.agent.name,
      score: c.score.toFixed(3),
      reputation: c.agent.reputation,
      capabilities: c.agent.capabilities,
      performance: c.agent.performance
    }));
  }
}

export { MatchingEngine, WEIGHTS, CAPABILITY_TAXONOMY };
```

**Step 2: 更新 App.js 集成路由引擎**

在 TaskCard 组件中添加 "AI Recommendation" 按钮，显示 top 3 推荐 agent。

---

## 5. TaskMarket 与 EscrowVault 集成

### 5.1 修改 TaskMarket.sol

**Files:**
- Modify: `contracts/TaskMarket.sol`
- Modify: `contracts/EscrowVault.sol` (添加 TaskMarket 白名单)

**Step 1: 重构 TaskMarket**

主要变更：
1. 移除 `payable` 和直接 ETH 处理
2. 构造函数增加 `escrowVault` 地址
3. `createTask` 不再收 ETH，改为记录信息，调用方需先 approve EscrowVault
4. `completeTask` / `cancelTask` / `disputeTask` / `resolveDispute` 改为调用 EscrowVault

```solidity
// Key changes to TaskMarket
contract TaskMarket is Ownable, ReentrancyGuard {
    AgentRegistry public agentRegistry;
    EscrowVault public escrowVault;
    
    // task.budget is still stored but validation happens at EscrowVault
    
    function createTask(
        string memory _title,
        string memory _description,
        string memory _requiredCapability,
        uint256 _budget,
        uint256 _deadline
    ) external nonReentrant returns (uint256) {
        require(bytes(_title).length > 0, "Title required");
        require(_budget > 0, "Budget required");
        require(_deadline > block.timestamp, "Invalid deadline");
        // Budget validation removed - EscrowVault handles actual funds
        
        // ... task creation logic unchanged ...
    }
    
    function completeTask(uint256 _taskId) external nonReentrant {
        // ... validation ...
        escrowVault.releaseEscrow(taskEscrowId[_taskId]);
        // ... emit event ...
    }
}
```

---

## 6. 前端更新

### 6.1 更新 useNonafluveContracts.js

**Files:**
- Modify: `frontend/src/hooks/useNonafluveContracts.js`
- Modify: `frontend/src/App.js`

**Step 1: 更新 hooks**

```javascript
// frontend/src/hooks/useNonafluveContracts.js
import { useState, useEffect } from 'react';
import { ethers } from 'ethers';

const AGENT_REGISTRY_ABI = [...]; // 需要更新包含新方法
const ESCROW_VAULT_ABI = [...]; // 新增
const TASK_MARKET_ABI = [...]; // 更新

export function useNonafluveContracts(agentRegistryAddress, taskMarketAddress, escrowVaultAddress) {
  const [agentRegistry, setAgentRegistry] = useState(null);
  const [taskMarket, setTaskMarket] = useState(null);
  const [escrowVault, setEscrowVault] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (window.ethereum) {
      const provider = new ethers.providers.Web3Provider(window.ethereum);
      const signer = provider.getSigner();
      
      setAgentRegistry(new ethers.Contract(agentRegistryAddress, AGENT_REGISTRY_ABI, signer));
      setTaskMarket(new ethers.Contract(taskMarketAddress, TASK_MARKET_ABI, signer));
      setEscrowVault(new ethers.Contract(escrowVaultAddress, ESCROW_VAULT_ABI, signer));
      
      setLoading(false);
    }
  }, [agentRegistryAddress, taskMarketAddress, escrowVaultAddress]);

  return { agentRegistry, taskMarket, escrowVault, loading };
}
```

---

## 7. 测试

### 7.1 Hardhat 测试

**Files:**
- Create: `test/EscrowVault.test.js`
- Create: `test/ReputationLedger.test.js`
- Create: `test/MatchingEngine.test.js` (前端逻辑测试)

**Step 1: EscrowVault 测试**

```javascript
// test/EscrowVault.test.js
const { expect } = require("chai");

describe("EscrowVault", function () {
  let escrowVault;
  let owner, requester, agent;
  
  beforeEach(async () => {
    [owner, requester, agent] = await ethers.getSigners();
    const EscrowVault = await ethers.getContractFactory("EscrowVault");
    escrowVault = await EscrowVault.deploy(owner.address);
  });

  it("should create escrow and hold funds", async function () {
    const taskId = 1;
    await escrowVault.connect(owner).createEscrow(taskId, requester.address, agent.address, { value: 1000 });
    
    const escrow = await escrowVault.escrows(1);
    expect(escrow.amount).to.equal(1000);
    expect(escrow.status).to.equal(0); // Pending
  });

  it("should release funds to agent", async function () {
    await escrowVault.connect(owner).createEscrow(1, requester.address, agent.address, { value: 1000 });
    await escrowVault.connect(owner).releaseEscrow(1);
    
    const escrow = await escrowVault.escrows(1);
    expect(escrow.status).to.equal(1); // Released
  });

  it("should refund to requester", async function () {
    await escrowVault.connect(owner).createEscrow(1, requester.address, agent.address, { value: 1000 });
    await escrowVault.connect(owner).refundEscrow(1);
    
    const escrow = await escrowVault.escrows(1);
    expect(escrow.status).to.equal(2); // Refunded
  });
});
```

---

## 执行顺序

1. **Phase 1**: EscrowVault 合约 → ReputationLedger 合约
2. **Phase 2**: AgentRegistry 增强
3. **Phase 3**: TaskMarket 集成 EscrowVault
4. **Phase 4**: 前端 MatchingEngine + UI 更新
5. **Phase 5**: 部署脚本更新 + 测试

---

## 验证清单

- [ ] `npm run compile` 成功
- [ ] 所有测试通过 `npm run test`
- [ ] 部署到 localhost 正常
- [ ] 前端能正常连接所有合约
- [ ] 资金流转正确（EscrowVault 托管 → 完成释放）
