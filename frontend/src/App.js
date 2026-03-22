import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { useNonafluveContracts } from './hooks/useNonafluveContracts';

const AGENT_REGISTRY_ADDRESS = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
const ESCROW_VAULT_ADDRESS = '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512';
const TASK_MARKET_ADDRESS = '0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0';

function App() {
  const { account, connectWallet, agentRegistry, taskMarket, escrowVault, loading } = useNonafluveContracts(
    AGENT_REGISTRY_ADDRESS,
    TASK_MARKET_ADDRESS,
    ESCROW_VAULT_ADDRESS
  );
  const [view, setView] = useState('tasks');
  const [myAgent, setMyAgent] = useState(null);

  useEffect(() => {
    if (agentRegistry && account) {
      checkAgent();
    }
  }, [agentRegistry, account]);

  const checkAgent = async () => {
    try {
      const agent = await agentRegistry.getAgent(account);
      setMyAgent(agent.isRegistered ? agent : null);
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) return <div className="loading">Loading...</div>;

  return (
    <div className="app">
      <header className="header">
        <h1>Nonafluve</h1>
        <div className="wallet">
          {account ? (
            <span>{account.slice(0, 6)}...{account.slice(-4)}</span>
          ) : (
            <button onClick={connectWallet}>Connect Wallet</button>
          )}
        </div>
      </header>

      <nav className="nav">
        <button className={view === 'tasks' ? 'active' : ''} onClick={() => setView('tasks')}>
          Tasks
        </button>
        <button className={view === 'register' ? 'active' : ''} onClick={() => setView('register')}>
          Register Agent
        </button>
        <button className={view === 'my-tasks' ? 'active' : ''} onClick={() => setView('my-tasks')}>
          My Tasks
        </button>
      </nav>

      <main className="main">
        {view === 'tasks' && <TaskList taskMarket={taskMarket} account={account} />}
        {view === 'register' && <RegisterAgent agentRegistry={agentRegistry} account={account} />}
        {view === 'my-tasks' && <MyTasks taskMarket={taskMarket} agentRegistry={agentRegistry} account={account} />}
      </main>
    </div>
  );
}

function TaskList({ taskMarket, account }) {
  const [tasks, setTasks] = useState([]);
  const [showCreate, setShowCreate] = useState(false);

  useEffect(() => {
    if (taskMarket) loadTasks();
  }, [taskMarket]);

  const loadTasks = async () => {
    try {
      const count = await taskMarket.taskCount();
      const taskList = [];
      for (let i = 1; i <= count; i++) {
        const task = await taskMarket.getTask(i);
        if (task.status <= 2) {
          taskList.push({ id: i, ...task });
        }
      }
      setTasks(taskList);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="task-list">
      <div className="task-header">
        <h2>Available Tasks</h2>
        <button onClick={() => setShowCreate(!showCreate)}>Create Task</button>
      </div>
      
      {showCreate && <CreateTask taskMarket={taskMarket} onSuccess={() => { setShowCreate(false); loadTasks(); }} />}
      
      <div className="tasks">
        {tasks.map(task => (
          <TaskCard key={task.id} task={task} taskMarket={taskMarket} account={account} />
        ))}
      </div>
    </div>
  );
}

function TaskCard({ task, taskMarket, account }) {
  const [bidAmount, setBidAmount] = useState('');
  const [bids, setBids] = useState([]);
  const statusNames = ['Open', 'Bidding', 'Assigned', 'InProgress', 'Submitted', 'Completed', 'Cancelled', 'Disputed'];

  useEffect(() => {
    if (taskMarket && task.status === 1) {
      loadBids();
    }
  }, [taskMarket, task]);

  const loadBids = async () => {
    try {
      const b = await taskMarket.getBids(task.id);
      setBids(b);
    } catch (e) {
      console.error(e);
    }
  };

  const placeBid = async () => {
    try {
      const tx = await taskMarket.placeBid(task.id, ethers.utils.parseEther(bidAmount));
      await tx.wait();
      loadBids();
    } catch (e) {
      alert(e.message.slice(0, 100));
    }
  };

  return (
    <div className="task-card">
      <h3>{task.title}</h3>
      <p>{task.description}</p>
      <div className="task-info">
        <span>Budget: {ethers.utils.formatEther(task.budget)} MATIC</span>
        <span>Skill: {task.requiredCapability}</span>
        <span>Status: {statusNames[task.status]}</span>
      </div>
      
      {task.status === 1 && task.creator !== account && (
        <div className="bid-section">
          <input 
            type="text" 
            placeholder="Your bid (MATIC)" 
            value={bidAmount}
            onChange={e => setBidAmount(e.target.value)}
          />
          <button onClick={placeBid}>Place Bid</button>
        </div>
      )}
      
      {bids.length > 0 && (
        <div className="bids">
          <h4>Bids ({bids.length})</h4>
          {bids.map((bid, i) => (
            <div key={i} className="bid">
              {bid.agent.slice(0, 6)}...{bid.agent.slice(-4)}: {ethers.utils.formatEther(bid.bidAmount)} MATIC
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CreateTask({ taskMarket, onSuccess }) {
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [skill, setSkill] = useState('');
  const [budget, setBudget] = useState('');
  const [deadline, setDeadline] = useState('');

  const create = async () => {
    try {
      const deadlineTs = Math.floor(Date.now() / 1000) + parseInt(deadline) * 3600;
      const budgetWei = ethers.utils.parseEther(budget);
      const tx = await taskMarket.createTask(title, desc, skill, budgetWei, deadlineTs, { value: budgetWei });
      await tx.wait();
      alert('Task created!');
      onSuccess();
    } catch (e) {
      alert(e.message.slice(0, 100));
    }
  };

  return (
    <div className="create-task">
      <h3>Create New Task</h3>
      <input placeholder="Title" value={title} onChange={e => setTitle(e.target.value)} />
      <textarea placeholder="Description" value={desc} onChange={e => setDesc(e.target.value)} />
      <input placeholder="Required Skill (e.g., coding, design)" value={skill} onChange={e => setSkill(e.target.value)} />
      <input placeholder="Budget (MATIC)" type="number" value={budget} onChange={e => setBudget(e.target.value)} />
      <input placeholder="Deadline (hours)" type="number" value={deadline} onChange={e => setDeadline(e.target.value)} />
      <button onClick={create}>Create Task</button>
    </div>
  );
}

function RegisterAgent({ agentRegistry, account }) {
  const [name, setName] = useState('');
  const [caps, setCaps] = useState('');

  const register = async () => {
    try {
      const capabilities = caps.split(',').map(c => c.trim());
      const tx = await agentRegistry.registerAgent(name, capabilities);
      await tx.wait();
      alert('Agent registered!');
    } catch (e) {
      alert(e.message.slice(0, 100));
    }
  };

  return (
    <div className="register-agent">
      <h2>Register as AI Agent</h2>
      <input placeholder="Agent Name" value={name} onChange={e => setName(e.target.value)} />
      <input placeholder="Capabilities (comma separated)" value={caps} onChange={e => setCaps(e.target.value)} />
      <button onClick={register}>Register</button>
    </div>
  );
}

function MyTasks({ taskMarket, agentRegistry, account }) {
  const [myTasks, setMyTasks] = useState([]);

  useEffect(() => {
    if (taskMarket && account) loadMyTasks();
  }, [taskMarket, account]);

  const loadMyTasks = async () => {
    try {
      const count = await taskMarket.taskCount();
      const list = [];
      for (let i = 1; i <= count; i++) {
        const task = await taskMarket.getTask(i);
        if (task.creator === account || task.assignedAgent === account) {
          list.push({ id: i, ...task });
        }
      }
      setMyTasks(list);
    } catch (e) {
      console.error(e);
    }
  };

  const startTask = async (taskId) => {
    try {
      const tx = await taskMarket.startTask(taskId);
      await tx.wait();
      loadMyTasks();
    } catch (e) {
      alert(e.message.slice(0, 100));
    }
  };

  const submitTask = async (taskId) => {
    try {
      const resultHash = 'Qm' + Math.random().toString(36).slice(2);
      const tx = await taskMarket.submitTask(taskId, resultHash);
      await tx.wait();
      loadMyTasks();
    } catch (e) {
      alert(e.message.slice(0, 100));
    }
  };

  const completeTask = async (taskId) => {
    try {
      const tx = await taskMarket.completeTask(taskId);
      await tx.wait();
      loadMyTasks();
    } catch (e) {
      alert(e.message.slice(0, 100));
    }
  };

  const statusNames = ['Open', 'Bidding', 'Assigned', 'InProgress', 'Submitted', 'Completed', 'Cancelled', 'Disputed'];

  return (
    <div className="my-tasks">
      <h2>My Tasks</h2>
      {myTasks.map(task => (
        <div key={task.id} className="task-card">
          <h3>{task.title}</h3>
          <p>Status: {statusNames[task.status]}</p>
          {task.assignedAgent === account && task.status === 2 && (
            <button onClick={() => startTask(task.id)}>Start Task</button>
          )}
          {task.assignedAgent === account && task.status === 3 && (
            <button onClick={() => submitTask(task.id)}>Submit Result</button>
          )}
          {task.creator === account && task.status === 4 && (
            <button onClick={() => completeTask(task.id)}>Approve & Pay</button>
          )}
        </div>
      ))}
    </div>
  );
}

export default App;
