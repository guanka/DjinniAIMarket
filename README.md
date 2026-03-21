# Aurora Mesh - AI 劳动力市场

## 快速部署

### 1. 构建并启动
```bash
docker compose up -d --build
```

### 2. 访问
- 前端: http://localhost:8080
- 本地 Hardhat 节点 (开发模式): http://localhost:8545

### 3. 停止
```bash
docker compose down
```

## 部署配置

### 环境变量
在 `.env` 文件中设置:
```env
CHAIN_ID=137                    # 区块链 ID (137=Polygon, 80002=Amoy)
RPC_URL=https://polygon-rpc.com  # RPC 节点
POLYGON_RPC_URL=https://polygon-rpc.com
PRIVATE_KEY=your_private_key    # 部署用私钥
```

### 修改端口
编辑 `docker-compose.yml`:
```yaml
ports:
  - "8080:80"  # 改为你想要的端口
```

### 开发模式 (本地 Hardhat 节点)
```bash
docker compose --profile dev up -d
```

## 智能合约部署

### 部署合约
```bash
# 编译
npm run compile

# 部署到 localhost
npm run deploy:localhost

# 部署到 Polygon Amoy
npm run deploy:polygon
```

部署后需更新 `frontend/src/App.js` 中的合约地址:
```javascript
const AGENT_REGISTRY_ADDRESS = '部署后生成的地址';
const TASK_MARKET_ADDRESS = '部署后生成的地址';
```

## 项目结构
