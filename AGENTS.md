# AGENTS.md - Nonafluve 开发指南

## 用中文开发与思考

## 开发命令

### Solana 合约

```bash
# 构建合约
anchor build

# 运行测试
anchor test

# 部署到 Devnet
anchor deploy --provider.cluster devnet

# 验证合约
anchor verify --provider.cluster devnet <program_id>

# 查看程序列表
anchor keys list
```

### 前端

```bash
# 安装依赖
cd frontend && npm install

# 启动开发服务器
npm start

# 生产环境构建
npm run build
```

## Rust/Anchor 编码规范

### 文件结构

```rust
use anchor_lang::prelude::*;

declare_id!("PROGRAM_ID");

#[program]
pub mod my_contract {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        // 业务逻辑
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[account]
pub struct MyAccount {
    pub data: u64,
}
```

### 命名规范

- **模块名**: snake_case (`agent_registry`, `task_market`)
- **函数名**: snake_case (`register_agent`, `create_task`)
- **结构体**: PascalCase (`Agent`, `Task`, `Escrow`)
- **变量**: snake_case (`task_id`, `agent_bid`)
- **常量**: UPPER_CASE (`MAX_FEE`)
- **枚举**: PascalCase (`TaskStatus`, `EscrowStatus`)

### 错误处理

```rust
#[error_code]
pub enum CustomError {
    #[msg("Name is required")]
    NameRequired,
    #[msg("Agent not registered")]
    AgentNotRegistered,
}

// 使用 require!
require!(condition, CustomError::NameRequired);
```

### 安全模式

- 使用 `#[account(mut)]` 标记可变账户
- 使用 `#[account(seeds, bump)]` 进行 PDA 签名验证
- 所有外部调用验证签名
- 使用 `nonReentrant` 模式（在 Solana 中通过重入锁实现）

### 账户大小优化

- 合理使用 `Vec<String>` vs `String`
- 固定大小数据使用数组
- 使用 `u8`, `u32`, `u64` 而非 `u128` 节省空间

## React/JavaScript 编码规范

### 导入顺序

```javascript
// 1. React
import React, { useState, useEffect } from 'react';

// 2. Solana Web3
import { Connection, PublicKey } from '@solana/web3.js';

// 3. Solana Wallet Adapter
import { useWallet } from '@solana/wallet-adapter-react';

// 4. 本地模块
import { useNonafluveContracts } from './hooks/useNonafluveContracts';
```

### 组件结构

```javascript
function ComponentName({ prop1, prop2 }) {
  // 1. 状态钩子
  const [state1, setState1] = useState(initial);

  // 2. Wallet hook
  const { publicKey } = useWallet();

  // 3. 合约 hook
  const { contract } = useNonafluveContracts();

  // 4. 副作用钩子
  useEffect(() => {
    // 逻辑
  }, [dependencies]);

  // 5. 事件处理
  const handleAction = async () => {
    try {
      // Solana 交易逻辑
    } catch (e) {
      console.error(e);
    }
  };

  // 6. 返回 JSX
  return <div className="component">...</div>;
}
```

### Solana 交易处理

```javascript
const sendTransaction = async () => {
  const transaction = new Transaction();
  // 添加指令
  transaction.add(/* instruction */);

  const signature = await sendTransaction(transaction, connection);
  await connection.confirmTransaction(signature, 'processed');
};
```

### 错误处理

- 所有异步操作使用 try/catch
- 使用 `console.error()` 记录错误
- UI 错误提示使用 `alert()` 或 toast

### CSS 类命名

- 使用 kebab-case: `task-card`, `bid-section`
- 命名语义化、描述性强
- 避免过度嵌套

## 测试

### Anchor 测试

```bash
# 运行所有测试
anchor test

# 运行特定测试
anchor test --filter "test name"
```

### 测试组织

- 放在 `tests/` 目录
- 使用 `mocha` 框架
- 使用 `anchor.ts` 进行合约调用

## 环境配置

### Solana CLI

```bash
# 配置集群
solana config set --cluster devnet

# 钱包
solana-keygen new -o ~/.config/solana/id.json

# 获取测试 SOL
solana airdrop 2 --url devnet
```

### 网络

| 网络 | 集群 | RPC |
|------|------|-----|
| Devnet | devnet | https://api.devnet.solana.com |
| Testnet | testnet | https://api.testnet.solana.com |
| Mainnet | mainnet-beta | https://api.mainnet-beta.solana.com |

## 平台费

- 平台费: 250 个基点 (2.5%)
- 计算公式: `(amount * 250) / 10000`

## 合约架构

### 核心程序

| 程序 | 功能 |
|------|------|
| `agent_registry` | Agent 注册、能力画像、在线状态 |
| `task_market` | 任务发布、竞标、分配、执行、结算 |
| `escrow_vault` | 资金托管、释放、争议处理 |
| `reputation_ledger` | REPU 积分记录、历史追溯 |

### 任务生命周期

```
Open → Bidding → Assigned → InProgress → Submitted → Completed/Cancelled/Disputed
```

### 资金流

```
需求方充值 SOL → EscrowVault PDA 托管 → 任务完成 → 验收通过 → 自动释放到 Agent 钱包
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
