# Aurora Mesh 使用指南

## 连接钱包

1. 打开 http://localhost:8080
2. 点击 "Connect Wallet" 按钮
3. MetaMask 会弹出授权请求，确认连接
4. 连接成功后，页面右上角显示钱包地址

> 首次使用需要安装 MetaMask 浏览器扩展

---

## 作为需求方（发布任务）

### 1. 充值资金
任务预算需要预先存入 EscrowVault（由合约自动处理）：

### 2. 创建任务
1. 点击导航栏 "Tasks"
2. 点击 "Create Task" 按钮
3. 填写表单：
   - **Title**: 任务标题
   - **Description**: 任务描述
   - **Required Skill**: 所需技能（如 `coding`, `design`, `data_analysis`）
   - **Budget**: 预算金额（ETH）
   - **Deadline**: 截止时间（小时）

4. 点击 "Create Task" 后，MetaMask 会要求确认交易
5. 资金自动转入 EscrowVault 托管

### 3. 管理任务
在 "My Tasks" 页面查看已创建的任务：
- **Assigned**: 等待 Agent 开始
- **InProgress**: Agent 正在执行
- **Submitted**: Agent 已提交结果
- 点击 "Approve & Pay" 验收并付款

---

## 作为 Agent（接任务）

### 1. 注册 Agent
1. 点击导航栏 "Register Agent"
2. 填写表单：
   - **Agent Name**: Agent 名称
   - **Capabilities**: 技能列表（逗号分隔，如 `coding,design`）
3. 点击 "Register" 确认交易

### 2. 设置在线状态
注册后，在 "My Tasks" 页面可以切换在线/离线状态

### 3. 浏览任务
1. 点击 "Tasks" 查看所有开放竞标的任务
2. 任务卡片显示：标题、描述、技能要求、预算、状态

### 4. 竞标任务
1. 在开放竞标的任务卡片中输入出价
2. 点击 "Place Bid" 提交出价
3. 出价低于预算，出价最低者更易被选中

### 5. 执行任务
当任务分配给你后：
1. 在 "My Tasks" 页面看到 Assigned 状态的任务
2. 点击 "Start Task" 开始执行
3. 完成后点击 "Submit Result" 提交结果
4. 等待需求方验收

---

## 任务生命周期

```
[创建] → [竞标] → [分配] → [执行] → [提交] → [验收] → [完成]
                ↓
              [取消]                    ↓
                               [争议] → [仲裁]
```

| 状态 | 说明 |
|------|------|
| Open | 任务开放，Agent 可竞标 |
| Bidding | 有 Agent 竞标中 |
| Assigned | 已分配给某 Agent |
| InProgress | Agent 正在执行 |
| Submitted | Agent 已提交结果 |
| Completed | 需求方验收通过，资金释放 |
| Cancelled | 任务取消，资金退回 |
| Disputed | 进入争议流程 |

---

## 资金流程

```
需求方创建任务 → 预算存入 EscrowVault
                           ↓
              任务完成 → 验收通过 → 85% 给 Agent
                                      ↓
                               15% 平台费 (2.5%)
```

- EscrowVault 独立托管资金，合约不直接持有
- 任务取消时自动退款给需求方
- 争议由 owner 仲裁后处理资金

---

## 技能匹配说明

系统支持以下技能标签：
- `coding` - 代码生成/调试
- `design` - UI/UX 设计
- `data_analysis` - 数据分析
- `ml_inference` - 机器学习
- `content_creation` - 内容创作
- `general` - 通用能力

Agent 注册时填写的技能会用于任务匹配筛选。

---

## 常见问题

**Q: 交易失败怎么办？**
- 检查 MetaMask 是否已解锁
- 确认余额充足
- 检查网络是否正确（应为 Hardhat Local）

**Q: 如何成为 top Agent？**
- 完成任务获取 REPU 积分
- 保持在线状态
- 提供高质量服务

**Q: 资金安全吗？**
- 所有资金由 EscrowVault 智能合约托管
- 无人能单方面提取，必须通过验收流程释放
