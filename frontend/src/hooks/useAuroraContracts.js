import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';

const AGENT_REGISTRY_ABI = [
  "function registerAgent(string memory _name, string[] memory _capabilities) external",
  "function updateAgent(string memory _name, string[] memory _capabilities) external",
  "function getAgent(address _agent) external view returns (tuple(address owner, string name, string[] capabilities, uint256 reputation, bool isRegistered, uint256 totalTasksCompleted, uint256 totalEarned))",
  "function isRegistered(address _agent) external view returns (bool)",
  "function getAllAgents() external view returns (address[])"
];

const TASK_MARKET_ABI = [
  "function createTask(string memory _title, string memory _description, string memory _requiredCapability, uint256 _budget, uint256 _deadline) external payable returns (uint256)",
  "function placeBid(uint256 _taskId, uint256 _bidAmount) external",
  "function assignTask(uint256 _taskId, address _agent) external",
  "function startTask(uint256 _taskId) external",
  "function submitTask(uint256 _taskId, string memory _resultHash) external",
  "function completeTask(uint256 _taskId) external",
  "function cancelTask(uint256 _taskId) external",
  "function getTask(uint256 _taskId) external view returns (tuple(address creator, string title, string description, string requiredCapability, uint256 budget, uint256 deadline, uint8 status, address assignedAgent, uint256 agentBid, string resultHash, uint256 createdAt))",
  "function getBids(uint256 _taskId) external view returns (tuple(address agent, uint256 bidAmount, uint256 timestamp)[])",
  "function taskCount() external view returns (uint256)",
  "event TaskCreated(uint256 indexed taskId, address indexed creator, uint256 budget)",
  "event TaskAssigned(uint256 indexed taskId, address indexed agent)",
  "event TaskCompleted(uint256 indexed taskId, address indexed agent, uint256 payout)"
];

export function useAuroraContracts(agentRegistryAddress, taskMarketAddress) {
  const [account, setAccount] = useState(null);
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [agentRegistry, setAgentRegistry] = useState(null);
  const [taskMarket, setTaskMarket] = useState(null);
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

        if (agentRegistryAddress && taskMarketAddress) {
          const ar = new ethers.Contract(agentRegistryAddress, AGENT_REGISTRY_ABI, s);
          const tm = new ethers.Contract(taskMarketAddress, TASK_MARKET_ABI, s);
          setAgentRegistry(ar);
          setTaskMarket(tm);
        }
        setLoading(false);
      };
      init();
    } else {
      setLoading(false);
    }
  }, [agentRegistryAddress, taskMarketAddress]);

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

  return { account, provider, signer, agentRegistry, taskMarket, loading, connectWallet };
}
