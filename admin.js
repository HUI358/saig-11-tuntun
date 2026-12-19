/* ===== 豚豚互助 · 管理后台 JS ===== */
const $=id=>document.getElementById(id);
const ST={created:'新建',in_progress:'进行中',completed:'已完成',cancelled:'已中止',disputed:'争议中'};
const ST_CLS={created:'st-created',in_progress:'st-in_progress',completed:'st-completed',cancelled:'st-cancelled',disputed:'st-disputed'};

async function api(path,method='GET',body){
  try{
    const opt={method,headers:{'Content-Type':'application/json'}};
    if(body)opt.body=JSON.stringify(body);
    const r=await fetch('/api/excel'+path,opt);
    return await r.json();
  }catch(e){return{ok:false,error:e.message}};
}

/* ===== 导航切换 ===== */
document.querySelectorAll('.nav-item').forEach(a=>{
  a.addEventListener('click',e=>{
    e.preventDefault();
    document.querySelectorAll('.nav-item').forEach(x=>x.classList.remove('active'));
    a.classList.add('active');
    document.querySelectorAll('.tab-panel').forEach(x=>x.classList.remove('active'));
    const tab=a.dataset.tab;
    $(`tab-${tab}`).classList.add('active');
    if(tab==='dashboard') refreshDash();
    else if(tab==='orders') loadOrders();
    else if(tab==='chat') loadChat();
    else if(tab==='system') loadSystem();
  });
});

/* ===== 仪表盘 ===== */
async function refreshDash(){
  const s=await api('/stats')||{};
  const stats=s.stats||{};
  $('statCards').innerHTML=`
    <div class="stat-card"><div class="sc-num">${stats.total||0}</div><div class="sc-label">订单总数</div></div>
    <div class="stat-card"><div class="sc-num teal">${stats.inProgress||0}</div><div class="sc-label">进行中</div></div>
    <div class="stat-card"><div class="sc-num green">${stats.completed||0}</div><div class="sc-label">已完成</div></div>
    <div class="stat-card"><div class="sc-num">${s.dbSize||'—'}</div><div class="sc-label">Excel 文件</div></div>`;
  const r=await api('/orders?limit=10');
  const orders=r&&r.orders?r.orders:[];
  $('recentOrdersTable').querySelector('tbody').innerHTML=orders.map(o=>`
    <tr><td class="td-id">${esc(o.id)}</td><td>${esc(o.item)}</td><td><span class="td-status ${ST_CLS[o.status]||''}">${ST[o.status]||o.status}</span></td>
    <td>${esc(o.winner_name||'—')}</td><td>${o.reward_points}</td><td>${esc((o.created_at||'').slice(0,16))}</td></tr>`).join('');
}

/* ===== 订单管理 ===== */
async function loadOrders(){
  const kw=$('ordSearch').value.trim();
  const st=$('ordStatusFilter').value;
  const params=[];if(kw)params.push('keyword='+encodeURIComponent(kw));if(st!=='all')params.push('status='+st);
  const r=await api('/orders'+(params.length?'?'+params.join('&'):''));
  const orders=r&&r.orders?r.orders:[];
  $('ordersTbody').innerHTML=orders.map(o=>`
    <tr><td class="td-id">${esc(o.id)}</td><td>${esc(o.requester)}</td><td>${esc(o.item)}</td>
    <td>${esc(o.dropoff)}</td><td>${esc(o.deadline)}</td><td><b>${o.reward_points}</b> 积分</td>
    <td><span class="td-status ${ST_CLS[o.status]||''}">${ST[o.status]||o.status}</span></td>
    <td>${esc(o.winner_name||'—')}</td><td>${esc((o.created_at||'').slice(0,16))}</td>
    <td class="table-actions">
      <button class="btn-edit" onclick="editOrder('${esc(o.id)}')" title="编辑">✏️</button>
      <button class="btn-del" onclick="deleteOrder('${esc(o.id)}')" title="删除">🗑</button>
    </td></tr>`).join('');
}
let editId=null;
function openAddOrder(){
  editId=null;
  $('orderModalTitle').textContent='新增订单';
  ['fId','fRequester','fItem','fDropoff','fDeadline','fWinner'].forEach(k=>$(k).value='');
  $('fReward').value=8;$('fStatus').value='created';
  $('orderModalMask').classList.remove('hidden');
}
function editOrder(id){
  api('/orders/'+encodeURIComponent(id)).then(r=>{
    if(!r||!r.order)return alert('订单不存在');
    const o=r.order;editId=id;
    $('orderModalTitle').textContent='编辑订单：'+o.id;
    $('fId').value=o.id;$('fRequester').value=o.requester||'';
    $('fItem').value=o.item;$('fDropoff').value=o.dropoff||'';
    $('fDeadline').value=o.deadline||'';
    $('fReward').value=o.reward_points||8;
    $('fStatus').value=o.status||'created';
    $('fWinner').value=o.winner_name||'';
    $('orderModalMask').classList.remove('hidden');
  });
}
function closeOrderModal(){$('orderModalMask').classList.add('hidden')}
async function saveOrder(){
  const body={id:$('fId').value.trim(),requester:$('fRequester').value.trim(),item:$('fItem').value.trim(),
    dropoff:$('fDropoff').value.trim(),deadline:$('fDeadline').value.trim(),
    reward_points:Number($('fReward').value)||8,status:$('fStatus').value,winner_name:$('fWinner').value.trim()};
  if(!body.id||!body.item||!body.dropoff)return alert('订单号、物品、送达地点必填');
  if(editId){
    const r=await api('/orders/'+encodeURIComponent(editId),'PATCH',body);
    if(r&&r.ok){closeOrderModal();loadOrders();}else alert(r&&r.error||'更新失败');
  }else{
    const r=await api('/orders','POST',body);
    if(r&&r.ok){closeOrderModal();loadOrders();}else alert(r&&r.error||'创建失败');
  }
}
async function deleteOrder(id){
  if(!confirm(`确认删除订单 ${id}？其关联的时间线/流水/确认记录也会被删除。`))return;
  const r=await api('/orders/'+encodeURIComponent(id),'DELETE');
  if(r&&r.ok){loadOrders();}else alert(r&&r.error||'删除失败');
}

/* ===== 聊天记录 ===== */
async function loadChat(){
  const sid=$('chatSessionFilter').value;
  const r=await api('/chat-messages/'+sid);
  const msgs=r&&r.messages?r.messages:[];
  $('chatTbody').innerHTML=msgs.map((m,i)=>`
    <tr><td>${i+1}</td><td>${m.who==='owner'?'👤 主人':m.who==='peer'?'🐬 豚豚':'🤖 系统'}</td>
    <td>${esc(m.name||'')}</td><td>${esc((m.text||'').slice(0,60))}${(m.text||'').length>60?'…':''}</td>
    <td>${m.kind||'—'}</td><td>${esc((m.created_at||'').slice(0,19))}</td></tr>`).join('');
}
async function clearChat(){
  const sid=$('chatSessionFilter').value;
  if(!confirm(`确认清空豚豚 ${sid==='A'?'泡泡':sid==='B'?'小海':sid==='C'?'圆圆':'闪电'} 的全部聊天记录？`))return;
  const r=await api('/chat-messages/'+sid+'/clear','DELETE');
  if(r&&r.ok){loadChat();alert('已清空 '+r.deleted+' 条');}else alert(r&&r.error||'失败');
}

/* ===== 系统 ===== */
async function loadSystem(){
  const h=await(await fetch('/api/health')).json();
  let size='—';try{const s=await api('/stats');size=s&&s.dbSize||'—'}catch(e){}
  $('sysInfo').innerHTML=`
    <p>✅ 后端服务：<b>在线</b></p>
    <p>🧠 AI 模型：<b>${h.model||'—'}</b> · Key 已配置：<b>${h.keyConfigured?'是':'否'}</b></p>
    <p>💾 存储位置：<b>D:\\tuntun-data.xlsx</b></p>
    <p>📊 文件大小：<b>${size}</b></p>
    <p>🔗 前端入口：<a href="/" target="_blank">/index.html</a></p>`;
}
async function testAddOrder(){
  const ts=new Date().toISOString().slice(0,19).replace(/[-:T]/g,'');
  const r=await api('/orders','POST',{
    id:'TASK-'+ts.slice(0,6)+'-'+ts.slice(6,12),
    requester:'测试用户',item:'测试物品一份',dropoff:'1号楼',deadline:'18:00前',reward_points:10,status:'created'
  });
  $('testResult').innerHTML=r&&r.ok
    ?`<span style="color:var(--green)">✅ 测试订单已写入 Excel：${r.order.id}</span>`
    :`<span style="color:var(--red)">❌ 失败：${r&&r.error||'未知错误'}</span>`;
}
async function resetAll(){
  if(!confirm('⚠ 此操作将清空 Excel 中全部数据（订单/时间线/流水/确认/聊天），不可恢复！确认继续？'))return;
  const r=await api('/reset','DELETE');
  $('testResult').innerHTML=r&&r.ok
    ?'<span style="color:var(--red)">⚠ 全部数据已清空</span>'
    :'<span style="color:var(--red)">❌ 清空失败：'+((r&&r.error)||'')+'</span>';
}

/* ===== 初始化 ===== */
function esc(s){return String(s||'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));}
loadSystem();refreshDash();