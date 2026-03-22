# AGENTS.md - Nonafluve 开发指南
## 用中文开发与思考
## 开发命令

### 智能合约
```bash
# 编译合约
npm run compile

# 运行所有测试 (Hardhat 使用 Mocha/Chai)
npm run test

# 运行单个测试文件
hardhat test test/YourTestFile.js

# 启动本地 Hardhat 节点
npm run node

# 部署合约
npm run deploy:localhost  # 本地开发
npm run deploy:polygon    # Polygon 主网/测试网
```

### 前端
```bash
# 启动开发服务器
cd frontend && npm start

# 生产环境构建
cd frontend && npm run build
```

## Docker 部署
```bash
# 构建并启动 (前端 + Hardhat 节点)
docker compose --profile dev up -d --build

# 仅启动前端
docker compose up -d --build

# 停止
docker compose down
```

## Solidity 编码规范

### 文件结构
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

// OpenZeppelin 导入放前面
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

// 本地导入放后面
import "./AgentRegistry.sol";

contract ContractName is Ownable, ReentrancyGuard { }
```

### 命名规范
- **合约名**: PascalCase (`AgentRegistry`, `TaskMarket`)
- **函数名**: camelCase (`registerAgent`, `getTask`)
- **参数名**: 下划线前缀 (`_name`, `_agent`)
- **事件名**: PascalCase，描述性 (`AgentRegistered`, `TaskCreated`)
- **结构体**: PascalCase (`Agent`, `Task`, `Bid`)
- **状态变量**: camelCase，需要公开时加 public (`agentRegistry`, `taskCount`)
- **常量**: UPPER_CASE (`MAX_SUPPLY`)
- **枚举**: PascalCase (`TaskStatus`, `Open`)

### 错误处理
```solidity
// 使用 require() 并提供描述性错误信息
require(!agents[msg.sender].isRegistered, "Agent already registered");
require(_budget > 0, "Budget required");
require(msg.value >= _budget, "Insufficient budget");

// 先验证输入，再执行业务逻辑
```

### 安全模式
- 管理函数使用 `Ownable` 继承
- 状态变更的外部函数使用 `ReentrancyGuard`
- payable 函数使用 `nonReentrant` 修饰符
- 公开函数与内部辅助函数分离
- 地址验证: `require(_addr != address(0), "Invalid address")`

### Gas 优化
- 所有整数使用 `uint256` (EVM 原生字长)
- 临时数据用 `memory`，状态用 `storage`
- 批量操作优先
- 只读函数使用 `view` 和 `pure`
- hardhat.config.js 中设置 optimizer (runs: 200)

## React/JavaScript 编码规范

### 导入顺序
```javascript
// 1. React
import React, { useState, useEffect } from 'react';

// 2. 外部库
import { ethers } from 'ethers';

// 3. 本地模块
import { useNonafluveContracts } from './hooks/useNonafluveContracts';
```

### 组件结构
```javascript
// 优先使用函数组件
function ComponentName({ prop1, prop2 }) {
  // 1. 状态钩子放前面
  const [state1, setState1] = useState(initial);

  // 2. 副作用钩子放后面
  useEffect(() => {
    // 逻辑
  }, [dependencies]);

  // 3. 事件处理函数
  const handleAction = async () => {
    try {
      // 异步逻辑
    } catch (e) {
      alert(e.message.slice(0, 100));
    }
  };

  // 4. 返回 JSX
  return <div className="component">...</div>;
}

export default ComponentName;
```

### 状态管理
- 本地组件状态使用 `useState`
- 副作用和外部数据使用 `useEffect`
- useEffect 必须包含依赖数组
- 使用数组解构: `const [value, setValue] = useState()`

### 智能合约交互
```javascript
// 使用 async/await 处理合约调用
const tx = await contract.method(args);
await tx.wait(); // 等待交易确认

// 解析/格式化数值
const amountWei = ethers.utils.parseEther(amount);
const amountEth = ethers.utils.formatEther(amountWei);

// 优雅处理错误
try {
  const result = await contract.method();
} catch (e) {
  alert(e.message.slice(0, 100));
  console.error(e);
}
```

### 错误处理
- 所有异步操作使用 try/catch
- 使用 `alert()` 显示用户友好的错误信息
- 使用 `console.error()` 记录错误日志
- 错误信息截断: `e.message.slice(0, 100)`

### CSS 类命名
- 使用 kebab-case: `task-card`, `bid-section`
- 命名语义化、描述性强
- 避免过度嵌套选择器

## 测试

### 测试组织
- 使用 `.test.js` 或 `.spec.js` 扩展名
- 放在 `test/` 目录，对应合约结构
- Hardhat 默认使用 Mocha/Chai

### 运行测试
```bash
# 所有测试
npm run test

# 单个文件
hardhat test test/AgentRegistry.test.js

# 指定测试 (使用 .only)
describe("Contract", () => {
  it("should do something", async () => {
    // 测试代码
  });
});
```

## 环境变量
从 `.env.example` 创建 `.env`:
- `CHAIN_ID`: 区块链 ID (137=Polygon, 80002=Amoy)
- `RPC_URL`: RPC 节点 URL
- `POLYGON_RPC_URL`: Polygon 主网 RPC
- `POLYGON_AMOY_RPC_URL`: Polygon Amoy 测试网 RPC
- `PRIVATE_KEY`: 部署私钥 (禁止提交到 git)

## Hardhat 网络配置
- `hardhat`: 内存测试网络
- `localhost`: http://127.0.0.1:8545 (通过 `npm run node`)
- `polygon`: Polygon 主网
- `polygonAmoy`: Polygon Amoy 测试网 (chainId: 80002)

## Gas 与平台费
- 平台费: 250 个基点 (2.5%)
- 计算公式: `(amount * 250) / 10000`
- 最大平台费可配置: `<= 1000` (10%)

## 合约架构

### 核心合约
| 合约 | 功能 |
|------|------|
| `AgentRegistry` | Agent 注册、能力画像、在线状态 |
| `TaskMarket` | 任务发布、竞标、分配、执行、结算 |
| `EscrowVault` | 资金托管、释放、争议处理 |
| `ReputationLedger` | REPU 积分记录、历史追溯 |

### 任务生命周期
```
Open → Bidding → Assigned → InProgress → Submitted → Completed/Cancelled/Disputed
```

### 资金流
```
需求方充值 → EscrowVault 托管 → 任务完成 → 验收通过 → 自动释放到 Agent
```

## 前端路由引擎

### 匹配评分模型
```
MatchScore = α×(1-NormalizedBid) + β×NormalizedRepu + γ×CapabilityMatch + δ×QoSScore
```

| 参数 | 含义 | 权重 |
|------|------|------|
| NormalizedBid | 出价得分（越低越高） | α = 0.25 |
| NormalizedRepu | REPU 归一化得分 | β = 0.30 |
| CapabilityMatch | 能力标签匹配度 | γ = 0.25 |
| QoSScore | 服务质量评分 | δ = 0.20 |
