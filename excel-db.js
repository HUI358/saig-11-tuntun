/* ============================================================
   豚豚互助 · Excel 数据库层（npm xlsx）
   ------------------------------------------------------------
   存储位置：D:\tuntun-data.xlsx
   工作表：
     orders        —— 订单主表
     timeline      —— 进度时间线
     ledger        —— 积分流水
     confirmations —— 主人确认记录
     chat_messages —— 聊天消息

   对外接口：
     initExcelDB()           初始化（不存在则创建空文件）
     excelOrders.list()      订单列表
     excelOrders.add(row)    新增订单
     excelOrders.update(id, patch)  更新订单
     excelOrders.delete(id)  删除订单
     excelOrders.stats()     统计
     excelTimeline.add(row)  追加时间线
     excelTimeline.byOrder(orderId) 按订单查询
     excelLedger.add(row)    追加流水
     excelLedger.byOrder(orderId)
     excelConfirmations.add(row)  追加确认
     excelConfirmations.byOrder(orderId)
     excelChat.list(sessionId)    聊天列表
     excelChat.add(row)           追加聊天
     excelChat.delete(id)         删除聊天
     excelChat.clear(sessionId)   清空聊天
   ============================================================ */
const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');

const EXCEL_FILE = path.join(__dirname,'tuntun-data.xlsx'); // D:\workbuddy\SAIG-11-豚豚A2A互助单\tuntun-data.xlsx
const SHEETS = ['orders','timeline','ledger','confirmations','chat_messages'];
const COLUMNS = {
  orders:       ['id','requester','item','dropoff','deadline','reward_points','status','winner_name','winner_pet','parse_source','created_at','updated_at'],
  timeline:     ['order_id','title','description','state','kind','created_at'],
  ledger:       ['order_id','who','delta','note','created_at'],
  confirmations:['order_id','kind','title','description','approved','decided_by','created_at'],
  chat_messages:['session_id','who','name','text','html','kind','created_at']
};

let wb = null;

function load(){
  if(wb) return wb;
  if(fs.existsSync(EXCEL_FILE)){
    wb = XLSX.readFile(EXCEL_FILE);
    // 补全可能缺失的工作表
    SHEETS.forEach(s=>{
      if(!wb.Sheets[s]){ wb.Sheets[s] = XLSX.utils.aoa_to_sheet([COLUMNS[s]]); wb.SheetNames.push(s); }
    });
  }else{
    wb = XLSX.utils.book_new();
    SHEETS.forEach(s=>{
      wb.SheetNames.push(s);
      wb.Sheets[s] = XLSX.utils.aoa_to_sheet([COLUMNS[s]]);
    });
  }
  return wb;
}

function save(){
  if(!wb) return;
  XLSX.writeFile(wb, EXCEL_FILE);
}

function readSheet(name){
  load();
  const ws = wb.Sheets[name];
  const data = XLSX.utils.sheet_to_json(ws, {header:1});
  if(!data || data.length<2) return [];
  const headers = data[0];
  return data.slice(1).map(row=>{
    const obj={};
    headers.forEach((h,i)=>{ obj[h]=row[i]!=null?row[i]:''; });
    return obj;
  });
}

function appendRow(name, row){
  load();
  const ws = wb.Sheets[name];
  const cols = COLUMNS[name];
  const rowArr = cols.map(c=>row[c]!=null?row[c]:'');
  XLSX.utils.sheet_add_aoa(ws, [rowArr], {origin:-1});
  save();
}

function updateRow(name, idField, idVal, patch){
  load();
  const data = readSheet(name);
  const headers = COLUMNS[name];
  const idx1 = data.findIndex(r=>String(r[idField])===String(idVal));
  if(idx1<0) return false;
  const row = data[idx1];
  Object.keys(patch).forEach(k=>{ if(headers.includes(k)) row[k]=patch[k]; });
  const allRows = [headers, ...data.map(r=>headers.map(h=>r[h]!=null?r[h]:''))];
  const ws = XLSX.utils.aoa_to_sheet(allRows);
  wb.Sheets[name] = ws;
  save();
  return true;
}

function deleteRow(name, idField, idVal){
  load();
  const data = readSheet(name);
  const idx = data.findIndex(r=>String(r[idField])===String(idVal));
  if(idx<0) return false;
  data.splice(idx,1);
  const headers = COLUMNS[name];
  const allRows = [headers, ...data.map(r=>headers.map(h=>r[h]!=null?r[h]:''))];
  wb.Sheets[name] = XLSX.utils.aoa_to_sheet(allRows);
  save();
  return true;
}

function deleteRows(name, filterFn){
  load();
  let data = readSheet(name);
  const before = data.length;
  data = data.filter(r=>!filterFn(r));
  const headers = COLUMNS[name];
  const allRows = [headers, ...data.map(r=>headers.map(h=>r[h]!=null?r[h]:''))];
  wb.Sheets[name] = XLSX.utils.aoa_to_sheet(allRows);
  save();
  return before - data.length;
}

const nowISO = ()=>new Date().toISOString();

/* ---- 订单 ---- */
const excelOrders = {
  list({status,keyword}={}){
    let data = readSheet('orders');
    if(status&&status!=='all') data=data.filter(r=>r.status===status);
    if(keyword){
      const kw=keyword.toLowerCase();
      data=data.filter(r=>(r.id||'').toLowerCase().includes(kw)||(r.item||'').toLowerCase().includes(kw)||(r.requester||'').toLowerCase().includes(kw)||(r.reward_points||'').toString().includes(kw));
    }
    data.sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||''));
    return data;
  },
  get(id){
    const data = readSheet('orders');
    return data.find(r=>r.id===id)||null;
  },
  add(row){
    const ts=nowISO(); row.created_at=ts; row.updated_at=ts; row.status=row.status||'created';
    appendRow('orders', row);
    return row;
  },
  update(id, patch){
    patch.updated_at = nowISO();
    return updateRow('orders','id',id,patch);
  },
  delete(id){
    // 级联删除：时间线/流水/确认
    deleteRows('timeline', r=>r.order_id===id);
    deleteRows('ledger', r=>r.order_id===id);
    deleteRows('confirmations', r=>r.order_id===id);
    return deleteRow('orders','id',id);
  },
  stats(){
    const data = readSheet('orders');
    const byStatus={};
    data.forEach(r=>{ byStatus[r.status]=(byStatus[r.status]||0)+1; });
    return {
      total:data.length,
      completed:byStatus.completed||0,
      inProgress:byStatus.in_progress||0,
      byStatus
    };
  }
};

/* ---- 时间线 / 流水 / 确认（统一模式） ---- */
function makeSub(ns){ return {
  add(row){ row.created_at=row.created_at||nowISO(); appendRow(ns,row); },
  byOrder(orderId){ return readSheet(ns).filter(r=>r.order_id===orderId); },
  deleteByOrder(orderId){ return deleteRows(ns, r=>r.order_id===orderId); }
};}
const excelTimeline      = makeSub('timeline');
const excelLedger        = makeSub('ledger');
const excelConfirmations = makeSub('confirmations');

/* ---- 聊天消息 ---- */
const excelChat = {
  list(sessionId){ return readSheet('chat_messages').filter(r=>r.session_id===sessionId).sort((a,b)=>(a.created_at||'').localeCompare(b.created_at||'')); },
  add(row){ row.created_at=row.created_at||nowISO(); appendRow('chat_messages',row); },
  delete(idVal){ return deleteRow('chat_messages','__row_id',idVal); },
  clear(sessionId){ return deleteRows('chat_messages', r=>r.session_id===sessionId); }
};

module.exports = { excelOrders, excelTimeline, excelLedger, excelConfirmations, excelChat, EXCEL_FILE };