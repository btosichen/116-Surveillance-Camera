/**
 * 116 陽明監控系統設計圖・意見平台 — Google 試算表紀錄後端
 *
 * 使用方式：
 * 1. 新增一份 Google 試算表 → 擴充功能 → Apps Script，把這個檔案的內容整個貼上並儲存。
 * 2. 在編輯器上方選擇函式「setup」→ 執行（第一次會要求授權）。
 *    會自動建立「建議紀錄」工作表與標題列，並在執行紀錄顯示管理者密碼。
 * 3. 部署 → 新增部署作業 → 類型選「網頁應用程式」
 *    執行身分：我；誰可以存取：所有人 → 部署，複製「網頁應用程式網址」。
 * 4. 把網址貼到網頁的 GAS_URL（或網頁頁尾的「連接 Google 試算表」）。
 *
 * 修改程式後要「管理部署作業 → 編輯 → 版本選新版本」才會生效。
 */

const SHEET_NAME = '建議紀錄';
const HEADERS = ['編號', '建立時間', '類型', '狀態', '攝影機', '區域', 'X', 'Y', '樓層', '處室', '姓名', '說明', '回覆', '更新時間'];
const TYPE = { comment: '意見', move: '建議移動', delete: '建議刪除', add: '建議新增' };
const STAT = { pending: '待審', accepted: '採納', rejected: '不採納' };
const rev = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
const TYPE_R = rev(TYPE), STAT_R = rev(STAT);

function setup() {
  const sh = sheet_();
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('ADMIN_KEY');
  if (!key) {
    key = Math.random().toString(36).slice(2, 8);
    props.setProperty('ADMIN_KEY', key);
  }
  Logger.log('工作表已就緒：' + sh.getName());
  Logger.log('管理者密碼：' + key + '（可在 專案設定 → 指令碼屬性 → ADMIN_KEY 修改）');
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#FFD23F');
    sh.setColumnWidth(12, 360);
    sh.setColumnWidth(13, 240);
    const rule = SpreadsheetApp.newDataValidation().requireValueInList(Object.values(STAT), true).build();
    sh.getRange('D2:D').setDataValidation(rule);
  }
  return sh;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function rows_() {
  const sh = sheet_();
  const n = sh.getLastRow() - 1;
  if (n <= 0) return [];
  return sh.getRange(2, 1, n, HEADERS.length).getValues().map((r, i) => ({ row: i + 2, r }));
}

function toItem_(r) {
  const t = v => (v instanceof Date ? v.getTime() : Number(v) || 0);
  const it = {
    id: String(r[0]), ts: t(r[1]), type: TYPE_R[r[2]] || 'comment', status: STAT_R[r[3]] || 'pending',
    cam: r[4] ? String(r[4]) : null, floor: String(r[8] || ''), dept: String(r[9] || ''), name: String(r[10] || ''),
    text: String(r[11] || ''), reply: String(r[12] || ''), updated: t(r[13]),
  };
  if (r[6] !== '' && r[7] !== '') { it.x = Number(r[6]); it.y = Number(r[7]); }
  return it;
}

function doGet() {
  return out_({ ok: true, items: rows_().map(o => toItem_(o.r)) });
}

function clip_(v, n) { return String(v == null ? '' : v).slice(0, n); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const b = JSON.parse(e.postData.contents || '{}');
    const sh = sheet_();
    const key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
    const now = new Date();

    if (b.action === 'add') {
      const s = b.item || {};
      if (!TYPE[s.type] || !String(s.text || '').trim() || !String(s.name || '').trim()) return out_({ ok: false, error: '資料不完整' });
      const id = /^[a-z0-9]{6,24}$/.test(s.id || '') ? s.id : 's' + now.getTime().toString(36);
      if (rows_().some(o => String(o.r[0]) === id)) return out_({ ok: true, dup: true });
      const hasXY = typeof s.x === 'number' && typeof s.y === 'number';
      sh.appendRow([id, now, TYPE[s.type], STAT.pending, clip_(s.cam, 10), clip_(s.zone, 40),
        hasXY ? s.x : '', hasXY ? s.y : '', clip_(s.floor, 10), clip_(s.dept, 20), clip_(s.name, 20),
        clip_(s.text, 600), '', now]);
      return out_({ ok: true, id });
    }

    if (b.action === 'update' || b.action === 'delete') {
      if (!key || b.key !== key) return out_({ ok: false, error: '管理者密碼錯誤' });
      const hit = rows_().find(o => String(o.r[0]) === String(b.id));
      if (!hit) return out_({ ok: false, error: '找不到這筆紀錄' });
      if (b.action === 'delete') { sh.deleteRow(hit.row); return out_({ ok: true }); }
      if (STAT[b.status]) sh.getRange(hit.row, 4).setValue(STAT[b.status]);
      sh.getRange(hit.row, 13).setValue(clip_(b.reply, 300));
      sh.getRange(hit.row, 14).setValue(now);
      return out_({ ok: true });
    }

    if (b.action === 'checkKey') return out_({ ok: !!key && b.key === key });

    return out_({ ok: false, error: '未知的動作' });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
