/* ============================================================
   豚豚互助 · A2A 全流程演示  app.js
   订单 #11 / S·100 / T02 智能体 A2A 协同
   全部数据为虚构；全程虚拟积分，不接真实支付。
   ============================================================ */

/* ---------- 1. 虚构同学库（20 个，全部虚构） ---------- */
const STUDENTS = [
  { id:'S01', name:'林小满', bldg:1, trait:'热情', free:'12:00-14:00,18:00-22:00', credit:96, pet:'泡泡', petTrait:'话多热心' },
  { id:'S02', name:'陈一诺', bldg:2, trait:'安静', free:'17:30-21:00', credit:92, pet:'小海', petTrait:'沉稳可靠' },
  { id:'S03', name:'苏晚晴', bldg:3, trait:'随和', free:'11:00-13:00,19:00-23:00', credit:98, pet:'圆圆', petTrait:'细心周到' },
  { id:'S04', name:'周慕白', bldg:4, trait:'爽快', free:'18:00-20:00', credit:89, pet:'闪电', petTrait:'动作利落' },
  { id:'S05', name:'许知夏', bldg:5, trait:'谨慎', free:'12:00-13:00,20:00-22:00', credit:94, pet:'豆豆', petTrait:'谨慎守规' },
  { id:'S06', name:'沈亦舟', bldg:2, trait:'宅心', free:'19:00-23:00', credit:90, pet:'阿布', petTrait:'安静陪同' },
  { id:'S07', name:'顾清和', bldg:6, trait:'规律', free:'17:00-19:00', credit:95, pet:'啾啾', petTrait:'准时提醒' },
  { id:'S08', name:'叶南星', bldg:3, trait:'外向', free:'13:00-15:00,21:00-23:00', credit:87, pet:'仔仔', petTrait:'活泼健谈' },
  { id:'S09', name:'宋听澜', bldg:4, trait:'温和', free:'18:30-22:30', credit:93, pet:'团团', petTrait:'耐心体贴' },
  { id:'S10', name:'唐可心', bldg:5, trait:'果断', free:'12:00-14:00', credit:91, pet:'可乐', petTrait:'干脆直接' },
  { id:'S11', name:'程以安', bldg:1, trait:'内敛', free:'20:00-23:00', credit:88, pet:'米粒', petTrait:'轻声细语' },
  { id:'S12', name:'江屿', bldg:7, trait:'开朗', free:'11:30-13:30', credit:96, pet:'皮皮', petTrait:'幽默风趣' },
  { id:'S13', name:'温书宁', bldg:3, trait:'认真', free:'19:00-21:30', credit:97, pet:'墨墨', petTrait:'条理清晰' },
  { id:'S14', name:'白景行', bldg:2, trait:'独立', free:'17:00-18:30', credit:85, pet:'北北', petTrait:'独来独往' },
  { id:'S15', name:'夏栀', bldg:6, trait:'细心', free:'12:30-14:00,20:00-22:00', credit:94, pet:'糖糖', petTrait:'温柔细心' },
  { id:'S16', name:'陆知远', bldg:4, trait:'理性', free:'21:00-23:30', credit:92, pet:'博士', petTrait:'逻辑严谨' },
  { id:'S17', name:'姜晓棠', bldg:5, trait:'乐天', free:'18:00-21:00', credit:90, pet:'橙橙', petTrait:'乐观积极' },
  { id:'S18', name:'裴思齐', bldg:1, trait:'自律', free:'19:30-22:00', credit:95, pet:'小七', petTrait:'自律守时' },
  { id:'S19', name:'孟星河', bldg:7, trait:'好奇', free:'13:00-16:00', credit:89, pet:'星仔', petTrait:'好奇心强' },
  { id:'S20', name:'季安然', bldg:3, trait:'淡定', free:'18:00-20:30', credit:93, pet:'安安', petTrait:'从容淡定' },
];

/* 演示中同时在线的 4 只豚豚（含发起方），满足"至少 3 个豚豚同时在线" */
const ME = { id:'A', owner:STUDENTS[0], pet:STUDENTS[0].pet, petTrait:STUDENTS[0].petTrait }; // 主人A · 林小满 · 泡泡
const ONLINE = [
  { ...ME, role:'me' },
  { id:'B', owner:STUDENTS[1], pet:STUDENTS[1].pet, petTrait:STUDENTS[1].petTrait, role:'peer' }, // 小海
  { id:'C', owner:STUDENTS[2], pet:STUDENTS[2].pet, petTrait:STUDENTS[2].petTrait, role:'peer' }, // 圆圆
  { id:'D', owner:STUDENTS[3], pet:STUDENTS[3].pet, petTrait:STUDENTS[3].petTrait, role:'peer' }, // 闪电
];

/* ---------- 2. 全局状态 ---------- */
const S = {
  running:false, seq:0, task:null, winner:null,
  ledger:[{ who:'主人A', delta:100, note:'初始虚拟积分' }],
  agentState:{ A:'online', B:'online', C:'online', D:'online' },
  chats:{ A:[], B:[], C:[], D:[] }, activeChat:'A',
};

const $ = id => document.getElementById(id);
const now = () => new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const wait = ms => new Promise(r=>setTimeout(r,ms));
const esc = s => String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));

/* ---------- 2b. AI 引擎（本地代理 → kimi-k3.1-pro） ----------
   双击 index.html 离线打开时没有本地服务，会自动回退到规则解析。
   用 node server.js 启动后，AI 引擎自动上线。 */
const AI = { available:false, model:'kimi-k3.1-pro', checked:false };

async function checkAI(){
  if(AI.checked) return AI.available;
  AI.checked = true;
  try{
    const ctl = new AbortController();
    const t = setTimeout(()=>ctl.abort(),2500);
    const r = await fetch('/api/health',{signal:ctl.signal});
    clearTimeout(t);
    const j = await r.json();
    AI.available = !!(j && j.ok);
    if(j && j.model) AI.model = j.model;
  }catch(e){ AI.available = false; }
  renderEngineChip();
  return AI.available;
}

function renderEngineChip(){
  const el = $('engineChip');
  if(!el) return;
  if(AI.available){
    el.className='chip chip-ai';
    el.textContent=`✓ AI 引擎 · ${AI.model}`;
    el.title='已连接本地代理，任务卡由大模型结构化';
  }else{
    el.className='chip chip-local';
    el.textContent='○ 本地规则 · 离线兜底';
    el.title='未检测到本地代理，使用内置规则解析。运行 node server.js 可启用 AI';
  }
}

/* 调用本地代理转发大模型；失败返回 null，由调用方兜底 */
async function callAI(messages, {temperature=0, max_tokens=600, timeout=9000}={}){
  const ctl = new AbortController();
  const timer = setTimeout(()=>ctl.abort(),timeout);
  try{
    const r = await fetch('/api/chat',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({messages,temperature,max_tokens}),
      signal:ctl.signal
    });
    const j = await r.json();
    if(!j || !j.ok) return null;
    return j.content || '';
  }catch(e){ return null; }
  finally{ clearTimeout(timer); }
}

/* 从模型输出里稳健抽取 JSON 对象 */
function extractJSON(text){
  if(!text) return null;
  let s = String(text).trim();
  s = s.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if(a<0 || b<=a) return null;
  try{ return JSON.parse(s.slice(a,b+1)); }catch(e){ return null; }
}

/* ---------- 2c. 数据库客户端（SQLite 后端，离线静默兜底） ----------
   所有写操作走串行队列，保证 createOrder → message/timeline/ledger 顺序正确。
   双击 index.html 离线打开时 fetch 失败会被吞掉，演示照常进行。 */
const DBClient = {
  async req(path, method='GET', body){
    try{
      const opt = { method, headers:{'Content-Type':'application/json'} };
      if(body !== undefined) opt.body = JSON.stringify(body);
      const r = await fetch('/api/orders'+path, opt);
      const j = await r.json();
      return j && j.ok ? j : null;
    }catch(e){ return null; } // 离线兜底：无后端时不影响演示
  },
  /* 聊天消息 API（非订单，独立 base /api/chat-messages） */
  async chatReq(path, method='GET', body){
    try{
      const opt = { method, headers:{'Content-Type':'application/json'} };
      if(body !== undefined) opt.body = JSON.stringify(body);
      const r = await fetch('/api/chat-messages'+path, opt);
      const j = await r.json();
      return j && j.ok ? j : null;
    }catch(e){ return null; }
  },
  createOrder(task){
    return this.req('','POST',{...task, model:(S.parseMeta&&S.parseMeta.model)||null});
  },
  addMessage(orderId,msg){ return this.req('/'+encodeURIComponent(orderId)+'/message','POST',msg); },
  addTimeline(orderId,node){ return this.req('/'+encodeURIComponent(orderId)+'/timeline','POST',node); },
  addLedger(orderId,entry){ return this.req('/'+encodeURIComponent(orderId)+'/ledger','POST',entry); },
  addConfirmation(orderId,conf){ return this.req('/'+encodeURIComponent(orderId)+'/confirmation','POST',conf); },
  updateOrder(orderId,patch){ return this.req('/'+encodeURIComponent(orderId),'PATCH',patch); },
  list(params){ const q=params?('?'+new URLSearchParams(params).toString()):''; return this.req(q,'GET'); },
  stats(){ return this.req('/stats','GET'); },
  detail(id){ return this.req('/'+encodeURIComponent(id),'GET'); },
  /* ---- 聊天消息持久化 ---- */
  addChatMsg(sessionId, msg){ return this.chatReq('/'+encodeURIComponent(sessionId),'POST',msg); },
  listChat(sessionId){ return this.chatReq('/'+encodeURIComponent(sessionId),'GET'); },
  delChatMsg(sessionId, msgId){ return this.chatReq('/'+encodeURIComponent(sessionId)+'/'+msgId,'DELETE'); },
  clearChat(sessionId){ return this.chatReq('/'+encodeURIComponent(sessionId)+'/clear','DELETE'); },
};
const DBQ = {
  chain: Promise.resolve(),
  push(fn){ this.chain = this.chain.then(fn).catch(()=>{}); return this.chain; }
};

/* ---------- 3. 对话（多豚豚独立窗口 + SQLite 持久化） ---------- */
function addMsg({who='tuntun', name, avatar, text, html, kind='', chatId}){
  // chatId 自动推导：who=peer 时用 S.winner?.id 或默认 'B'；发起方走 'A'
  if(!chatId){
    if(who==='peer') chatId = S.winner ? S.winner.id : 'B';
    else chatId = 'A';
  }
  const record = {who,name,avatar,text,html,kind,ts:Date.now()};
  (S.chats[chatId] = S.chats[chatId] || []).push(record);
  // 持久化到 SQLite（异步，失败静默兜底不影响界面）
  DBClient.addChatMsg(chatId, {
    who, name: name||'', avatar: avatar||'', text: text||'', html: html||'', kind: kind||'',
    created_at: new Date().toISOString()
  });
  // 只当当前活跃窗口时才渲染到屏幕
  if(S.activeChat === chatId) renderChatMessages();
}

function renderChatMessages(){
  const box = $('chatMessages');
  box.innerHTML = '';
  const list = S.chats[S.activeChat] || [];
  list.forEach((r,i)=>{
    const el = document.createElement('div');
    el.className = 'msg' + (r.who==='owner' ? ' mine' : '');
    el.setAttribute('data-msg-index', i);
    const av = r.who==='owner' ? '我' : (r.avatar||'豚');
    const avClass = r.who==='owner' ? 'av-owner' : (r.who==='peer' ? 'av-peer' : 'av-tuntun');
    el.innerHTML = `
      <div class="msg-avatar ${avClass}">${esc(av)}</div>
      <div class="msg-body">
        <div class="msg-name">${esc(r.name||'豚豚')}</div>
        <div class="bubble ${r.kind||''}">${r.html || esc(r.text||'')}</div>
      </div>
      <button class="msg-del-btn" data-index="${i}" title="删除此消息">×</button>`;
    box.appendChild(el);
  });
  // 绑定删除事件
  box.querySelectorAll('.msg-del-btn').forEach(btn=>{
    btn.addEventListener('click', async e=>{
      e.stopPropagation();
      const idx = parseInt(btn.dataset.index);
      if(isNaN(idx)) return;
      await deleteChatMsg(S.activeChat, idx);
    });
  });
  $('chatScroll').scrollTop = $('chatScroll').scrollHeight;
}

/** 删除一条聊天消息（前端数组 + 后端 SQLite） */
async function deleteChatMsg(chatId, index){
  const list = S.chats[chatId];
  if(!list || index<0 || index>=list.length) return;
  const record = list[index];
  list.splice(index, 1);
  // 尝试从数据库删除（通过匹配 who+text+created_at 查找）
  if(record._dbId){
    await DBClient.delChatMsg(chatId, record._dbId);
  }
  if(S.activeChat === chatId) renderChatMessages();
}

/** 加载某个豚豚的全部聊天历史（从数据库恢复到内存） */
async function loadChatHistory(chatId){
  const r = await DBClient.listChat(chatId);
  if(!r || !r.messages || !r.messages.length) return;
  // 将数据库记录合并到内存（去重：按 created_at+text 比较）
  const existing = S.chats[chatId] || [];
  const existingKeys = new Set(existing.map(m=>m.ts));
  r.messages.forEach(m=>{
    const ts = new Date(m.created_at).getTime();
    if(!existingKeys.has(ts)){
      existing.push({
        who: m.who, name: m.name, avatar: m.avatar, text: m.text, html: m.html,
        kind: m.kind, ts, _dbId: m.id
      });
    }
  });
  // 按时间排序
  existing.sort((a,b)=>a.ts-b.ts);
  S.chats[chatId] = existing;
  if(S.activeChat === chatId) renderChatMessages();
}

function switchChat(chatId){
  if(S.activeChat === chatId) return;
  S.activeChat = chatId;
  renderChatMessages();
  const agents = {'A':'泡泡','B':'小海','C':'圆圆','D':'闪电'};
  const label = `我的豚豚（${agents[chatId]||'未知'}）`;
  const titleEl = document.querySelector('.panel-chat .panel-title');
  if(titleEl) titleEl.textContent = label;
}

/* ---------- 4. 时间线 ---------- */
function addTimeline(title, desc='', opts={}){
  const box = $('timeline');
  if(box.querySelector('.timeline-empty')) box.innerHTML='';
  const el = document.createElement('div');
  el.className = 'tl ' + (opts.state||'done');
  const badge = opts.confirm ? '<span class="tag tag-confirm">需主人确认</span>' :
                (opts.a2a ? '<span class="tag tag-a2a">A2A</span>' : '');
  el.innerHTML = `
    <div class="tl-dot">${opts.state==='active'?'…':(opts.state==='deny'?'×':'✓')}</div>
    <div class="tl-title">${esc(title)} ${badge}</div>
    <div class="tl-desc">${esc(desc)} <span class="tl-time">${now()}</span></div>`;
  box.appendChild(el);
  $('orderStatus').textContent = opts.status || S.statusLabel || '进行中';
  box.parentElement.scrollTop = box.parentElement.scrollHeight;
  // 清掉上一条 active
  [...box.querySelectorAll('.tl.active')].forEach(n=>{ if(n!==el){n.classList.remove('active');n.querySelector('.tl-dot').textContent='✓';} });
  // 落库时间线节点
  if(S.task && S.task.id){
    DBQ.push(()=>DBClient.addTimeline(S.task.id,{
      title, description:desc, state:opts.state||'done',
      kind: opts.confirm?'confirm':(opts.a2a?'a2a':'normal'),
      status_label: opts.status || S.statusLabel || null,
      created_at: new Date().toISOString()
    }));
  }
}

/* ---------- 5. A2A 消息 ---------- */
function emitA2A(type, from, to, kv){
  const log = $('msgLog');
  if(log.querySelector('.msg-empty')) log.innerHTML='';
  S.seq++;
  const msg = {
    a2a_version:'1.0',
    message_id:`msg-${String(S.seq).padStart(3,'0')}`,
    type,
    from, to,
    timestamp:new Date().toISOString(),
    task_id:S.task?S.task.id:undefined,
    body:kv
  };
  const line = document.createElement('div');
  line.className='mline';
  const kvHtml = Object.entries(kv).map(([k,v])=>`<span class="mkey">"${esc(k)}"</span>: <span class="mkv">"${esc(JSON.stringify(v))}"</span>`).join(', ');
  line.innerHTML = `<span class="mtype">${esc(type)}</span> <span class="marrow">${esc(from)} → ${esc(to)}</span>\n{ "id": "${msg.message_id}", ${kvHtml} }`;
  log.appendChild(line);
  log.scrollTop = log.scrollHeight;
  // 落库 A2A 消息
  if(S.task && S.task.id){
    DBQ.push(()=>DBClient.addMessage(S.task.id,msg));
  }
  return msg;
}

/* ---------- 6. 豚豚网络 ---------- */
function renderAgents(){
  const box=$('agents');
  box.innerHTML = ONLINE.map(a=>{
    const st = S.agentState[a.id]||'online';
    const stText = st==='win'?'已接单':(st==='busy'?'协商中':(st==='out'?'未入选':'在线'));
    const cls = st==='win'?'win':(st==='busy'?'busy':(st==='out'?'':'online'));
    const extra = (st==='win'?' picked':'') + (S.activeChat===a.id?' chat-active':'');
    return `<div class="agent ${a.role==='me'?'me':''}${extra}" data-agent="${a.id}">
      <div class="agent-av" style="background:${a.role==='me'?'var(--brand)':'var(--teal)'}">${esc(a.pet[0])}</div>
      <div class="agent-info">
        <div class="agent-name">${esc(a.pet)} · ${esc(a.owner.name)}</div>
        <div class="agent-meta">${a.owner.bldg}号楼 · ${esc(a.owner.trait)} · 信用${a.owner.credit} · ${esc(a.petTrait)}</div>
        ${S.activeChat===a.id ? '<div class="agent-active-tip">💬 正在进行中</div>' : ''}
      </div>
      <div class="agent-state ${cls}">${stText}</div>
    </div>`;
  }).join('');
  $('onlineCount').textContent = `${ONLINE.filter(a=>S.agentState[a.id]!=='out').length} 在线`;

  // 绑定点击切换
  box.querySelectorAll('.agent').forEach(el=>{
    el.addEventListener('click',()=>{
      const id = el.dataset.agent;
      if(!id || S.running) return;
      switchChat(id);
      renderAgents();
    });
  });
}

/* ---------- 7. 主人确认弹窗（Promise） ---------- */
function askOwner({icon='💬', kicker='需要主人确认', title, desc, agree='同意', deny='拒绝'}){
  return new Promise(resolve=>{
    $('confirmIcon').textContent=icon;
    $('confirmKicker').textContent=kicker;
    $('confirmTitle').textContent=title;
    $('confirmDesc').textContent=desc;
    $('confirmAgree').textContent=agree;
    $('confirmDeny').textContent=deny;
    $('confirmMask').classList.remove('hidden');
    const done = v => {
      $('confirmMask').classList.add('hidden'); cleanup();
      // 落库主人确认（红线证据：每笔花钱/见面/位置决定都可追溯）
      if(S.task && S.task.id){
        let kind='other';
        if(/花钱/.test(kicker)) kind = /放款|收货/.test(title)?'release':'publish';
        else if(/接单方/.test(kicker)) kind='accept';
        else if(/见面/.test(kicker)) kind='meet';
        else if(/评价/.test(kicker)) kind='review';
        DBQ.push(()=>DBClient.addConfirmation(S.task.id,{
          kind, title, description:desc, approved:v, decided_by:'主人A（虚构）',
          created_at:new Date().toISOString()
        }));
      }
      resolve(v);
    };
    const onAgree=()=>done(true), onDeny=()=>done(false);
    const cleanup=()=>{ $('confirmAgree').removeEventListener('click',onAgree); $('confirmDeny').removeEventListener('click',onDeny); };
    $('confirmAgree').addEventListener('click',onAgree);
    $('confirmDeny').addEventListener('click',onDeny);
  });
}

/* ---------- 8. 一句话 → 任务卡（AI 优先，规则兜底） ---------- */

/* 规则兜底版（原 NLU 结构化，离线可用） */
function parseTaskRule(text){
  const t = text.trim();
  let item = '一份餐食';
  const mItem = t.match(/(?:带|买|取|拿)(?:一份|一个|一杯|回)?([\u4e00-\u9fa5]{2,8}?)(?:，|,|。|$|送到|到\d)/);
  if(mItem && mItem[1]) item = mItem[1];
  if(/水杯/.test(t)) item='水杯';
  else if(/牛肉面/.test(t)) item='牛肉面一份';
  else if(/咖啡/.test(t)) item='咖啡一杯';
  else if(/快递/.test(t)) item='快递一件';

  const mBldg = t.match(/(\d+)\s*号楼/);
  const bldg = mBldg ? mBldg[1] : '3';
  const mTime = t.match(/(\d{1,2})\s*点(?:前|半)?/);
  let deadline = '18:00 前';
  if(mTime){
    let h = parseInt(mTime[1]);
    // 中文口语"6点前"在带饭场景默认指下午 6 点；1-7 点视为下午
    if(h>=1 && h<=7) h += 12;
    deadline = `${String(h).padStart(2,'0')}:00 前`;
  }
  const mPts = t.match(/(\d+)\s*积分/);
  const reward = mPts ? parseInt(mPts[1]) : 8;

  return {
    id:`TASK-${new Date().toISOString().slice(5,10).replace('-','')}-${String(S.seq+1).padStart(3,'0')}`,
    requester:`${ME.owner.name}（主人A·虚构）`,
    item, dropoff:`${bldg}号楼门口`, deadline, reward,
    raw:t, source:'rule'
  };
}

/* 把模型抽出的字段清洗成演示系统需要的规范值（守住字段与上限） */
function normalizeTask(fields, raw, id){
  const item = String(fields.item || fields.thing || '一份餐食').trim().slice(0,20) || '一份餐食';
  const dropRaw = String(fields.dropoff || fields.destination || fields.place || '').trim();
  const mBldg = dropRaw.match(/(\d+)\s*号楼/) || raw.match(/(\d+)\s*号楼/);
  const bldg = mBldg ? mBldg[1] : '3';

  const dRaw = String(fields.deadline || fields.time || '').trim();
  const mt = dRaw.match(/(\d{1,2})\s*[:：]\s*(\d{2})/) || raw.match(/(\d{1,2})\s*点(半)?/);
  let deadline = '18:00 前';
  if(mt){
    if(mt[2]!==undefined && /^\d{2}$/.test(mt[2])){
      deadline = `${String(mt[1]).padStart(2,'0')}:${mt[2]} 前`;
    }else{
      let h = parseInt(mt[1]);
      if(h>=1 && h<=7) h += 12;
      deadline = `${String(h).padStart(2,'0')}:00${mt[2]? '半':''} 前`.replace('半 前','30 前');
    }
  }

  let reward = parseInt(String(fields.reward || fields.points || '').replace(/[^\d]/g,''),10);
  if(!Number.isFinite(reward) || reward<=0) reward = 8;
  reward = Math.min(reward, 50); // 红线：单笔上限默认 50 虚拟积分

  return {
    id, requester:`${ME.owner.name}（主人A·虚构）`,
    item, dropoff:`${bldg}号楼门口`, deadline, reward,
    raw, source:'ai'
  };
}

/* AI 优先入口：成功用大模型，任何失败回退规则 */
async function parseTask(text){
  const t = text.trim();
  const id = `TASK-${new Date().toISOString().slice(5,10).replace('-','')}-${String(S.seq+1).padStart(3,'0')}`;
  const needAI = await checkAI();
  if(needAI){
    const prompt = `你是「豚豚互助」里的任务解析器。把主人说的一句话抽取成任务卡字段。
只输出一个 JSON 对象，不要解释、不要代码块，字段如下：
- item: 要带/取/买的东西（简短中文，如"牛肉面一份"）
- dropoff: 送达地点（保留楼栋号，如"3号楼"）
- deadline: 时间要求（如"6点前"或"18:00前"）
- reward: 愿意出的跑腿费，纯数字（没提就填 8）

主人说：${t}`;
    const content = await callAI([
      {role:'system',content:'你是信息抽取器，只输出 JSON 对象，不要多余文字。'},
      {role:'user',content:prompt}
    ]);
    const obj = extractJSON(content);
    if(obj){
      const task = normalizeTask(obj, t, id);
      S.parseMeta = { source:'ai', model:AI.model };
      return task;
    }
    S.parseMeta = { source:'fallback', model:AI.model };
  }
  const fallback = parseTaskRule(t);
  fallback.id = id;
  return fallback;
}

function renderTaskCard(task){
  $('taskId').textContent=task.id;
  const items=[
    ['要什么',task.item,1],
    ['送到哪',task.dropoff,0],
    ['几点前',task.deadline,0],
    ['跑腿费',`${task.reward} 虚拟积分`,1],
    ['发起人',task.requester,0],
    ['状态','待协商',0],
  ];
  $('taskGrid').innerHTML = items.map(([k,v,ac])=>
    `<div class="task-item"><div class="task-k">${k}</div><div class="task-v ${ac?'accent':''}">${esc(v)}</div></div>`).join('');
  $('taskCard').classList.remove('hidden');
}
function setCardStatus(txt){
  const items=$('taskGrid').children;
  if(items[5]) items[5].querySelector('.task-v').textContent=txt;
}

/* ---------- 9. 主流程（异步状态机） ---------- */
async function runFlow(task){
  if(S.running) return;
  S.running=true; S.task=task; S.winner=null;
  $('sendBtn').disabled=true; $('userInput').disabled=true;
  $('orderStatus').textContent='进行中';
  renderTaskCard(task); renderAgents();

  // 落库：创建订单（等待写入完成，保证后续消息/时间线有外键可依）
  await DBQ.push(()=>DBClient.createOrder(task));

  // Step 1 发起
  addTimeline('发起求援','豚豚收到主人 A 的一句话');
  await wait(400);

  // Step 2 拆卡
  addMsg({who:'tuntun',name:`${ME.pet}（我的豚豚）`,avatar:ME.pet[0],
    text:`收到！我把它拆成一张任务卡：要「${task.item}」，送到「${task.dropoff}」，「${task.deadline}」完成，愿意出「${task.reward} 虚拟积分」跑腿费。`,
    kind:'taskcard-bubble',chatId:'A'});
  if(task.source==='ai'){
    addTimeline('AI 结构化',`${AI.model} 从一句话抽取 4 个字段`,{a2a:true});
  }else{
    addTimeline('本地规则解析','AI 不可用，已自动回退（演示不中断）');
  }
  addTimeline('拆成任务卡','结构化出 4 个字段 + 1 个发起人');
  emitA2A('task_card.created','agent-A','owner-A',{item:task.item,dropoff:task.dropoff,deadline:task.deadline,reward_points:task.reward});
  await wait(500);

  // Step 3 花钱确认（红线：每步花钱都要主人确认）
  S.statusLabel='待主人确认';
  const c1 = await askOwner({
    icon:'💰', kicker:'花钱决定 · 需主人确认',
    title:'确认付出跑腿费',
    desc:`豚豚准备以 ${task.reward} 虚拟积分作为跑腿费发布任务。是否同意？`,
    agree:'同意发布', deny:'改个价'
  });
  if(!c1){ addTimeline('主人修改/取消','主人未同意该金额，流程中止',{state:'deny',status:'已中止'}); return finishRunning(); }
  addTimeline('主人确认花费',`同意以 ${task.reward} 虚拟积分发布`,{confirm:true});
  addMsg({who:'owner',name:'主人 A（林小满·虚构）',text:`好，就 ${task.reward} 积分，发吧。`,chatId:'A'});
  emitA2A('owner.authorize','owner-A','agent-A',{action:'publish',max_points:task.reward,approved:true});
  await wait(400);

  // Step 4 A2A 广播
  addMsg({who:'tuntun',name:`${ME.pet}（我的豚豚）`,avatar:ME.pet[0],
    text:`好的，我按 A2A 协议把任务卡广播给附近的豚豚，请它们按各自主人的规则先筛一遍。`,chatId:'A'});
  addTimeline('A2A 广播','按楼栋距离筛出附近 3 只豚豚',{a2a:true});
  const candidates = ONLINE.filter(a=>a.id!=='A');
  candidates.forEach(a=>{ S.agentState[a.id]='busy'; });
  renderAgents();
  emitA2A('task.broadcast','agent-A','nearby-agents',{radius_buildings:3,candidates:candidates.map(a=>a.pet)});
  await wait(500);

  // Step 5 对方按主人规则初筛
  const scored = candidates.map(a=>({ a,
    score: a.owner.credit - Math.abs(a.owner.bldg - parseInt(task.dropoff))*6 + (/18|19|20/.test(a.owner.free)?8:0)
  })).sort((x,y)=>y.score-x.score);
  addTimeline('对方豚豚初筛','按"距离+空闲+信用"排序，选出 2 位候选');
  scored.forEach((x,i)=>{
    emitA2A('task.prescreen',`agent-${x.a.id}`,'owner-'+x.a.id,{rule_score:x.score,decision:i<2?'candidate':'skip',reason:i<2?'距离近且空闲':'时段不符'});
    if(i>=2) S.agentState[x.a.id]='out';
  });
  renderAgents();
  await wait(500);

  // Step 6 问候选主人是否接单（花钱/报酬决定）
  const top2 = scored.slice(0,2).map(x=>x.a);
  let winner=null;
  for(const cand of top2){
    addMsg({who:'peer',name:`${cand.pet}（${cand.owner.name}的豚豚）`,avatar:cand.pet[0],
      text:`我主人现在有空，看到一单「${task.item}」送到 ${task.dropoff}，跑腿费 ${task.reward} 积分。我来问主人愿不愿接。`,chatId:'A'});
    const ok = await askOwner({
      icon:'🙋', kicker:'接单方主人 · 需确认',
      title:`${cand.owner.name}（虚构）是否接单？`,
      desc:`${cand.pet} 想接这单：送「${task.item}」到 ${task.dropoff}，得 ${task.reward} 虚拟积分。接单意味着答应线下见面取送。`,
      agree:'愿意接单', deny:'这单不接'
    });
    emitA2A('owner.decision',`owner-${cand.id}`,`agent-${cand.id}`,{action:'accept_order',approved:ok});
    if(ok){ winner=cand; addTimeline(`${cand.owner.name} 愿意接单`,`经纪人豚豚已获主人授权`,{confirm:true}); break; }
    else{ addTimeline(`${cand.owner.name} 婉拒`,'转问下一位候选',{state:'deny'}); S.agentState[cand.id]='out'; renderAgents(); }
  }
  if(!winner){ addTimeline('无人接单','扩大范围重发，流程中止',{state:'deny',status:'已中止'}); return finishRunning(); }
  S.winner=winner;
  DBQ.push(()=>DBClient.updateOrder(S.task.id,{
    status:'in_progress', winner_id:winner.id, winner_name:winner.owner.name, winner_pet:winner.pet
  }));
  // 其余候选恢复为未入选，避免结束后仍显示"协商中"
  top2.forEach(a=>{ if(a.id!==winner.id) S.agentState[a.id]='out'; });
  S.agentState[winner.id]='win'; renderAgents();
  await wait(400);

  // Step 7 协商 + 见面确认（红线：见面要主人确认）
  addMsg({who:'peer',name:`${winner.pet}（接单方豚豚）`,avatar:winner.pet[0],
    text:`我主人愿意接。确认一下：${task.reward} 积分，任务在「${task.dropoff}」交接，${task.deadline} 完成。`,chatId:'A'});
  emitA2A('terms.negotiate',`agent-${winner.id}`,'agent-A',{price_points:task.reward,meet_at:task.dropoff,deadline:task.deadline});
  addTimeline('协商价格 / 时间 / 地点','双方豚豚就积分、时限、地点达成一致',{a2a:true});
  await wait(400);

  const c2 = await askOwner({
    icon:'🤝', kicker:'见面决定 · 需主人确认',
    title:'确认线下交接地点',
    desc:`双方约定在「${task.dropoff}」见面交付。涉及线下见面与位置，是否确认？`,
    agree:'同意见面', deny:'换个地点'
  });
  if(!c2){ addTimeline('主人拒绝见面','流程中止',{state:'deny',status:'已中止'}); return finishRunning(); }
  addTimeline('主人确认见面地点',`双方主人确认：${task.dropoff}`,{confirm:true});
  emitA2A('meet.confirm','owner-A','agent-A',{place:task.dropoff,approved:true});
  emitA2A('owner.authorize',`owner-${winner.id}`,`agent-${winner.id}`,{action:'accept_order',reward_points:task.reward,approved:true});
  setCardStatus('已确认 · 执行中');
  await wait(400);

  // Step 8 冻结积分
  addMsg({who:'tuntun',name:`${ME.pet}（我的豚豚）`,avatar:ME.pet[0],
    text:`双方都确认了。我先把 ${task.reward} 积分在沙盒里冻结，等对方送达再放款。`,chatId:'A'});
  addTimeline('冻结跑腿费',`托管 ${task.reward} 虚拟积分（沙盒冻结，未发生真实支付）`,{a2a:true});
  emitA2A('escrow.freeze','escrow','agent-A',{amount:task.reward,status:'frozen',currency:'virtual_points'});
  S.ledger.push({who:'主人A',delta:-task.reward,note:'托管冻结（待送达放款）'});
  DBQ.push(()=>DBClient.addLedger(S.task.id,{who:'主人A',delta:-task.reward,note:'托管冻结（待送达放款）'}));
  await wait(500);

  // Step 7 执行
  addMsg({who:'peer',name:`${winner.pet}（${winner.owner.name}的豚豚）`,avatar:winner.pet[0],
    text:`我已经把任务同步给主人 ${winner.owner.name}，TA 现在去取「${task.item}」并送到 ${task.dropoff}。`,chatId:'A'});
  addTimeline('执行中',`${winner.owner.name} 前往取件并送达（演示模拟）`,{state:'active'});
  S.statusLabel='执行中'; $('orderStatus').textContent='执行中';
  await wait(1600);

  // Step 8 放款确认（花钱）
  const cRelease = await askOwner({
    icon:'✅', kicker:'花钱决定 · 需主人确认',
    title:'确认收货并放款',
    desc:`${winner.owner.name} 已送达「${task.item}」。是否确认收货，并把 ${task.reward} 虚拟积分放款给对方？`,
    agree:'确认放款', deny:'先别放'
  });
  if(!cRelease){ addTimeline('暂缓放款','主人选择暂缓，进入争议转人工',{state:'deny',status:'争议中'}); return finishRunning(); }
  addTimeline('确认收货并放款',`放款 ${task.reward} 虚拟积分给 ${winner.owner.name}`,{confirm:true});
  S.ledger.push({who:winner.owner.name,delta:task.reward,note:'跑腿费放款（虚拟积分）'});
  DBQ.push(()=>DBClient.addLedger(S.task.id,{who:winner.owner.name,delta:task.reward,note:'跑腿费放款（虚拟积分）'}));
  emitA2A('settlement.release','owner-A',`agent-${winner.id}`,{amount_points:task.reward,status:'released',confirmed_by:'owner-A'});
  S.agentState[winner.id]='win'; renderAgents();
  await wait(400);

  // Step 9 互评（信用）
  const c3 = await askOwner({
    icon:'⭐', kicker:'评价决定 · 需主人确认',
    title:'完成互评',
    desc:`给 ${winner.owner.name} 的服务打分（虚拟信用 +2），对方也会给你评价。是否确认？`,
    agree:'确认互评', deny:'略过'
  });
  if(c3){
    addTimeline('双方互评','信用分更新，写入互助场景内记录',{confirm:true});
    emitA2A('review.submit','agent-A',`agent-${winner.id}`,{rating:5,credit_delta:2,scope:'mutual_aid_only'});
    addMsg({who:'peer',name:`${winner.pet}（${winner.owner.name}的豚豚）`,avatar:winner.pet[0],
      text:'谢谢！这次合作很顺利，给你也点了好评～',chatId:'A'});
  }
  setCardStatus('已完成 ✓');
  S.statusLabel='已完成'; $('orderStatus').textContent='已完成';
  addTimeline('订单完成','全流程闭环：发起→拆卡→广播→初筛→确认→协商→执行→放款→互评');
  emitA2A('task.completed','agent-A','broadcast',{status:'done',winner:winner.pet,reward_points:task.reward});
  S.winner=winner;
  showResult();
  finishRunning();
}

function finishRunning(){
  S.running=false; $('sendBtn').disabled=false; $('userInput').disabled=false;
  $('orderStatus').textContent = S.statusLabel || '已结束';
  // 落库最终状态：完成/中止/争议
  if(S.task && S.task.id){
    const label = S.statusLabel || '';
    let status = 'cancelled';
    if(label==='已完成') status='completed';
    else if(label==='争议中') status='disputed';
    const bal = S.ledger.reduce((s,x)=>s+x.delta,0);
    DBQ.push(()=>DBClient.updateOrder(S.task.id,{status, balance_after:bal}));
  }
  renderAgents(); // 刷新豚豚状态（解除 busy 状态等）
}
function showResult(){
  const bal = S.ledger.reduce((s,x)=>s+x.delta,0);
  $('rbBody').innerHTML = `接单方：<b>${esc(S.winner.owner.name)}（${esc(S.winner.pet)}）</b> · `+
    `跑腿费 <b>${S.task.reward} 虚拟积分</b> · 主人A虚拟积分余额 <b>${bal}</b> · `+
    `全流程 <b>9 步</b> 已跑通，涉及花钱/见面/透露位置的决定<b>均经主人确认</b>（发布·接单·见面·放款·互评）。`;
  $('resultBanner').classList.remove('hidden');
}

/* ---------- 10. 事件绑定 ---------- */
$('sendBtn').addEventListener('click',async ()=>{
  const v=$('userInput').value.trim();
  if(!v||S.running) return;
  const chatId = S.activeChat; // 当前活跃对话窗口的豚豚 ID
  addMsg({who:'owner',name:'主人 A（林小满·虚构）',text:v,chatId});
  $('userInput').value='';

  // 如果当前对话窗口是 A（泡泡），走完整任务流程
  if(chatId === 'A'){
    let task;
    try{ task = await parseTask(v); }
    catch(e){ task = parseTaskRule(v); }
    runFlow(task);
  }else{
    // 与其他豚豚对话：简单智能回复
    S.running = true; $('sendBtn').disabled = true; $('userInput').disabled = true;
    const agent = ONLINE.find(a=>a.id===chatId);
    const aName = agent ? agent.pet : '豚豚';
    await wait(600);
    addMsg({who:'peer',name:`${aName}（${agent?agent.owner.name:'同学'}的豚豚）`,avatar:aName[0],
      text:`收到！不过发任务的话，建议切回"泡泡"（左边第一只）那边说哦～我这边的对话主要是闲聊和大家庭协作记录。`,chatId});
    S.running = false; $('sendBtn').disabled = false; $('userInput').disabled = false;
  }
});
$('userInput').addEventListener('keydown',e=>{ if(e.key==='Enter') $('sendBtn').click(); });
document.querySelectorAll('.qp').forEach(b=>b.addEventListener('click',()=>{
  $('userInput').value=b.dataset.text;
  // 如果不在泡泡窗口，自动切回并提示
  if(S.activeChat !== 'A'){
    switchChat('A');
    renderAgents();
    addMsg({who:'tuntun',name:`${ME.pet}（我的豚豚）`,avatar:ME.pet[0],
      text:'已切回「泡泡」的对话窗口，点击发送即可发起任务～',chatId:'A'});
  }
  $('userInput').focus();
}));
$('rbClose').addEventListener('click',()=>$('resultBanner').classList.add('hidden'));

/* 协议抽屉 */
const PROTO_HTML = `
<h4>一、消息信封（所有消息通用）</h4>
<pre>{
  "a2a_version": "1.0",
  "message_id": "msg-001",
  "type": "task.broadcast",
  "from": "agent-A",
  "to": "nearby-agents",
  "timestamp": "2026-12-18T10:30:00+08:00",
  "task_id": "TASK-1218-001",
  "body": { ... }
}</pre>
<table>
<tr><th>字段</th><th>类型</th><th>必填</th><th>说明</th></tr>
<tr><td>a2a_version</td><td>string</td><td>是</td><td>协议版本，当前 1.0</td></tr>
<tr><td>message_id</td><td>string</td><td>是</td><td>全局唯一，msg-三位序号</td></tr>
<tr><td>type</td><td>enum</td><td>是</td><td>见下表消息类型</td></tr>
<tr><td>from / to</td><td>string</td><td>是</td><td>agent-X / owner-X / broadcast</td></tr>
<tr><td>task_id</td><td>string</td><td>否</td><td>关联任务卡</td></tr>
<tr><td>body</td><td>object</td><td>是</td><td>业务负载，按 type 定义</td></tr>
</table>
<h4>二、消息类型（type）</h4>
<table>
<tr><th>类型</th><th>方向</th><th>body 关键字段</th></tr>
<tr><td>task.card</td><td>发起豚豚 → 主人</td><td>item, dropoff, deadline, reward_points</td></tr>
<tr><td>owner.authorize</td><td>主人 → 发起豚豚</td><td>action, max_points, approved</td></tr>
<tr><td>task.broadcast</td><td>发起豚豚 → 附近豚豚</td><td>radius_buildings, candidates[]</td></tr>
<tr><td>task.prescreen</td><td>候选豚豚 → 自己主人</td><td>rule_score, decision, reason</td></tr>
<tr><td>negotiate.offer</td><td>接单豚豚 → 发起豚豚</td><td>price, meet_point, eta</td></tr>
<tr><td>settlement.release</td><td>主人 → 接单豚豚</td><td>amount_points, status, confirmed_by</td></tr>
<tr><td>review.submit</td><td>双向</td><td>rating, credit_delta, scope</td></tr>
<tr><td>task.completed</td><td>发起豚豚 → 全网</td><td>status, winner, reward_points</td></tr>
</table>
<h4>三、任务卡（body 示例）</h4>
<pre>{
  "item": "牛肉面一份",
  "dropoff": "3号楼门口",
  "deadline": "18:00 前",
  "reward_points": 8,
  "requester": "虚构同学A"
}</pre>
<h4>四、约定（别人照着接的 5 条）</h4>
<p>1. 任何涉及<b>花钱、见面、透露位置</b>的动作，必须先发 <code>owner.confirm_request</code> 并收到 <code>approved:true</code> 才能执行。<br>
2. 结算只走 <code>settlement.*</code>，金额单位是<b>虚拟积分</b>，单笔上限默认 <b>50</b>。<br>
3. 初筛由各自豚豚按主人预设规则完成，规则不对外泄露。<br>
4. 信用分字段 <code>scope</code> 固定为 <code>mutual_aid_only</code>，不对外提供。<br>
5. 全流程所有参与者均为虚构同学，不携带任何真实个人信息。</p>
`;
$('protoBody').innerHTML=PROTO_HTML;
$('toggleProtoBtn').addEventListener('click',()=>$('protoMask').classList.remove('hidden'));
$('closeProtoBtn').addEventListener('click',()=>$('protoMask').classList.add('hidden'));
$('protoMask').addEventListener('click',e=>{ if(e.target===$('protoMask')) $('protoMask').classList.add('hidden'); });

/* ---------- 11. 订单库看板（SQLite 持久化数据） ---------- */
const STATUS_LABEL={created:'新建',in_progress:'进行中',completed:'已完成',cancelled:'已中止',disputed:'争议中'};
let boardOpen=false;

async function refreshBoard(){
  // 统计
  const s=await DBClient.stats();
  if(s){
    const d=s.stats;
    $('boardStats').innerHTML=`
      <div class="board-stat"><div class="bs-num">${d.total}</div><div class="bs-label">订单总数</div></div>
      <div class="board-stat"><div class="bs-num teal">${d.inProgress}</div><div class="bs-label">进行中</div></div>
      <div class="board-stat"><div class="bs-num green">${d.completed}</div><div class="bs-label">已完成</div></div>
      <div class="board-stat"><div class="bs-num">${d.a2aMessages}</div><div class="bs-label">A2A 消息</div></div>
      <div class="board-stat"><div class="bs-num">${d.confirmations}</div><div class="bs-label">主人确认</div></div>`;
    $('orderCountChip').textContent=d.total;
  }
  // 列表
  const keyword=$('boardSearch').value.trim();
  const status=$('boardStatusFilter').value;
  const params={}; if(keyword)params.keyword=keyword; if(status!=='all')params.status=status;
  const r=await DBClient.list(params);
  const orders=r?r.orders:[];
  if(!orders.length){
    $('boardList').innerHTML='<div class="board-empty">订单库为空。发起一次送饭求援后，订单会自动落库到这里。</div>';
    return;
  }
  $('boardList').innerHTML=orders.map(o=>`
    <div class="board-row" data-id="${esc(o.id)}">
      <span class="br-id">${esc(o.id)}</span>
      <div class="br-main">
        <div class="br-item">${esc(o.item)}</div>
        <div class="br-sub">${esc(o.dropoff)} · ${esc(o.deadline)} · ${esc(o.winner_name||'待接单')}</div>
      </div>
      <span class="br-reward">${o.reward_points} 积分</span>
      <span class="board-status bs-${o.status}">${STATUS_LABEL[o.status]||o.status}</span>
    </div>`).join('');
  $('boardList').querySelectorAll('.board-row').forEach(row=>{
    row.addEventListener('click',()=>openBoardDetail(row.dataset.id));
  });
}

async function openBoardDetail(id){
  const r=await DBClient.detail(id);
  if(!r){ return; }
  const o=r.order;
  const kv=(k,v)=>`<div class="bd-kv"><div class="bd-k">${k}</div><div class="bd-v">${esc(String(v==null?'—':v))}</div></div>`;
  let html=`
    <div class="bd-head"><span class="bd-title">${esc(o.id)} · ${esc(o.item)}</span>
      <button class="bd-close" id="bdClose">收起 ✕</button></div>
    <div class="bd-grid">
      ${kv('状态',STATUS_LABEL[o.status]||o.status)}${kv('跑腿费',o.reward_points+' 虚拟积分')}${kv('接单人',o.winner_name||'待接单')}
      ${kv('送达',o.dropoff)}${kv('时限',o.deadline)}${kv('解析来源',o.parse_source)}
      ${kv('发起人',o.requester)}${kv('原始一句话',o.raw_text)}${kv('余额',o.balance_after==null?'—':o.balance_after)}
    </div>`;
  html+=`<h5>⏱ 进度时间线（${o.timeline.length}）</h5>`+
    (o.timeline.length?o.timeline.map(t=>`<div class="bd-line"><b>${esc(t.title)}</b> · ${esc(t.description)} <span style="color:var(--ink-3)">${esc((t.created_at||'').slice(11,19))}</span></div>`).join(''):'<div class="bd-line">无</div>');
  html+=`<h5>💬 A2A 协议消息（${o.messages.length}）</h5>`+
    (o.messages.length?o.messages.map(m=>`<div class="bd-line"><b>${esc(m.type)}</b> · ${esc(m.from)} → ${esc(m.to)} · ${esc(m.message_id)}</div>`).join(''):'<div class="bd-line">无</div>');
  html+=`<h5>💰 虚拟积分流水（${o.ledger.length}）</h5>`+
    (o.ledger.length?o.ledger.map(l=>`<div class="bd-line"><b>${esc(l.who)}</b> ${l.delta>0?'+':''}${l.delta} · ${esc(l.note)}</div>`).join(''):'<div class="bd-line">无</div>');
  html+=`<h5>✅ 主人确认记录（${o.confirmations.length}）</h5>`+
    (o.confirmations.length?o.confirmations.map(c=>`<div class="bd-line"><b>${esc(c.title)}</b> · ${c.approved?'同意':'拒绝'} · ${esc(c.kind)}</div>`).join(''):'<div class="bd-line">无</div>');
  $('boardDetail').innerHTML=html;
  $('boardDetail').classList.remove('hidden');
  $('bdClose').addEventListener('click',()=>$('boardDetail').classList.add('hidden'));
}

function bindBoard(){
  $('orderBoardBtn').addEventListener('click',()=>{
    boardOpen=true; $('boardMask').classList.remove('hidden');
    $('boardDetail').classList.add('hidden');
    refreshBoard();
  });
  $('closeBoardBtn').addEventListener('click',()=>{ boardOpen=false; $('boardMask').classList.add('hidden'); });
  $('boardMask').addEventListener('click',e=>{ if(e.target===$('boardMask')){ boardOpen=false; $('boardMask').classList.add('hidden'); } });
  $('boardRefreshBtn').addEventListener('click',refreshBoard);
  $('boardSearch').addEventListener('keydown',e=>{ if(e.key==='Enter')refreshBoard(); });
  $('boardStatusFilter').addEventListener('change',refreshBoard);
}

/* ---------- 12. 主题切换 ---------- */
function initTheme(){
  const saved = localStorage.getItem('tuntun-theme');
  if(saved === 'dark' || saved === 'light'){ document.documentElement.setAttribute('data-theme', saved); return; }
  if(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches){
    document.documentElement.setAttribute('data-theme', 'dark');
  }
}
function toggleTheme(){
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('tuntun-theme', next);
}
function bindSystemTheme(){
  if(!window.matchMedia) return;
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e=>{
    if(localStorage.getItem('tuntun-theme')) return;
    document.documentElement.setAttribute('data-theme', e.matches ? 'dark' : 'light');
  });
}

/* ---------- 13. 初始化 ---------- */
async function init(){
  initTheme();
  bindSystemTheme();
  bindBoard();
  $('themeToggleBtn').addEventListener('click', toggleTheme);
  refreshBoard();
  renderAgents();
  renderEngineChip();
  checkAI();
  $('clockChip').textContent=`演示时间 ${now()}`;
  // 更新左侧对话栏标题为当前活跃豚豚
  const titleEl = document.querySelector('.panel-chat .panel-title');
  if(titleEl) titleEl.textContent = '我的豚豚（泡泡）';

  // 从数据库加载聊天历史（所有 4 只豚豚）
  const chatIds = ['A','B','C','D'];
  await Promise.all(chatIds.map(id=>loadChatHistory(id)));

  // 首次使用（数据库无记录）才显示欢迎消息
  if(!S.chats['A'] || S.chats['A'].length===0){
    addMsg({who:'tuntun',name:`${ME.pet}（我的豚豚）`,avatar:ME.pet[0],
      text:`你好呀主人A！我是你的豚豚「${ME.pet}」，${ME.petTrait}。想让我帮你做点什么？说一句就行～`,chatId:'A'});
    addMsg({who:'tuntun',name:'系统',avatar:'系',kind:'sys',
      text:'当前 4 只豚豚同时在线：泡泡、小海、圆圆、闪电。点击右侧任意豚豚可切换对话窗口。每条消息旁 × 可删除。本演示全部为虚构数据，仅使用虚拟积分。',chatId:'A'});
  }
  renderChatMessages();
}
init();
