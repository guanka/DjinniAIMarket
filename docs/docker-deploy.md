# Docker 部署说明

## 前置要求
- Docker 20.10+
- Docker Compose v2+

## 快速开始

### 1. 构建镜像
```bash
docker compose build
```

### 2. 启动服务
```bash
docker compose up -d
```

### 3. 验证
```bash
docker compose ps
curl http://localhost:8080
```

## 常用命令

| 操作 | 命令 |
|------|------|
| 启动 | `docker compose up -d` |
| 停止 | `docker compose down` |
| 重启 | `docker compose restart` |
| 查看日志 | `docker compose logs -f` |
| 重新构建 | `docker compose up -d --build` |

## 配置

### 端口
默认: `0.0.0.0:8080`

修改 `docker-compose.yml` 中的端口映射:
```yaml
ports:
  - "your-port:80"
```

### 环境变量
```bash
# 创建 .env 文件
cp .env.example .env

# 编辑配置
vi .env
```

## 前端构建说明

Docker 构建分两个阶段:
1. **Builder**: Node 20 Alpine 编译 React 应用
2. **Nginx**: Alpine 运行 nginx 提供静态文件

## 故障排除

### 端口占用
```bash
# 查看端口占用
lsof -i :8080

# 或修改 docker-compose.yml 中的端口
```

### 清理重建
```bash
docker compose down -v
docker compose up -d --build
```

### 查看日志
```bash
docker compose logs frontend
docker compose logs -f --tail=100
```
