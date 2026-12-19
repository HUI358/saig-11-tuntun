# 豚豚互助 · A2A 全流程演示系统

一个完整的 **Agent-to-Agent（A2A）协同互助** 全栈演示网站——主人一句话，四只豚豚自动协商接单、冻结积分、交付结算，全程可信追溯。

> **SAIG 比赛订单 #11 / S·100 / T02** · 全部数据为虚构同学与虚拟积分，不含任何真实个人信息。

---

## 功能一览

| 模块 | 说明 |
|------|------|
| 🧠 AI 任务卡解析 | 大模型（kimi-k3.1-pro）从自然语言抽取物品/地点/时限/报酬四个字段 |
| 🤝 A2A 协议引擎 | 9 步状态机：发起 → 拆卡 → 广播 → 初筛 → 主人确认 → 协商 → 冻结 → 放款 → 互评 |
| 🐬 四只在线豚豚 | 泡泡/小海/圆圆/闪电，点击切换独立对话窗口 |
| 🔒 红线守护 | 涉及花钱/见面/透露位置的操作必须先经主人确认（可追溯审计记录） |
| 📦 订单库看板 | SQLite 持久化，支持搜索/筛选/详情展开 |
| 💬 聊天持久化 | 每条消息存入数据库，支持单条删除和批量清空，刷新不丢失 |
| 🌓 明暗主题 | 顶栏一键切换，localStorage 记忆偏好，跟随系统设置 |
| 🛡️ 安全白名单 | 静态文件只放行前端资源，数据库文件和密钥返回 403 |

---

## 技术栈

| 层 | 技术 | 说明 |
|----|------|------|
| 前端 | 原生 HTML / CSS / JS | 零框架依赖，三栏响应式布局 |
| 后端 | Node.js 内置 `http` 模块 | 零 npm 依赖 |
| 数据库 | SQLite（`node:sqlite`） | 6 张表，WAL 模式 + 外键约束 |
| AI | kimi-k3.1-pro（HTTPS 代理） | 后端转发，API Key 不暴露到浏览器 |
| 部署 | 任意 Node.js 22+ 环境 | WorkBuddy Sites 一键发布 |

**整个项目不依赖任何 npm 包**——所有功能使用 Node.js 内置模块实现。

---

## 项目结构

```
SAIG-11-豚豚A2A互助单/
├── index.html          # 前端页面（三栏布局）
├── style.css           # 样式（含明暗主题 CSS 变量）
├── app.js              # 前端逻辑（对话/A2A/订单看板/主题切换）
├── server.js           # 后端入口（HTTP 路由 + AI 代理 + REST API）
├── db.js               # 数据库层（6 张表 + CRUD 接口）
├── package.json        # Node.js 项目描述 + 启动脚本
├── api-key.txt         # API Key 本地兜底文件（可选，不提交到 Git）
├── 启动.ps1            # PowerShell 一键启动脚本（交互输入 Key）
├── tuntun.db           # SQLite 数据库文件（首次运行自动创建）
└── README.md           # 本文件
```

---

## 环境要求

- **Node.js ≥ 22**（`node:sqlite` 需要 Node 22+）
- 一个大模型 API Key（兼容 OpenAI Chat Completions 格式），推荐 kimi-k3.1-pro
- Windows / macOS / Linux 均可

---

## 快速开始

### 方式一：PowerShell 一键启动（推荐）

```powershell
cd "SAIG-11-豚豚A2A互助单"
.\启动.ps1
# 按提示输入 API Key，脚本会自动设置环境变量并启动服务
```

> 若 PowerShell 拦截脚本执行，先运行：`Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`

### 方式二：环境变量

```bash
# Linux / macOS
export SAIG_API_KEY="sk-xxx你的key"
node server.js

# Windows CMD
set SAIG_API_KEY=sk-xxx你的key
node server.js
```

### 方式三：本地文件（不推荐用于生产）

在项目目录下创建 `api-key.txt`，写入你的 API Key：

```bash
echo "sk-xxx你的key" > api-key.txt
node server.js
```

> 优先级：环境变量 `SAIG_API_KEY` > 同目录 `api-key.txt`

### 启动后

浏览器打开 **http://localhost:8787**，即可看到界面。

---

## 数据库设计

所有表在首次启动时自动创建（`db.js → initDB()`），无需手动建库。

| 表名 | 用途 | 关键字段 |
|------|------|----------|
| `orders` | 订单主表 | id, item, dropoff, deadline, reward_points, status, winner |
| `a2a_messages` | A2A 协议消息流 | order_id, message_id, type, from_agent, to_agent, body_json |
| `timeline` | 主人侧进度时间线 | order_id, title, description, state, kind |
| `ledger` | 虚拟积分流水 | order_id, who, delta, note |
| `confirmations` | 主人确认记录（红线审计） | order_id, kind, title, approved, decided_by |
| `chat_messages` | 聊天消息持久化 | session_id, who, name, text, html |

> 所有子表通过 `order_id` 外键关联 `orders`，删除订单级联删除关联记录。

---

## REST API

### 健康检查

```
GET /api/health
→ {"ok":true,"model":"kimi-k3.1-pro","keyConfigured":true,"dbReady":true}
```

### AI 对话

```
POST /api/chat
Body: {"messages":[...], "temperature":0, "max_tokens":800}
→ {"ok":true,"content":"...","model":"kimi-k3.1-pro"}
```

### 订单管理

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/orders` | 创建订单 |
| `GET` | `/api/orders` | 列表（支持 `?status=&keyword=&limit=`） |
| `GET` | `/api/orders/stats` | 统计汇总 |
| `GET` | `/api/orders/:id` | 订单详情（含关联消息/时间线/流水/确认） |
| `PATCH` | `/api/orders/:id` | 更新状态/字段 |
| `POST` | `/api/orders/:id/message` | 追加 A2A 消息 |
| `POST` | `/api/orders/:id/timeline` | 追加时间线节点 |
| `POST` | `/api/orders/:id/ledger` | 追加积分流水 |
| `POST` | `/api/orders/:id/confirmation` | 追加主人确认 |

### 聊天消息

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/chat-messages/:sessionId` | 查询某豚豚的聊天记录 |
| `POST` | `/api/chat-messages/:sessionId` | 追加一条消息 |
| `DELETE` | `/api/chat-messages/:sessionId/:msgId` | 删除单条 |
| `DELETE` | `/api/chat-messages/:sessionId/clear` | 清空某豚豚聊天 |

---

## 配置

| 配置项 | 位置 | 说明 |
|--------|------|------|
| 端口 | `server.js` 第 21 行 或 环境变量 `PORT` | 默认 8787 |
| 模型 | `server.js` 第 24 行 `MODEL` | 默认 `kimi-k3.1-pro` |
| API 地址 | `server.js` 第 22-23 行 | 默认 `llm.markyin.com` |
| API Key | 环境变量 `SAIG_API_KEY` 或 `api-key.txt` | 不硬编码 |
| 静态白名单 | `server.js` 第 39 行 `STATIC_ALLOW` | 防敏感文件外泄 |

---

## 自定义与扩展

### 换用其他大模型

修改 `server.js` 中的三个常量即可：

```js
const API_HOST = 'api.openai.com';           // 你的 API 地址
const API_PATH = '/v1/chat/completions';      // Chat Completions 路径
const MODEL = 'gpt-4o';                       // 模型名
```

前提是新 API 兼容 OpenAI Chat Completions 格式。

### 修改同学库

编辑 `app.js` 顶部的 `STUDENTS` 数组和 `ONLINE` 数组，可自定义虚拟同学的名字、楼栋、信用分、菠萝名和性格。

### 调整积分上限

在 `app.js` 的 `normalizeTask()` 函数中，`Math.min(reward, 50)` 控制单笔积分上限。

---

## 常见问题

**Q: 双击 index.html 能用吗？**
A: 部分功能可以（本地规则解析兜底），但 AI 引擎和数据库持久化需要后端服务。建议用 `node server.js` 启动完整版。

**Q: 数据库文件在哪？**
A: `tuntun.db`，SQLite 单文件。删除它即可重置所有数据，下次启动自动重建。

**Q: 可以部署到服务器吗？**
A: 可以。上传整个目录，确保 Node.js ≥ 22，设好环境变量 `SAIG_API_KEY`，运行 `node server.js` 即可。监听 `0.0.0.0:8787`，需要放行对应端口。

**Q: 消息删除后能恢复吗？**
A: 不能。删除操作直接从数据库移除，不支持撤销。

---

## License

MIT · 全部数据为虚构，不包含任何真实个人信息。