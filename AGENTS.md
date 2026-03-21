# AGENTS.md - Aurora Mesh Development Guide

## Build & Test Commands

### Smart Contracts
```bash
# Compile contracts
npm run compile

# Run all tests (Hardhat uses Mocha/Chai)
npm run test

# Run single test file
hardhat test test/YourTestFile.js

# Run specific test in file (use .only in test)
hardhat test

# Start local Hardhat node
npm run node

# Deploy contracts
npm run deploy:localhost  # Local development
npm run deploy:polygon      # Polygon mainnet/testnet
```

### Frontend
```bash
# Start development server
cd frontend && npm start

# Build for production
cd frontend && npm run build
```

## Solidity Style Guidelines

### File Structure
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

// OpenZeppelin imports first
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

// Local imports last
import "./AgentRegistry.sol";

contract ContractName is Ownable, ReentrancyGuard { }
```

### Naming Conventions
- **Contracts**: PascalCase (`AgentRegistry`, `TaskMarket`)
- **Functions**: camelCase (`registerAgent`, `getTask`)
- **Parameters**: underscore prefix (`_name`, `_agent`)
- **Events**: PascalCase, descriptive (`AgentRegistered`, `TaskCreated`)
- **Structs**: PascalCase (`Agent`, `Task`, `Bid`)
- **State Variables**: camelCase, public when needed (`agentRegistry`, `taskCount`)
- **Constants**: UPPER_CASE (`MAX_SUPPLY`)
- **Enums**: PascalCase (`TaskStatus`, `Open`)

### Error Handling
```solidity
// Use require() with descriptive messages
require(!agents[msg.sender].isRegistered, "Agent already registered");
require(_budget > 0, "Budget required");
require(msg.value >= _budget, "Insufficient budget");

// Validate inputs first, then business logic
```

### Security Patterns
- Always inherit `Ownable` for admin functions
- Always use `ReentrancyGuard` on state-changing external functions
- Use `nonReentrant` modifier on payable functions
- Separate public/external functions from internal helpers
- Validate addresses: `require(_addr != address(0), "Invalid address")`

### Gas Optimization
- Use `uint256` for all integers (EVM native word size)
- Use `memory` for temporary data, `storage` for state
- Batch operations where possible
- Use `view` and `pure` for read-only functions
- Set optimizer in hardhat.config.js (runs: 200)

## React/JavaScript Style Guidelines

### Import Order
```javascript
// 1. React
import React, { useState, useEffect } from 'react';

// 2. External libraries
import { ethers } from 'ethers';

// 3. Local modules
import { useAuroraContracts } from './hooks/useAuroraContracts';
```

### Component Structure
```javascript
// Functional components preferred
function ComponentName({ prop1, prop2 }) {
  // 1. State hooks first
  const [state1, setState1] = useState(initial);

  // 2. Effect hooks second
  useEffect(() => {
    // effect logic
  }, [dependencies]);

  // 3. Event handlers
  const handleAction = async () => {
    try {
      // async logic
    } catch (e) {
      alert(e.message.slice(0, 100));
    }
  };

  // 4. Return JSX
  return <div className="component">...</div>;
}

export default ComponentName;
```

### State Management
- Use `useState` for local component state
- Use `useEffect` for side effects and external data
- Always include dependency array in useEffect
- Prefer array destructuring: `const [value, setValue] = useState()`

### Smart Contract Interactions
```javascript
// Always use async/await for contract calls
const tx = await contract.method(args);
await tx.wait(); // Wait for transaction confirmation

// Parse/format values
const amountWei = ethers.utils.parseEther(amount);
const amountEth = ethers.utils.formatEther(amountWei);

// Handle errors gracefully
try {
  const result = await contract.method();
} catch (e) {
  alert(e.message.slice(0, 100));
  console.error(e);
}
```

### Error Handling
- Use `try/catch` for all async operations
- Show user-friendly messages with `alert()`
- Log errors to console with `console.error()`
- Slice long error messages: `e.message.slice(0, 100)`

### CSS Class Naming
- Use kebab-case for class names: `task-card`, `bid-section`
- Keep names semantic and descriptive
- Avoid overly nested selectors

### Type Safety
- If using TypeScript: Avoid `any`, use `unknown` or `unknown[]`
- Use interfaces for prop types
- Use type guards for runtime validation
- Never use `@ts-ignore` or `@ts-expect-error`

## Testing

### Test Organization
- No test files currently exist in the project
- When adding tests, use `.test.js` or `.spec.js` extension
- Place tests in `test/` directory matching contract structure
- Hardhat uses Mocha/Chai by default

### Running Tests
```bash
# All tests
npm run test

# Single file
hardhat test test/AgentRegistry.test.js

# Specific test (use .only)
describe("Contract", () => {
  it("should do something", async () => {
    // test code
  });
});
```

## Environment Variables
Create `.env` from `.env.example`:
- `CHAIN_ID`: Blockchain network ID (137 for Polygon)
- `RPC_URL`: RPC endpoint URL
- `POLYGON_RPC_URL`: Polygon mainnet RPC
- `POLYGON_AMOY_RPC_URL`: Polygon Amoy testnet RPC
- `PRIVATE_KEY`: Deployment private key (NEVER commit)

## Hardhat Networks
- `hardhat`: In-memory testing network
- `localhost`: http://127.0.0.1:8545 (via `npm run node`)
- `polygon`: Polygon mainnet
- `polygonAmoy`: Polygon Amoy testnet (chainId: 80002)

## Gas & Platform Fees
- Platform fee: 250 basis points (2.5%)
- Calculated as: `(amount * 250) / 10000`
- Max platform fee configurable: `<= 1000` (10%)
