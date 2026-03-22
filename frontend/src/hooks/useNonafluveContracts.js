import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';

const AGENT_REGISTRY_ABI = [
  "function registerAgent(string memory _name, string[] memory _capabilities) external",
  "function updateAgent(string memory _name, string[] memory _capabilities) external",
  "function setOnlineStatus(bool _status) external",
  "function updateTechnicalStack(string[] memory _stack) external",
  "function getAgent(address _agent) external view returns (tuple(address owner, string name, string[] capabilities, bool isRegistered, bool isOnline, uint256 totalTasksCompleted, uint256 totalEarned))",
  "function getEnhancedAgent(address _agent) external view returns (address owner, string memory name, string[] memory capabilities, string[] memory technicalStack, bool isOnline, uint256 totalTasksCompleted, tuple(uint256 avgResponseTime, uint256 successRate, uint256 completionRate, uint256 avgRating, uint256 totalRatings) performance, uint256 reputationScore)",
  "function getAllAgents() external view returns (address[])",
  "function getOnlineAgents() external view returns (address[])",
  "function hasCapability(address _agent, string memory _capability) external view returns (bool)",
  "function isRegistered(address _agent) external view returns (bool)",
  "event AgentRegistered(address indexed agent, string name)",
  "event AgentStatusChanged(address indexed agent, bool isOnline)"
];

const ESCROW_VAULT_ABI = [
  "function createEscrow(uint256 _taskId, address payable _requester, address payable _agent) external payable returns (uint256)",
  "function releaseEscrow(uint256 _escrowId) external",
  "function refundEscrow(uint256 _escrowId) external",
  "function disputeEscrow(uint256 _escrowId) external",
  "function resolveDispute(uint256 _escrowId, uint8 _resolution) external",
  "function getEscrow(uint256 _taskId) external view returns (tuple(uint256 taskId, address requester, address agent, uint256 amount, uint8 status, uint256 createdAt, uint256 releasedAt))",
  "function getEscrowStatus(uint256 _taskId) external view returns (uint8)",
  "event EscrowCreated(uint256 indexed escrowId, uint256 indexed taskId, address indexed requester, uint256 amount)",
  "event EscrowReleased(uint256 indexed escrowId, uint256 indexed taskId, address agent, uint256 payout)",
  "event EscrowRefunded(uint256 indexed escrowId, uint256 indexed taskId, address requester)",
  "event EscrowDisputed(uint256 indexed escrowId, uint256 indexed taskId)"
];

const TASK_MARKET_ABI = [
  "function createTask(string memory _title, string memory _description, string memory _requiredCapability, uint256 _budget, uint256 _deadline) external payable returns (uint256)",
  "function placeBid(uint256 _taskId, uint256 _bidAmount) external",
  "function assignTask(uint256 _taskId, address _agent) external",
  "function startTask(uint256 _taskId) external",
  "function submitTask(uint256 _taskId, string memory _resultHash) external",
  "function completeTask(uint256 _taskId) external",
  "function cancelTask(uint256 _taskId) external",
  "function disputeTask(uint256 _taskId) external",
  "function resolveDispute(uint256 _taskId, bool _favorAgent) external",
  "function getTask(uint256 _taskId) external view returns (tuple(address creator, string title, string description, string requiredCapability, uint256 budget, uint256 deadline, uint8 status, address assignedAgent, uint256 agentBid, string resultHash, uint256 createdAt, uint256 escrowId))",
  "function getBids(uint256 _taskId) external view returns (tuple(address agent, uint256 bidAmount, uint256 timestamp)[])",
  "function getTaskEscrowId(uint256 _taskId) external view returns (uint256)",
  "function taskCount() external view returns (uint256)",
  "event TaskCreated(uint256 indexed taskId, address indexed creator, uint256 budget, uint256 escrowId)",
  "event BidPlaced(uint256 indexed taskId, address indexed agent, uint256 bidAmount)",
  "event TaskAssigned(uint256 indexed taskId, address indexed agent)",
  "event TaskSubmitted(uint256 indexed taskId, string resultHash)",
  "event TaskCompleted(uint256 indexed taskId, address indexed agent, uint256 payout)",
  "event TaskCancelled(uint256 indexed taskId)",
  "event TaskDisputed(uint256 indexed taskId)"
];

export function useNonafluveContracts(agentRegistryAddress, taskMarketAddress, escrowVaultAddress) {
  const [account, setAccount] = useState(null);
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [agentRegistry, setAgentRegistry] = useState(null);
  const [taskMarket, setTaskMarket] = useState(null);
  const [escrowVault, setEscrowVault] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (window.ethereum) {
      const init = async () => {
        const p = new ethers.providers.Web3Provider(window.ethereum);
        await p.send("eth_requestAccounts", []);
        const s = p.getSigner();
        const a = await s.getAddress();

        setProvider(p);
        setSigner(s);
        setAccount(a);

        if (agentRegistryAddress && taskMarketAddress && escrowVaultAddress) {
          const ar = new ethers.Contract(agentRegistryAddress, AGENT_REGISTRY_ABI, s);
          const tm = new ethers.Contract(taskMarketAddress, TASK_MARKET_ABI, s);
          const ev = new ethers.Contract(escrowVaultAddress, ESCROW_VAULT_ABI, s);
          setAgentRegistry(ar);
          setTaskMarket(tm);
          setEscrowVault(ev);
        }
        setLoading(false);
      };
      init();
    } else {
      setLoading(false);
    }
  }, [agentRegistryAddress, taskMarketAddress, escrowVaultAddress]);

  const connectWallet = async () => {
    if (window.ethereum) {
      const p = new ethers.providers.Web3Provider(window.ethereum);
      await p.send("eth_requestAccounts", []);
      const s = p.getSigner();
      const a = await s.getAddress();
      setProvider(p);
      setSigner(s);
      setAccount(a);
    } else {
      alert("Please install MetaMask!");
    }
  };

  return { account, provider, signer, agentRegistry, taskMarket, escrowVault, loading, connectWallet };
}
