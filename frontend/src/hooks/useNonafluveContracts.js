import { useState, useEffect } from 'react';
import { Connection, PublicKey, clusterApiUrl } from '@solana/web3.js';
import {
  useWallet,
  useConnection,
} from '@solana/wallet-adapter-react';

const PROGRAM_IDS = {
  agentRegistry: 'AGENTREGISTRY_PROGRAM_ID',
  taskMarket: 'TASKMARKET_PROGRAM_ID',
  escrowVault: 'ESCROWVAULT_PROGRAM_ID',
  reputationLedger: 'REPUTATIONLEDGER_PROGRAM_ID',
};

export function useNonafluveContracts() {
  const { connection } = useConnection();
  const { publicKey, signTransaction, signAllTransactions } = useWallet();
  const [agentRegistry, setAgentRegistry] = useState(null);
  const [taskMarket, setTaskMarket] = useState(null);
  const [escrowVault, setEscrowVault] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (publicKey) {
      setAgentRegistry({
        programId: new PublicKey(PROGRAM_IDS.agentRegistry),
        pubkey: publicKey,
      });
      setTaskMarket({
        programId: new PublicKey(PROGRAM_IDS.taskMarket),
        pubkey: publicKey,
      });
      setEscrowVault({
        programId: new PublicKey(PROGRAM_IDS.escrowVault),
        pubkey: publicKey,
      });
      setLoading(false);
    }
  }, [publicKey, connection]);

  const connectWallet = async () => {
  };

  return {
    publicKey,
    agentRegistry,
    taskMarket,
    escrowVault,
    loading,
    connectWallet,
    connection,
  };
}
