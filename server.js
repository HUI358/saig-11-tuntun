/* ============================================================
   豚豚互助 · 后端服务（零依赖，仅 Node 内置模块）
   ------------------------------------------------------------
   1) AI 代理：浏览器 /api/chat → 本服务带 Key 转发大模型
      为什么不直连：llm.markyin.com 未开放 CORS（OPTIONS 预检 403），
                    浏览器直连会被拦截；且 API Key 不能暴露在前端。
   2) 订单数据库：SQLite 文件 tuntun.db，持久化送饭订单全流程
      /api/orders 系列接口负责落库与查询。

   启动：PowerShell 运行 ./启动.ps1（交互输入 key）或设环境变量 SAIG_API_KEY
         后 node server.js；也可把 key 写入 api-key.txt 本地兜底。
   浏览器打开 http://localhost:8787
   注意：全部为虚构数据 / 虚拟积分，不含任何真实个人信息。
   ============================================================ */
const http = require('http');
const fs = require('fs');
const path = require('path');
const https = require('https');
const DB = require('./db');
const EX = require('./excel-db');

const PORT = process.env.PORT || 8787;
const API_HOST = 'llm.markyin.com';
const API_PATH = '/v1/chat/completions';
const MODEL = 'kimi-k3.1-pro';
// 优先环境变量，其次本地 api-key.txt；源码不含明文 key
let API_KEY = process.env.SAIG_API_KEY || '';
if(!API_KEY){
  try{ API_KEY = fs.readFileSync(path.join(__dirname,'api-key.txt'),'utf-8').trim(); }catch(e){}
}

const ROOT = __dirname;
const MIME = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'application/javascript; charset=utf-8', '.json':'application/json; charset=utf-8',
  '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.svg':'image/svg+xml',
  '.md':'text/markdown; charset=utf-8', '.ico':'image/x-icon'
};
/* 静态白名单：只放行前端资源，杜绝 tuntun.db / api-key.txt / db.js 等外泄 */
const STATIC_ALLOW = new Set(['index.html','style.css','app.js','admin.html','admin.css','admin.js']);

function serveStatic(req, res){
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if(urlPath === '/' ) urlPath = '/index.html';
  const rel = path.normalize(urlPath).replace(/^([/\\])+/,'');
  const isShot = /^screenshots\/[\w\u4e00-\u9fa5.\-]+\.(png|jpg|jpeg|gif|svg)$/.test(rel);
  if(!STATIC_ALLOW.has(rel) && !isShot){
    res.writeHead(403,{'Content-Type':'text/plain; charset=utf-8'});
    return res.end('Forbidden');
  }
  const filePath = path.join(ROOT, rel);
  if(!filePath.startsWith(ROOT)){ res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(filePath, (err, data)=>{
    if(err){ res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'}); return res.end('404 Not Found'); }
    res.writeHead(200,{'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream', 'Cache-Control':'no-store'});
    res.end(data);
  });
}

function readBody(req){
  return new Promise((resolve,reject)=>{
    let body='';
    req.on('data',c=>{ body+=c; if(body.length>1e6) reject(new Error('body too large')); });
    req.on('end',()=>resolve(body));
    req.on('error',reject);
  });
}
function json(res, code, obj){
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(obj));
}

function callModel(messages, {max_tokens=800, timeoutMs=30000}={}){
  return new Promise((resolve,reject)=>{
    const payload = JSON.stringify({ model:MODEL, messages, temperature:0, max_tokens, stream:false });
    const options = {
      hostname:API_HOST, path:API_PATH, method:'POST',
      headers:{
        'Authorization':`Bearer ${API_KEY}`,
        'Content-Type':'application/json',
        'Content-Length':Buffer.byteLength(payload)
      },
      timeout:timeoutMs
    };
    const upstream = https.request(options, up=>{
      let data='';
      up.setEncoding('utf-8');
      up.on('data',c=>data+=c);
      up.on('end',()=>{
        try{
          const j = JSON.parse(data);
          const msg = j.choices && j.choices[0] && j.choices[0].message;
          resolve({
            ok:true,
            content:(msg && (msg.content||msg.reasoning_content)) || '',
            model:j.model || MODEL,
            usage:j.usage || null
          });
        }catch(e){ reject(new Error('模型返回解析失败: '+data.slice(0,200))); }
      });
    });
    upstream.on('timeout',()=>{ upstream.destroy(new Error('模型请求超时')); });
    upstream.on('error',reject);
    upstream.write(payload);
    upstream.end();
  });
}

/* ---------- AI 对话 ---------- */
async function handleChat(req,res){
  try{
    const input = JSON.parse(await readBody(req) || '{}');
    if(!Array.isArray(input.messages) || input.messages.length===0){
      return json(res,400,{ok:false,error:'messages 不能为空'});
    }
    const result = await callModel(input.messages, {
      max_tokens: typeof input.max_tokens==='number'?input.max_tokens:800
    });
    json(res,200,result);
  }catch(e){ json(res,200,{ok:false,error:String(e.message||e)}); }
}

/* ---------- 订单数据库 API ---------- */
async function handleOrders(req,res){
  const u = new URL(req.url, 'http://localhost');
  const parts = u.pathname.split('/').filter(Boolean); // ['api','orders', id?, action?]
  const id = parts[2] ? decodeURIComponent(parts[2]) : null;
  const action = parts[3] || null;
  const method = req.method;

  try{
    // GET /api/orders  → 列表
    // GET /api/orders?status=&keyword=&limit= → 筛选
    if(method==='GET' && !id){
      const status = u.searchParams.get('status') || '';
      const keyword = u.searchParams.get('keyword') || '';
      const limit = Number(u.searchParams.get('limit')) || 0;
      return json(res,200,{ok:true, orders:DB.listOrders({status,keyword,limit})});
    }
    // GET /api/orders/stats → 统计（注意放在 :id 之前，避免被当作 id）
    if(method==='GET' && id==='stats'){
      return json(res,200,{ok:true, stats:DB.stats()});
    }
    // POST /api/orders → 创建订单
    if(method==='POST' && !id){
      const body = JSON.parse(await readBody(req) || '{}');
      if(!body.id || !body.item || !body.dropoff){
        return json(res,400,{ok:false,error:'id/item/dropoff 必填'});
      }
      return json(res,200,{ok:true, order:DB.createOrder(body)});
    }
    // GET /api/orders/:id → 订单详情
    if(method==='GET' && id && !action){
      const order = DB.getOrder(id);
      if(!order) return json(res,404,{ok:false,error:'订单不存在'});
      return json(res,200,{ok:true, order});
    }
    // PATCH /api/orders/:id → 更新状态/字段
    if(method==='PATCH' && id && !action){
      const patch = JSON.parse(await readBody(req) || '{}');
      return json(res,200,{ok:true, order:DB.updateOrder(id, patch)});
    }
    // POST /api/orders/:id/:action → 追加子记录
    if(method==='POST' && id && action){
      const body = JSON.parse(await readBody(req) || '{}');
      switch(action){
        case 'message':
          DB.addMessage(id, body); return json(res,200,{ok:true});
        case 'timeline':
          DB.addTimeline(id, body); return json(res,200,{ok:true});
        case 'ledger':
          DB.addLedger(id, body); return json(res,200,{ok:true});
        case 'confirmation':
          DB.addConfirmation(id, body); return json(res,200,{ok:true});
        default:
          return json(res,400,{ok:false,error:'未知 action: '+action});
      }
    }
    return json(res,400,{ok:false,error:'不支持的请求'});
  }catch(e){ json(res,200,{ok:false,error:String(e.message||e)}); }
}

/* ---------- 聊天消息持久化 API ---------- */
async function handleChatMessages(req,res){
  const u = new URL(req.url, 'http://localhost');
  const parts = u.pathname.split('/').filter(Boolean); // ['api','chat-messages', sessionId?, action?]
  const sessionId = parts[2] ? decodeURIComponent(parts[2]) : null;
  const action = parts[3] || null;
  const method = req.method;

  try{
    // GET /api/chat-messages/:sessionId → 查询某个豚豚的全部聊天记录
    if(method==='GET' && sessionId && !action){
      const rows = DB.listChatMessages(sessionId);
      return json(res,200,{ok:true, sessionId, messages:rows, count:rows.length});
    }
    // POST /api/chat-messages/:sessionId → 追加一条聊天消息
    if(method==='POST' && sessionId && !action){
      const body = JSON.parse(await readBody(req) || '{}');
      if(!body.who){ return json(res,400,{ok:false,error:'who 字段必填'}); }
      const id = DB.addChatMessage(sessionId, body);
      return json(res,200,{ok:true, id, sessionId});
    }
    // DELETE /api/chat-messages/:sessionId/:msgId → 删除单条消息
    if(method==='DELETE' && sessionId && action && !isNaN(Number(action))){
      const id = Number(action);
      const ok = DB.deleteChatMessage(id);
      return json(res,200,{ok, deleted:ok, id});
    }
    // DELETE /api/chat-messages/:sessionId/clear → 清空某个豚豚的聊天
    if(method==='DELETE' && sessionId && action==='clear'){
      const n = DB.clearChatMessages(sessionId);
      return json(res,200,{ok:true, sessionId, deleted:n});
    }
    // DELETE /api/chat-messages 或 /api/chat-messages/all → 清空全部聊天
    if(method==='DELETE' && (!sessionId || sessionId==='all')){
      const n = DB.deleteAllChatMessages();
      return json(res,200,{ok:true, deleted:n, note:'全部聊天消息已清空'});
    }
    return json(res,400,{ok:false,error:'不支持的操作'});
  }catch(e){ json(res,200,{ok:false,error:String(e.message||e)}); }
}

/* ---------- Excel 数据存储 API（存储到 D:\tuntun-data.xlsx） ---------- */
async function handleExcel(req,res){
  const u = new URL(req.url, 'http://localhost');
  const parts = u.pathname.split('/').filter(Boolean); // ['api','excel', resource?, id?, action?]
  const resource = parts[2] || null;
  const id = parts[3] ? decodeURIComponent(parts[3]) : null;
  const action = parts[4] || null;
  const method = req.method;

  try{
    if(resource==='orders'){
      if(method==='GET' && !id){
        const status = u.searchParams.get('status')||'';
        const keyword = u.searchParams.get('keyword')||'';
        const limit = Number(u.searchParams.get('limit'))||0;
        let orders = EX.excelOrders.list({status,keyword});
        if(limit) orders = orders.slice(0,limit);
        return json(res,200,{ok:true, orders});
      }
      if(method==='POST' && !id){
        const body = JSON.parse(await readBody(req)||'{}');
        if(!body.id||!body.item||!body.dropoff) return json(res,400,{ok:false,error:'id/item/dropoff 必填'});
        return json(res,200,{ok:true, order:EX.excelOrders.add(body)});
      }
      if(method==='GET' && id && !action){
        const info = EX.excelOrders.get(id);
        if(!info) return json(res,404,{ok:false,error:'订单不存在'});
        return json(res,200,{ok:true, order:info,
          timeline:EX.excelTimeline.byOrder(id), ledger:EX.excelLedger.byOrder(id), confirmations:EX.excelConfirmations.byOrder(id)});
      }
      if(method==='PATCH' && id && !action){
        const patch = JSON.parse(await readBody(req)||'{}');
        const ok = EX.excelOrders.update(id,patch);
        return json(res,200,{ok, order:ok?EX.excelOrders.get(id):null});
      }
      if(method==='DELETE' && id && !action){
        const ok = EX.excelOrders.delete(id);
        return json(res,200,{ok, deleted:ok});
      }
    }
    if(resource==='chat-messages'){
      if(method==='GET' && id && !action){
        const msgs = EX.excelChat.list(id);
        return json(res,200,{ok:true, sessionId:id, messages:msgs, count:msgs.length});
      }
      if(method==='POST' && id && !action){
        const body = JSON.parse(await readBody(req)||'{}');
        EX.excelChat.add(body);
        return json(res,200,{ok:true, sessionId:id});
      }
      if(method==='DELETE' && id && action==='clear'){
        const n = EX.excelChat.clear(id);
        return json(res,200,{ok:true, sessionId:id, deleted:n});
      }
    }
    if(resource==='stats' && method==='GET'){
      const stats = EX.excelOrders.stats();
      let dbSize=''; try{ dbSize=(fs.statSync(EX.EXCEL_FILE).size/1024).toFixed(1)+' KB'; }catch(e){dbSize='—'}
      return json(res,200,{ok:true, stats, dbSize});
    }
    if(resource==='reset' && method==='DELETE'){
      try{ fs.unlinkSync(EX.EXCEL_FILE); }catch(e){}
      delete require.cache[require.resolve('./excel-db')];
      require('./excel-db');
      return json(res,200,{ok:true, note:'全部 Excel 数据已清空并重建'});
    }
    return json(res,400,{ok:false,error:'不支持的 Excel API 请求'});
  }catch(e){ json(res,200,{ok:false,error:String(e.message||e)}); }
}

/* ---------- 路由 ---------- */
const server = http.createServer((req,res)=>{
  const url = req.url || '';
  if(url.startsWith('/api/excel')) return handleExcel(req,res);
  if(url.startsWith('/api/chat-messages')) return handleChatMessages(req,res);
  if(url.startsWith('/api/chat') && req.method==='POST') return handleChat(req,res);
  if(url.startsWith('/api/orders')) return handleOrders(req,res);
  if(url.startsWith('/api/health')){
    return json(res,200,{
      ok:true, model:MODEL, provider:API_HOST,
      keyConfigured:!!API_KEY,
      dbReady:DB.dbExists(),
      excelPath:EX.EXCEL_FILE,
      note:'豚豚互助后端在线（AI + SQLite + Excel）'
    });
  }
  if(url === '/admin' || url.startsWith('/admin')){
    req.url = '/admin.html';
    return serveStatic(req,res);
  }
  serveStatic(req,res);
});

DB.initDB(); // 启动时确保数据库与表已建立
server.listen(PORT,'0.0.0.0', ()=>{
  console.log(`豚豚互助后端已启动： http://localhost:${PORT}`);
  console.log(`模型：${MODEL}  数据库：${path.basename(DB.dbPath())}（SQLite）`);
  console.log('订单全流程数据已持久化到 tuntun.db。按 Ctrl+C 停止。');
  if(!API_KEY) console.log('⚠ 未检测到 API Key：请设置环境变量 SAIG_API_KEY，或把 key 写入 api-key.txt。');
});
