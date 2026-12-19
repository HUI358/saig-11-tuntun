/* 用 Edge + CDP 驱动页面，走通流程并截图。零依赖，Node 22 自带 fetch/WebSocket。 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const DIR = __dirname;
const PORT = 9333;
const OUT = path.join(DIR, 'screenshots');
const sleep = ms => new Promise(r=>setTimeout(r,ms));

(async()=>{
  const profile = path.join(require('os').tmpdir(),'saig-edge-'+Date.now());
  const edge = spawn(EDGE, [
    '--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check',
    `--remote-debugging-port=${PORT}`,`--user-data-dir=${profile}`,
    '--window-size=1440,900','--hide-scrollbars','about:blank'
  ], {stdio:'ignore'});

  let ver;
  for(let i=0;i<60;i++){
    try{ const r=await fetch(`http://127.0.0.1:${PORT}/json/version`); if(r.ok){ver=await r.json();break;} }catch(e){}
    await sleep(300);
  }
  if(!ver){ console.error('无法启动 Edge 调试端口'); edge.kill(); process.exit(1); }

  // 找页面级 target（browser 级 ws 不支持 Page/Runtime 域）
  let pageWs=null;
  for(let i=0;i<40;i++){
    try{
      const list=await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const t=list.find(x=>x.type==='page');
      if(t){ pageWs=t.webSocketDebuggerUrl; break; }
    }catch(e){}
    await sleep(200);
  }
  if(!pageWs){ console.error('找不到页面 target'); edge.kill(); process.exit(1); }
  const ws = new WebSocket(pageWs);
  await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
  let id=0; const pending=new Map();
  ws.onmessage=e=>{
    const m=JSON.parse(e.data);
    if(m.id&&pending.has(m.id)){ pending.get(m.id)(m); pending.delete(m.id); }
  };
  const send=(method,params={})=>new Promise(res=>{
    const n=++id; pending.set(n,res); ws.send(JSON.stringify({id:n,method,params}));
  });
  const evalJs=async expr=>{
    const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});
    if(r.result&&r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result.result.value;
  };
  const shot=async name=>{
    const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    if(!r.result||!r.result.data){ console.error('截图响应异常:',JSON.stringify(r).slice(0,500)); return; }
    fs.writeFileSync(path.join(OUT,name),Buffer.from(r.result.data,'base64'));
    console.log('  截图:',name);
  };
  const clickAgreeWhenShown=async(timeout=15000)=>{
    const t=Date.now();
    while(Date.now()-t<timeout){
      const shown=await evalJs(`!document.getElementById('confirmMask').classList.contains('hidden')`);
      if(shown){
        await sleep(200);
        await evalJs(`document.getElementById('confirmAgree').click()`);
        return true;
      }
      await sleep(150);
    }
    return false;
  };

  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  const url='http://localhost:8787/';
  await send('Page.navigate',{url});
  await sleep(1800);

  console.log('[0] AI 引擎状态');
  const engine=await evalJs(`document.getElementById('engineChip').textContent`);
  console.log('  引擎徽标:',engine);
  if(!/AI 引擎/.test(engine)) throw new Error('AI 引擎未上线，当前为: '+engine);

  console.log('[1] 初始状态');
  await shot('01-初始状态.png');

  console.log('[2] 填入求援并发送');
  await evalJs(`(()=>{const i=document.getElementById('userInput');i.value='谁能帮我带份饭，要一份牛肉面，送到3号楼，6点前，我出8积分跑腿费';return i.value})()`);
  await evalJs(`document.getElementById('sendBtn').click()`);
  // 轮询等待 AI 结构化节点出现（AI 调用 + 流程步进耗时不定）
  let aiStruct=false;
  for(let i=0;i<50;i++){
    aiStruct=await evalJs(`[...document.querySelectorAll('.tl-title')].map(x=>x.textContent).some(t=>t.includes('AI 结构化'))`);
    if(aiStruct) break;
    await sleep(250);
  }
  console.log('  AI 结构化生效:',aiStruct);
  if(!aiStruct) throw new Error('AI 结构化未生效');
  await shot('02-任务卡生成.png');

  console.log('[3] 确认发布（花钱）');
  if(!await clickAgreeWhenShown()) throw new Error('未出现发布确认');
  await sleep(700);

  console.log('[4] A2A广播与初筛');
  await sleep(700);
  await shot('03-A2A广播与初筛.png');

  console.log('[5] 接单方主人确认');
  if(!await clickAgreeWhenShown()) throw new Error('未出现接单确认');
  await sleep(700);

  console.log('[6] 见面确认');
  if(!await clickAgreeWhenShown()) throw new Error('未出现见面确认');
  await sleep(600);

  console.log('[7] 冻结积分 / 执行中');
  await sleep(1200);
  await shot('04-协商冻结与执行.png');

  console.log('[8] 放款确认');
  if(!await clickAgreeWhenShown()) throw new Error('未出现放款确认');
  await sleep(600);

  console.log('[9] 互评确认');
  if(!await clickAgreeWhenShown()) throw new Error('未出现互评确认');
  await sleep(700);

  console.log('[10] 结果');
  await shot('05-完成结果与消息流.png');

  const summary=await evalJs(`(()=>({
    timeline:[...document.querySelectorAll('.tl-title')].map(x=>x.textContent.trim()),
    status:document.getElementById('orderStatus').textContent,
    result:document.getElementById('rbBody')?.textContent,
    agents:[...document.querySelectorAll('.agent-state')].map(x=>x.textContent),
    msgCount:document.querySelectorAll('.mline').length,
    engine:document.getElementById('engineChip').textContent,
    aiStructured:[...document.querySelectorAll('.tl-title')].map(x=>x.textContent).some(t=>t.includes('AI 结构化'))
  }))()`);
  console.log('\n=== 运行结果 ===');
  console.log(JSON.stringify(summary,null,2));

  console.log('\n[11] 打开订单库看板');
  await evalJs(`document.getElementById('orderBoardBtn').click()`);
  await sleep(900);
  const boardInfo=await evalJs(`(()=>({
    statText:document.getElementById('boardStats').innerText.replace(/\\n+/g,' | '),
    rows:[...document.querySelectorAll('.board-row')].map(r=>({
      id:r.querySelector('.br-id')?.textContent,
      status:r.querySelector('.board-status')?.textContent,
      item:r.querySelector('.br-item')?.textContent
    })),
    countChip:document.getElementById('orderCountChip').textContent
  }))()`);
  console.log('  看板统计:',boardInfo.statText);
  console.log('  订单行数:',boardInfo.rows.length,'| 顶栏计数:',boardInfo.countChip);
  if(!boardInfo.rows.length) throw new Error('订单库没有订单，落库失败');
  await shot('06-订单库看板.png');

  console.log('[12] 打开订单详情');
  await evalJs(`document.querySelector('.board-row').click()`);
  await sleep(600);
  const detailInfo=await evalJs(`(()=>({
    visible:!document.getElementById('boardDetail').classList.contains('hidden'),
    text:document.getElementById('boardDetail').innerText.slice(0,400)
  }))()`);
  console.log('  详情可见:',detailInfo.visible);
  console.log('  详情含时间线:',/时间线/.test(detailInfo.text),'| 含A2A:',/A2A/.test(detailInfo.text),'| 含流水:',/流水/.test(detailInfo.text),'| 含确认:',/确认/.test(detailInfo.text));
  await shot('07-订单详情落库.png');

  // 直接用 API 核对数据库落库（真实 SQLite 查询）
  const health=await (await fetch('http://localhost:8787/api/health')).json();
  const stats=await (await fetch('http://localhost:8787/api/orders/stats')).json();
  const orders=await (await fetch('http://localhost:8787/api/orders')).json();
  const firstId=orders.orders[0] && orders.orders[0].id;
  const detail=firstId?await (await fetch('http://localhost:8787/api/orders/'+firstId)).json():null;
  console.log('\n=== 数据库落库核对（SQLite） ===');
  console.log('  health.dbReady:',health.dbReady);
  console.log('  stats:',JSON.stringify(stats.stats));
  if(detail){
    const o=detail.order;
    console.log('  订单',o.id,'状态',o.status,'| 时间线',o.timeline.length,'| A2A消息',o.messages.length,'| 流水',o.ledger.length,'| 确认',o.confirmations.length);
    if(o.timeline.length<5) throw new Error('时间线落库不足');
    if(o.messages.length<5) throw new Error('A2A消息落库不足');
    if(o.confirmations.length<3) throw new Error('主人确认落库不足');
  }else{ throw new Error('数据库无订单'); }

  ws.close(); edge.kill();
  process.exit(0);
})().catch(e=>{console.error('FAIL',e);process.exit(1);});
