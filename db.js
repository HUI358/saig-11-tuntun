/* ============================================================
   豚豚互助 · SQLite 数据库层（零依赖，Node 内置 node:sqlite）
   ------------------------------------------------------------
   数据库文件：tuntun.db（与本文件同目录）
   所有数据均为虚构同学 / 虚拟积分，不含任何真实个人信息。

   数据表：
     orders          订单主表（一张送饭任务卡 = 一条订单）
     a2a_messages    A2A 协议消息流
     timeline        主人侧进度时间线
     ledger          虚拟积分流水
     confirmations   主人确认记录（花钱/见面/位置等红线证据）
     chat_messages   多豚豚聊天消息持久化（每个 session 独立）

   对外接口（供 server.js 调用）：
     initDB()
     createOrder(task)                 创建订单
     updateOrder(id, patch)            更新订单字段/状态
     getOrder(id)                      订单详情（含关联数据）
     listOrders({status,keyword,limit}) 订单列表
     stats()                           统计汇总
     addMessage(orderId, msg)          追加 A2A 消息
     addTimeline(orderId, node)        追加时间线节点
     addLedger(orderId, entry)         追加积分流水
     addConfirmation(orderId, conf)    追加主人确认
     getLedger(orderId)                查询某单流水
     addChatMessage(sessionId, msg)    追加聊天消息
     listChatMessages(sessionId)       查询某 session 的聊天记录
     deleteChatMessage(id)             删除单条聊天消息
     clearChatMessages(sessionId)      清空某 session 的聊天记录
     deleteAllChatMessages()           清空全部聊天记录
   ============================================================ */
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DB_FILE = path.join(__dirname, 'tuntun.db');
let db = null;

/* 把 JS 值安全转成可存 SQLite 的标量（对象/数组转 JSON 字符串） */
function scalar(v){
  if(v === undefined || v === null) return null;
  if(typeof v === 'object') return JSON.stringify(v);
  if(typeof v === 'boolean') return v ? 1 : 0;
  return v;
}
/* 把 JSON 字符串字段还原成对象 */
function unpack(row, fields){
  if(!row) return row;
  const out = { ...row };
  for(const f of fields){
    if(out[f] != null && typeof out[f] === 'string'){
      try{ out[f] = JSON.parse(out[f]); }catch(e){}
    }
  }
  return out;
}

function initDB(){
  if(db) return db;
  db = new DatabaseSync(DB_FILE);
  // WAL 模式提升并发读稳定性；外键约束保证关联完整
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id            TEXT PRIMARY KEY,          -- TASK-1218-001
      requester     TEXT NOT NULL,             -- 发起人（虚构）
      item          TEXT NOT NULL,             -- 要带什么
      dropoff       TEXT NOT NULL,             -- 送达地点
      deadline      TEXT NOT NULL,             -- 时限
      reward_points INTEGER NOT NULL DEFAULT 0,-- 跑腿费（虚拟积分）
      raw_text      TEXT,                      -- 原始一句话
      parse_source  TEXT,                      -- ai / rule
      parse_model   TEXT,                      -- 结构化所用模型
      status        TEXT NOT NULL DEFAULT 'created', -- created/in_progress/completed/cancelled/disputed
      winner_id     TEXT,                      -- 接单豚豚 id
      winner_name   TEXT,                      -- 接单主人（虚构）
      winner_pet    TEXT,                      -- 接单豚豚名
      balance_after INTEGER,                   -- 完成后主人A虚拟积分余额
      created_at    TEXT NOT NULL,             -- ISO 时间
      updated_at    TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS a2a_messages (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id    TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      message_id  TEXT NOT NULL,               -- msg-001
      type        TEXT NOT NULL,               -- task_card.created 等
      from_agent  TEXT NOT NULL,
      to_agent    TEXT NOT NULL,
      body_json   TEXT,                        -- 业务负载 JSON
      timestamp   TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS timeline (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id    TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      title       TEXT NOT NULL,
      description TEXT,
      state       TEXT NOT NULL DEFAULT 'done',-- done/active/deny
      kind        TEXT,                        -- confirm/a2a/normal
      status_label TEXT,
      created_at  TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ledger (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id    TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      who         TEXT NOT NULL,               -- 账户主体
      delta       INTEGER NOT NULL,            -- 增减（虚拟积分）
      note        TEXT,
      created_at  TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS confirmations (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id    TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      kind        TEXT NOT NULL,               -- publish/accept/meet/release/review
      title       TEXT NOT NULL,
      description TEXT,
      approved    INTEGER NOT NULL,            -- 1 同意 / 0 拒绝
      decided_by  TEXT,                        -- 决策主人（虚构）
      created_at  TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id  TEXT NOT NULL,               -- 豚豚 id: A/B/C/D
      who         TEXT NOT NULL,               -- owner/tuntun/peer/system
      name        TEXT NOT NULL,               -- 发送者名称
      avatar      TEXT,                        -- 头像文字
      text        TEXT,                        -- 纯文本内容
      html        TEXT,                        -- HTML 富文本内容
      kind        TEXT DEFAULT '',             -- 气泡样式：taskcard-bubble/sys/''
      created_at  TEXT NOT NULL                -- ISO 时间
    );

    CREATE INDEX IF NOT EXISTS idx_msg_order  ON a2a_messages(order_id);
    CREATE INDEX IF NOT EXISTS idx_tl_order   ON timeline(order_id);
    CREATE INDEX IF NOT EXISTS idx_ledger_order ON ledger(order_id);
    CREATE INDEX IF NOT EXISTS idx_conf_order ON confirmations(order_id);
    CREATE INDEX IF NOT EXISTS idx_chat_session ON chat_messages(session_id);
  `);
  return db;
}

const nowISO = () => new Date().toISOString();

/* ---------- 订单 ---------- */
function createOrder(task){
  initDB();
  const ts = nowISO();
  db.prepare(`INSERT INTO orders
    (id,requester,item,dropoff,deadline,reward_points,raw_text,parse_source,parse_model,status,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    task.id, task.requester, task.item, task.dropoff, task.deadline,
    task.reward, task.raw || '', task.source || 'rule', task.model || null,
    'created', ts, ts
  );
  return getOrder(task.id);
}

function updateOrder(id, patch){
  initDB();
  const allowed = ['status','winner_id','winner_name','winner_pet','balance_after','reward_points','item','dropoff','deadline'];
  const keys = Object.keys(patch).filter(k => allowed.includes(k));
  if(!keys.length) return getOrder(id);
  const sets = keys.map(k => `${k}=?`).join(',');
  db.prepare(`UPDATE orders SET ${sets}, updated_at=? WHERE id=?`).run(
    ...keys.map(k => scalar(patch[k])), nowISO(), id
  );
  return getOrder(id);
}

function getOrder(id){
  initDB();
  const row = db.prepare('SELECT * FROM orders WHERE id=?').get(id);
  if(!row) return null;
  // 列名映射回 A2A 协议字段名：from_agent→from, to_agent→to, body_json→body
  const messages = db.prepare(`SELECT id, order_id, message_id, type,
      from_agent AS "from", to_agent AS "to", body_json AS body, timestamp
    FROM a2a_messages WHERE order_id=? ORDER BY id ASC`).all(id)
    .map(r => unpack(r, ['body']));
  const timeline = db.prepare('SELECT * FROM timeline WHERE order_id=? ORDER BY id ASC').all(id);
  const ledger = db.prepare('SELECT * FROM ledger WHERE order_id=? ORDER BY id ASC').all(id);
  const confirmations = db.prepare('SELECT * FROM confirmations WHERE order_id=? ORDER BY id ASC').all(id);
  return { ...row, messages, timeline, ledger, confirmations };
}

function listOrders({status, keyword, limit} = {}){
  initDB();
  let sql = 'SELECT * FROM orders WHERE 1=1';
  const args = [];
  if(status && status !== 'all'){ sql += ' AND status=?'; args.push(status); }
  if(keyword){
    sql += ' AND (id LIKE ? OR item LIKE ? OR requester LIKE ? OR winner_name LIKE ?)';
    const kw = '%' + keyword + '%'; args.push(kw, kw, kw, kw);
  }
  sql += ' ORDER BY created_at DESC';
  if(limit){ sql += ' LIMIT ?'; args.push(Number(limit)); }
  return db.prepare(sql).all(...args);
}

function stats(){
  initDB();
  const total = db.prepare('SELECT COUNT(*) c FROM orders').get().c;
  const byStatus = db.prepare('SELECT status, COUNT(*) c FROM orders GROUP BY status').all();
  const counts = {};
  byStatus.forEach(r => { counts[r.status] = r.c; });
  const msgCount = db.prepare('SELECT COUNT(*) c FROM a2a_messages').get().c;
  const confCount = db.prepare('SELECT COUNT(*) c FROM confirmations').get().c;
  const pointsSum = db.prepare('SELECT COALESCE(SUM(reward_points),0) s FROM orders WHERE status=?').get('completed').s;
  return {
    total, byStatus: counts,
    completed: counts.completed || 0,
    inProgress: counts.in_progress || 0,
    a2aMessages: msgCount,
    confirmations: confCount,
    completedPoints: pointsSum
  };
}

/* ---------- A2A 消息 ---------- */
function addMessage(orderId, msg){
  initDB();
  db.prepare(`INSERT INTO a2a_messages
    (order_id,message_id,type,from_agent,to_agent,body_json,timestamp)
    VALUES(?,?,?,?,?,?,?)`).run(
    orderId, msg.message_id, msg.type, msg.from, msg.to,
    scalar(msg.body), msg.timestamp || nowISO()
  );
}

/* ---------- 时间线 ---------- */
function addTimeline(orderId, node){
  initDB();
  db.prepare(`INSERT INTO timeline
    (order_id,title,description,state,kind,status_label,created_at)
    VALUES(?,?,?,?,?,?,?)`).run(
    orderId, node.title, node.description || '', node.state || 'done',
    node.kind || 'normal', node.status_label || null, node.created_at || nowISO()
  );
}

/* ---------- 积分流水 ---------- */
function addLedger(orderId, entry){
  initDB();
  db.prepare(`INSERT INTO ledger (order_id,who,delta,note,created_at) VALUES(?,?,?,?,?)`).run(
    orderId, entry.who, entry.delta, entry.note || '', entry.created_at || nowISO()
  );
}
function getLedger(orderId){
  initDB();
  return db.prepare('SELECT * FROM ledger WHERE order_id=? ORDER BY id ASC').all(orderId);
}

/* ---------- 主人确认 ---------- */
function addConfirmation(orderId, conf){
  initDB();
  db.prepare(`INSERT INTO confirmations
    (order_id,kind,title,description,approved,decided_by,created_at)
    VALUES(?,?,?,?,?,?,?)`).run(
    orderId, conf.kind, conf.title, conf.description || '',
    conf.approved ? 1 : 0, conf.decided_by || '主人A（虚构）', conf.created_at || nowISO()
  );
}

/* 数据库文件路径（供 health 展示，不含敏感内容） */
function dbPath(){ return DB_FILE; }
function dbExists(){ return fs.existsSync(DB_FILE); }

/* ---------- 聊天消息持久化（多豚豚窗口） ---------- */

/** 追加一条聊天消息，返回自增 id */
function addChatMessage(sessionId, msg){
  initDB();
  const r = db.prepare(`INSERT INTO chat_messages
    (session_id, who, name, avatar, text, html, kind, created_at)
    VALUES(?,?,?,?,?,?,?,?)`).run(
    sessionId,
    msg.who || 'tuntun',
    msg.name || '',
    msg.avatar || '',
    msg.text || '',
    msg.html || '',
    msg.kind || '',
    msg.created_at || nowISO()
  );
  return Number(r.lastInsertRowid);
}

/** 查询某个 session 的全部消息，按时间升序 */
function listChatMessages(sessionId){
  initDB();
  return db.prepare(
    'SELECT * FROM chat_messages WHERE session_id=? ORDER BY id ASC'
  ).all(sessionId);
}

/** 删除单条聊天消息，返回是否成功 */
function deleteChatMessage(id){
  initDB();
  const r = db.prepare('DELETE FROM chat_messages WHERE id=?').run(Number(id));
  return r.changes > 0;
}

/** 清空某个 session 的聊天记录，返回删除条数 */
function clearChatMessages(sessionId){
  initDB();
  const r = db.prepare('DELETE FROM chat_messages WHERE session_id=?').run(sessionId);
  return r.changes;
}

/** 清空全部聊天记录，返回删除条数（危险操作，需前端二次确认） */
function deleteAllChatMessages(){
  initDB();
  const r = db.prepare('DELETE FROM chat_messages').run();
  return r.changes;
}

module.exports = {
  initDB, dbPath, dbExists,
  createOrder, updateOrder, getOrder, listOrders, stats,
  addMessage, addTimeline, addLedger, addConfirmation, getLedger,
  addChatMessage, listChatMessages, deleteChatMessage, clearChatMessages, deleteAllChatMessages
};
