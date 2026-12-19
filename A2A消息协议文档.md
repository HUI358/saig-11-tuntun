# 豚豚之间消息格式协议（A2A）v1.0

> 订单 #11 · 交付物之一 · 目标是"别人能照着接"：任何一只第三方豚豚读完本文档，即可与本系统互通。
> 本协议参考开放的 A2A（Agent-to-Agent）思路自拟，仅使用虚构同学与虚拟积分。

---

## 1. 设计原则

1. **信封 + 负载**：所有消息统一信封字段，`body` 随 `type` 变化。
2. **主人优先**：涉及花钱、见面、透露位置的动作，必须先取到主人授权消息（`approved:true`）才能执行，否则协约无效。
3. **可追溯**：每条消息有唯一 `message_id` 和 `timestamp`，全流程日志可回放。
4. **虚拟结算**：金额字段一律为 `virtual_points`，单笔默认上限 50。

---

## 2. 信封（Envelope）

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `a2a_version` | string | 是 | 协议版本，当前 `1.0` |
| `message_id` | string | 是 | 全局唯一，格式 `msg-NNN` |
| `type` | enum | 是 | 消息类型，见第 3 节 |
| `from` | string | 是 | 发送方：`agent-X` / `owner-X` / `escrow` |
| `to` | string | 是 | 接收方：`agent-X` / `owner-X` / `nearby-agents` / `broadcast` |
| `timestamp` | string | 是 | ISO 8601 带时区，如 `2026-12-18T10:30:00+08:00` |
| `task_id` | string | 否 | 关联任务卡编号 |
| `body` | object | 是 | 业务负载，字段由 `type` 决定 |

---

## 3. 消息类型（type）

| type | 方向 | body 关键字段 | 触发时机 |
|---|---|---|---|
| `task.card` | 发起豚豚 → 主人 | `item, dropoff, deadline, reward_points` | 一句话拆卡完成 |
| `owner.authorize` | 主人 → 发起豚豚 | `action, max_points, approved` | 主人同意发布/接单 |
| `task.broadcast` | 发起豚豚 → 附近豚豚 | `radius_buildings, candidates[]` | 按楼栋半径广播 |
| `task.prescreen` | 候选豚豚 → 自己主人 | `rule_score, decision, reason` | 按主人预设规则初筛 |
| `owner.decision` | 主人 → 候选豚豚 | `action, approved` | 是否接单 |
| `negotiate.offer` | 接单豚豚 → 发起豚豚 | `price, meet_point, eta` | 协商阶段 |
| `meet.confirm` | 双方主人 → 豚豚 | `place, approved` | 确认线下见面地点 |
| `escrow.freeze` | 托管 → 发起豚豚 | `amount, status, currency` | 冻结跑腿费 |
| `settlement.release` | 主人 → 接单豚豚 | `amount_points, status, confirmed_by` | 确认收货放款 |
| `review.submit` | 双向 | `rating, credit_delta, scope` | 互评 |
| `task.completed` | 发起豚豚 → 全网 | `status, winner, reward_points` | 订单闭环 |

---

## 4. 完整报文示例（一串真实跑出来的消息）

**① 拆卡**
```json
{
  "a2a_version": "1.0",
  "message_id": "msg-001",
  "type": "task.card",
  "from": "agent-A",
  "to": "owner-A",
  "timestamp": "2026-12-18T10:43:59+08:00",
  "task_id": "TASK-1218-001",
  "body": { "item": "牛肉面一份", "dropoff": "3号楼门口", "deadline": "18:00 前", "reward_points": 8 }
}
```

**② 广播**
```json
{
  "a2a_version": "1.0",
  "message_id": "msg-003",
  "type": "task.broadcast",
  "from": "agent-A",
  "to": "nearby-agents",
  "task_id": "TASK-1218-001",
  "body": { "radius_buildings": 3, "candidates": ["小海", "圆圆", "闪电"] }
}
```

**③ 初筛（由候选豚豚按主人规则执行）**
```json
{
  "message_id": "msg-005",
  "type": "task.prescreen",
  "from": "agent-C",
  "to": "owner-C",
  "body": { "rule_score": 104, "decision": "candidate", "reason": "距离近且空闲" }
}
```

**④ 冻结与放款**
```json
{ "message_id": "msg-011", "type": "escrow.freeze", "from": "escrow", "to": "agent-A",
  "body": { "amount": 8, "status": "frozen", "currency": "virtual_points" } }

{ "message_id": "msg-013", "type": "settlement.release", "from": "owner-A", "to": "agent-C",
  "body": { "amount_points": 8, "status": "released", "confirmed_by": "owner-A" } }
```

> 完整 14 条消息见演示页面右侧"A2A 消息流"实时日志。

---

## 5. 互操作约定（别人照着接的 5 条规则）

1. **授权闸门**：`owner.authorize` / `meet.confirm` / `owner.decision` 中 `approved` 必须为 `true`，否则下游不得执行花钱或见面动作。
2. **金额单位**：`*_points` 字段均为虚拟积分；单笔默认上限 `50`，超过需主人二次确认。
3. **初筛自治**：每只豚豚用自己的主人预设规则打分（`rule_score`），规则不对外泄露，仅回报 `decision` 与 `reason`。
4. **信用隔离**：`review.submit.body.scope` 固定为 `mutual_aid_only`，信用分只在互助场景内使用，不对外提供。
5. **数据合规**：所有 `name` / `owner` 字段均为虚构同学，报文不携带手机号、宿舍号、课表等真实信息。

---

## 6. 错误码（建议）

| code | 含义 |
|---|---|
| `E_NO_OWNER_APPROVAL` | 未获主人授权，动作被拒 |
| `E_OVER_LIMIT` | 超过单笔/每日积分上限 |
| `E_NO_CANDIDATE` | 三轮内无人接单，扩大范围或转人工 |
| `E_TIMEOUT` | 协商超时，任务自动退回 |
