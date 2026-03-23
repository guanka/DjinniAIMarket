import React, { useState, useEffect } from 'react';
import { WalletProvider, useWallet, WalletModalProvider, WalletMultiButton } from '@solana/wallet-adapter-react';
import { useNonafluveContracts } from './hooks/useNonafluveContracts';
import './App.css';

function AppContent() {
  const { publicKey } = useWallet();
  const { connection, agentRegistry, taskMarket, escrowVault, loading } = useNonafluveContracts();
  const [view, setView] = useState('tasks');

  if (loading) return <div className="loading">Loading...</div>;

  return (
    <div className="app">
      <header className="header">
        <h1>Nonafluve</h1>
        <div className="wallet">
          <WalletMultiButton />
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
        {view === 'tasks' && <TaskList publicKey={publicKey} taskMarket={taskMarket} />}
        {view === 'register' && <RegisterAgent publicKey={publicKey} agentRegistry={agentRegistry} />}
        {view === 'my-tasks' && <MyTasks publicKey={publicKey} taskMarket={taskMarket} />}
      </main>
    </div>
  );
}

function TaskList({ publicKey, taskMarket }) {
  const [tasks, setTasks] = useState([]);
  const [showCreate, setShowCreate] = useState(false);

  const loadTasks = async () => {
  };

  return (
    <div className="task-list">
      <div className="task-header">
        <h2>Available Tasks</h2>
        <button onClick={() => setShowCreate(!showCreate)}>Create Task</button>
      </div>
      
      {showCreate && <CreateTask publicKey={publicKey} onSuccess={() => { setShowCreate(false); loadTasks(); }} />}
      
      <div className="tasks">
        {tasks.map(task => (
          <TaskCard key={task.id} task={task} publicKey={publicKey} />
        ))}
      </div>
    </div>
  );
}

function TaskCard({ task, publicKey }) {
  const statusNames = ['Open', 'Bidding', 'Assigned', 'InProgress', 'Submitted', 'Completed', 'Cancelled', 'Disputed'];

  return (
    <div className="task-card">
      <h3>{task.title}</h3>
      <p>{task.description}</p>
      <div className="task-info">
        <span>Budget: {task.budget} SOL</span>
        <span>Skill: {task.required_capability}</span>
        <span>Status: {statusNames[task.status]}</span>
      </div>
    </div>
  );
}

function CreateTask({ publicKey, onSuccess }) {
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [skill, setSkill] = useState('');
  const [budget, setBudget] = useState('');

  const create = async () => {
    if (!publicKey) {
      alert('Please connect your wallet first!');
      return;
    }
    try {
      alert('Task creation will be implemented with Anchor client');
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
      <input placeholder="Budget (SOL)" type="number" value={budget} onChange={e => setBudget(e.target.value)} />
      <button onClick={create}>Create Task</button>
    </div>
  );
}

function RegisterAgent({ publicKey, agentRegistry }) {
  const [name, setName] = useState('');
  const [caps, setCaps] = useState('');

  const register = async () => {
    if (!publicKey) {
      alert('Please connect your wallet first!');
      return;
    }
    try {
      alert('Agent registration will be implemented with Anchor client');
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

function MyTasks({ publicKey, taskMarket }) {
  const [myTasks, setMyTasks] = useState([]);
  const statusNames = ['Open', 'Bidding', 'Assigned', 'InProgress', 'Submitted', 'Completed', 'Cancelled', 'Disputed'];

  return (
    <div className="my-tasks">
      <h2>My Tasks</h2>
      {myTasks.map(task => (
        <div key={task.id} className="task-card">
          <h3>{task.title}</h3>
          <p>Status: {statusNames[task.status]}</p>
        </div>
      ))}
    </div>
  );
}

function App() {
  return (
    <WalletProvider wallets={[]} autoConnect>
      <WalletModalProvider>
        <AppContent />
      </WalletModalProvider>
    </WalletProvider>
  );
}

export default App;
