/**
 * ============================================================
 *  CATE – Exhibition Leads  ·  Google Apps Script backend
 * ============================================================
 *
 *  HOW TO INSTALL (once, ~5 minutes)
 *  1. Create a new Google Sheet on your account.
 *  2. Extensions → Apps Script. Delete the sample code, paste this
 *     whole file, and press the save (💾) icon.
 *  3. Change TOKEN below to any secret word. Use the SAME word in
 *     js/app.js → CONFIG.TOKEN.
 *  4. In the toolbar pick the function  setup  and press ▶ Run.
 *     Authorize when Google asks (Advanced → Go to project). This
 *     builds the branded "Leads" and "Dashboard" tabs.
 *  5. Deploy → New deployment → ⚙ type: Web app
 *        Description : CATE Leads
 *        Execute as  : Me
 *        Who has access: Anyone
 *     → Deploy → copy the Web app URL (ends with /exec)
 *     → paste it in js/app.js → CONFIG.SHEET_URL
 *  6. Optional: Project Settings (⚙ left bar) → Time zone → Cairo.
 *
 *  Every "Save Visitor" in the app sends one row here. Engineers
 *  never see this sheet, so nobody can delete anything.
 *  If you edit this file later: Deploy → Manage deployments → ✎ →
 *  Version: New version → Deploy (the URL stays the same).
 * ============================================================
 */

const TOKEN = 'CATE-2026';          // ← change me (and in js/app.js)

const LEADS_SHEET = 'Leads';
const DASH_SHEET  = 'Dashboard';
const HEADER_ROW  = 6;              // data starts on row 7
const HEADERS = ['#', 'Date', 'Time', 'Customer Name', 'Title', 'Company', 'Industry', 'Area',
                 'Priority', 'Phone No.', 'Email', 'Notes', 'Engineer', 'Follow-up Due', 'Status', 'Lead ID'];
const COL = { num:1, date:2, time:3, name:4, title:5, company:6, industry:7, area:8,
              priority:9, phone:10, email:11, notes:12, engineer:13, due:14, status:15, id:16 };
const LAST = 'P';                   // last used column letter (16 columns)
const AREAS = ['6th of October', '10th of Ramadan', 'Sadat City'];
const PRIORITY_DAYS = { Hot: 1, Warm: 2, Cold: 7 };          // follow-up deadline in days
const PRIORITY_COLORS = { Hot: ['#FEE2E2', '#B91C1C'], Warm: ['#FEF3C7', '#B45309'], Cold: ['#E0F2F8', '#006F8F'] };
const STATUSES = ['To Call', 'Called', 'Done', 'No Answer'];   // you update this column yourself

// Brand (cate-eg.com)
const BRAND = { teal:'#006F8F', cyan:'#0098C8', navy:'#001F2B', slate:'#1E293B',
                muted:'#64748B', light:'#F1F8FA', line:'#D9E4EA', yellow:'#FFD100', white:'#FFFFFF' };
// Logos (hosted on the CATE website; replace with your own public URLs if you prefer)
const LOGO_CATE = 'https://cate-eg.com/CATE.png';
const LOGO_AC   = 'https://cate-eg.com/Atlas-Copco.png';
const FONT = 'Roboto';

/* ------------------------------------------------------------
 *  setup() – run once from the editor. Safe to re-run: it rebuilds
 *  the formatting but KEEPS existing lead rows.
 * ---------------------------------------------------------- */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  buildLeadsSheet_(ss);
  buildDashboard_(ss);
  // remove the default empty "Sheet1" if it is still there and empty
  const s1 = ss.getSheetByName('Sheet1');
  if (s1 && s1.getLastRow() === 0 && ss.getSheets().length > 2) ss.deleteSheet(s1);
  ss.setActiveSheet(ss.getSheetByName(LEADS_SHEET));
  SpreadsheetApp.flush();
  Logger.log('Setup complete. Now deploy as Web app and copy the /exec URL into js/app.js');
}

function buildLeadsSheet_(ss) {
  let sh = ss.getSheetByName(LEADS_SHEET);
  const existing = [];
  if (sh) {
    // keep any data already captured
    const last = sh.getLastRow();
    if (last > HEADER_ROW) existing.push(...sh.getRange(HEADER_ROW + 1, 1, last - HEADER_ROW, HEADERS.length).getValues());
    sh.clear();
    sh.getBandings().forEach(b => b.remove());
    sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(p => p.remove());
  } else {
    sh = ss.insertSheet(LEADS_SHEET, 0);
  }
  sh.setTabColor(BRAND.teal);
  sh.setHiddenGridlines(true);
  sh.getRange(`A1:${LAST}1000`).setFontFamily(FONT).setFontColor(BRAND.slate).setVerticalAlignment('middle');

  // ---- column widths
  const widths = [48, 100, 70, 220, 170, 220, 160, 140, 90, 140, 230, 320, 140, 120, 110, 150];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));

  // ---- branding block (rows 1-3)
  sh.setRowHeights(1, 3, 32);
  sh.getRange(`A1:${LAST}3`).setBackground(BRAND.white);
  sh.getRange('A1:C3').merge().setFormula(`=IMAGE("${LOGO_CATE}",1)`).setHorizontalAlignment('center');
  sh.getRange('D1:M2').merge().setValue('Exhibition Leads')
    .setFontSize(22).setFontWeight('bold').setFontColor(BRAND.teal)
    .setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.getRange('D3:M3').merge().setValue('CATE – Compressed Air Technology Egypt  ·  Atlas Copco Authorized Distributor')
    .setFontSize(10).setFontColor(BRAND.muted).setHorizontalAlignment('center');
  sh.getRange(`N1:${LAST}3`).merge().setFormula(`=IMAGE("${LOGO_AC}",1)`).setHorizontalAlignment('center');

  // ---- KPI strip (row 4)
  const r1 = HEADER_ROW + 1;
  sh.setRowHeight(4, 30);
  sh.getRange(`A4:${LAST}4`).setBackground(BRAND.light).setFontSize(10);
  const kpi = [
    ['B4', 'TOTAL'],        ['C4', `=COUNTA(D${r1}:D)`],
    ['D4', 'TODAY'],        ['E4', `=COUNTIF(B${r1}:B,TODAY())`],
    ['F4', 'HOT'],          ['G4', `=COUNTIF(I${r1}:I,"Hot")`],
    ['H4', 'WARM'],         ['I4', `=COUNTIF(I${r1}:I,"Warm")`],
    ['J4', 'TO CALL'],      ['K4', `=COUNTIF(O${r1}:O,"To Call")`],
    ['L4', 'OVERDUE'],      ['M4', `=COUNTIFS(O${r1}:O,"To Call",N${r1}:N,"<"&TODAY())`],
  ];
  kpi.forEach(([a1, v], i) => {
    const r = sh.getRange(a1);
    if (i % 2 === 0) r.setValue(v).setFontColor(BRAND.muted).setFontWeight('bold').setHorizontalAlignment('right');
    else r.setFormula(v).setFontColor(BRAND.teal).setFontWeight('bold').setFontSize(13).setHorizontalAlignment('left');
  });

  // ---- yellow brand line (row 5)
  sh.setRowHeight(5, 6);
  sh.getRange(`A5:${LAST}5`).setBackground(BRAND.yellow);

  // ---- header row (row 6)
  sh.setRowHeight(HEADER_ROW, 36);
  sh.getRange(HEADER_ROW, 1, 1, HEADERS.length).setValues([HEADERS])
    .setBackground(BRAND.teal).setFontColor(BRAND.white).setFontWeight('bold').setFontSize(10)
    .setHorizontalAlignment('center').setWrap(false);
  sh.setFrozenRows(HEADER_ROW);
  sh.setFrozenColumns(0);

  // ---- data area formatting
  const data = sh.getRange(HEADER_ROW + 1, 1, 994, HEADERS.length);
  data.setFontSize(10).setBorder(false, false, true, false, false, true, BRAND.line, SpreadsheetApp.BorderStyle.SOLID);
  const band = data.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
  band.setFirstRowColor(BRAND.white).setSecondRowColor(BRAND.light);
  sh.getRange(HEADER_ROW + 1, COL.num, 994, 1).setHorizontalAlignment('center').setFontColor(BRAND.muted);
  sh.getRange(HEADER_ROW + 1, COL.date, 994, 1).setNumberFormat('dd/mm/yyyy').setHorizontalAlignment('center');
  sh.getRange(HEADER_ROW + 1, COL.time, 994, 1).setNumberFormat('HH:mm').setHorizontalAlignment('center');
  sh.getRange(HEADER_ROW + 1, COL.name, 994, 1).setFontWeight('bold');
  sh.getRange(HEADER_ROW + 1, COL.area, 994, 1).setHorizontalAlignment('center')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(AREAS, true).setAllowInvalid(true).build());
  sh.getRange(HEADER_ROW + 1, COL.priority, 994, 1).setHorizontalAlignment('center').setFontWeight('bold')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(Object.keys(PRIORITY_DAYS), true).setAllowInvalid(true).build());
  sh.getRange(HEADER_ROW + 1, COL.phone, 994, 1).setNumberFormat('@').setHorizontalAlignment('center');
  sh.getRange(HEADER_ROW + 1, COL.email, 994, 1).setFontColor(BRAND.teal);
  sh.getRange(HEADER_ROW + 1, COL.notes, 994, 1).setWrap(true).setFontSize(9).setFontColor(BRAND.muted);
  sh.getRange(HEADER_ROW + 1, COL.engineer, 994, 1).setHorizontalAlignment('center');
  sh.getRange(HEADER_ROW + 1, COL.due, 994, 1).setNumberFormat('dd/mm/yyyy').setHorizontalAlignment('center').setFontWeight('bold');
  sh.getRange(HEADER_ROW + 1, COL.status, 994, 1).setHorizontalAlignment('center')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build());
  sh.getRange(HEADER_ROW + 1, COL.id, 994, 1).setFontColor('#B0BCC6').setFontSize(8);

  // Conditional formatting: area tints, priority colours, status colours, overdue rows
  const rules = [];
  const colRange = c => sh.getRange(HEADER_ROW + 1, c, 994, 1);
  [[AREAS[0], '#E0F2F8'], [AREAS[1], '#FFF6CC'], [AREAS[2], '#E6F4EA']].forEach(([txt, bg]) => {
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(txt).setBackground(bg).setFontColor(BRAND.slate).setRanges([colRange(COL.area)]).build());
  });
  Object.entries(PRIORITY_COLORS).forEach(([p, [bg, fg]]) => {
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(p).setBackground(bg).setFontColor(fg).setRanges([colRange(COL.priority)]).build());
  });
  [['To Call', '#FEF3C7', '#B45309'], ['Called', '#E0F2F8', '#006F8F'], ['Done', '#DCFCE7', '#15803D'], ['No Answer', '#F1F5F9', '#64748B']].forEach(([s, bg, fg]) => {
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(s).setBackground(bg).setFontColor(fg).setRanges([colRange(COL.status)]).build());
  });
  // overdue: still "To Call" and due date passed → whole row light red
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(`=AND($O${HEADER_ROW + 1}="To Call",$N${HEADER_ROW + 1}<>"",$N${HEADER_ROW + 1}<TODAY())`)
    .setBackground('#FFF1F2').setRanges([sh.getRange(HEADER_ROW + 1, 1, 994, HEADERS.length)]).build());
  sh.setConditionalFormatRules(rules);

  // protect the header block (warning only, you are the owner)
  sh.getRange(1, 1, HEADER_ROW, HEADERS.length).protect().setWarningOnly(true).setDescription('Header – do not edit');

  // restore kept rows
  if (existing.length) {
    sh.getRange(HEADER_ROW + 1, 1, existing.length, HEADERS.length).setValues(existing);
  }
}

function buildDashboard_(ss) {
  let d = ss.getSheetByName(DASH_SHEET);
  if (d) { d.clear(); d.getCharts().forEach(c => d.removeChart(c)); d.getBandings().forEach(b => b.remove()); }
  else d = ss.insertSheet(DASH_SHEET, 1);
  d.setTabColor(BRAND.yellow);
  d.setHiddenGridlines(true);
  d.getRange('A1:L60').setFontFamily(FONT).setFontColor(BRAND.slate).setVerticalAlignment('middle').setBackground(BRAND.white);
  [40, 180, 110, 40, 180, 110, 40, 140, 110].forEach((w, i) => d.setColumnWidth(i + 1, w));

  const L = LEADS_SHEET, r1 = HEADER_ROW + 1;
  d.setRowHeights(1, 3, 32);
  d.getRange('A1:B3').merge().setFormula(`=IMAGE("${LOGO_CATE}",1)`);
  d.getRange('C1:H2').merge().setValue('Exhibition Dashboard').setFontSize(22).setFontWeight('bold').setFontColor(BRAND.teal).setHorizontalAlignment('center');
  d.getRange('C3:H3').merge().setValue('Live summary of the Leads tab').setFontSize(10).setFontColor(BRAND.muted).setHorizontalAlignment('center');
  d.getRange('I1:I3').merge().setFormula(`=IMAGE("${LOGO_AC}",1)`);
  d.setRowHeight(4, 6); d.getRange('A4:I4').setBackground(BRAND.yellow);

  // KPI tiles (row 6-7)
  const tiles = [
    ['B', 'Total leads',  `=COUNTA('${L}'!D${r1}:D)`],
    ['E', 'Hot leads',    `=COUNTIF('${L}'!I${r1}:I,"Hot")`],
    ['H', 'To call now',  `=COUNTIFS('${L}'!O${r1}:O,"To Call",'${L}'!N${r1}:N,"<="&TODAY())`],
  ];
  d.setRowHeight(6, 22); d.setRowHeight(7, 44);
  tiles.forEach(([c, label, f]) => {
    const next = String.fromCharCode(c.charCodeAt(0) + 1);
    d.getRange(`${c}6:${next}7`).setBackground(BRAND.light);
    d.getRange(`${c}6`).setValue(label.toUpperCase()).setFontSize(9).setFontColor(BRAND.muted).setFontWeight('bold');
    d.getRange(`${c}7`).setFormula(f).setFontSize(24).setFontWeight('bold').setFontColor(BRAND.teal);
  });

  // Tables
  const head = (a1, txt) => d.getRange(a1).setValue(txt).setBackground(BRAND.teal).setFontColor(BRAND.white).setFontWeight('bold').setFontSize(10);
  // by Area
  head('B9', 'Area'); head('C9', 'Leads');
  AREAS.forEach((a, i) => {
    d.getRange(10 + i, 2).setValue(a);
    d.getRange(10 + i, 3).setFormula(`=COUNTIF('${L}'!H${r1}:H,B${10 + i})`).setHorizontalAlignment('center');
  });
  d.getRange('B10:C12').setBorder(false, false, true, false, false, true, BRAND.line, SpreadsheetApp.BorderStyle.SOLID);
  // by Engineer
  head('E9', 'Engineer'); head('F9', 'Leads');
  d.getRange('E10').setFormula(`=IFERROR(QUERY('${L}'!M${r1}:M,"select M, count(M) where M is not null group by M order by count(M) desc label M '', count(M) ''",0),"")`);
  d.getRange('F10:F20').setHorizontalAlignment('center');
  // by Day
  head('H9', 'Day'); head('I9', 'Leads');
  d.getRange('H10').setFormula(`=IFERROR(QUERY('${L}'!B${r1}:B,"select B, count(B) where B is not null group by B order by B label B '', count(B) ''",0),"")`);
  d.getRange('H10:H20').setNumberFormat('dd/mm/yyyy');
  d.getRange('I10:I20').setHorizontalAlignment('center');

  // by Priority
  head('B14', 'Priority'); head('C14', 'Leads');
  Object.keys(PRIORITY_DAYS).forEach((p, i) => {
    d.getRange(15 + i, 2).setValue(p).setFontWeight('bold').setFontColor(PRIORITY_COLORS[p][1]);
    d.getRange(15 + i, 3).setFormula(`=COUNTIF('${L}'!I${r1}:I,B${15 + i})`).setHorizontalAlignment('center');
  });
  d.getRange('B15:C17').setBorder(false, false, true, false, false, true, BRAND.line, SpreadsheetApp.BorderStyle.SOLID);

  // Follow-ups due (To Call, due today or earlier) – oldest first
  d.getRange('E14:I14').merge(); head('E14', 'Follow-ups due now  (status "To Call", due ≤ today)');
  d.getRange('E15').setFormula(
    `=IFERROR(QUERY('${L}'!A${r1}:${LAST},"select D, F, I, J, N where O = 'To Call' and N <= date '"&TEXT(TODAY(),"yyyy-mm-dd")&"' order by N, I label D 'Customer', F 'Company', I 'Priority', J 'Phone', N 'Due'",0),"Nothing due – well done")`);
  d.getRange('E15:I15').setFontWeight('bold').setFontColor(BRAND.muted).setFontSize(9);
  d.getRange('I16:I40').setNumberFormat('dd/mm/yyyy');
  d.getRange('H16:H40').setNumberFormat('@');

  // Chart: leads by area
  const chart = d.newChart().setChartType(Charts.ChartType.COLUMN)
    .addRange(d.getRange('B9:C12'))
    .setPosition(20, 2, 0, 0)
    .setOption('title', 'Leads by Area')
    .setOption('colors', [BRAND.teal])
    .setOption('legend', { position: 'none' })
    .setOption('width', 520).setOption('height', 260)
    .build();
  d.insertChart(chart);
}

/* ------------------------------------------------------------
 *  Web app endpoints
 * ---------------------------------------------------------- */
function doGet(e) {
  // ?api=1 → JSON health check (used by the admin "Test connection" button)
  if (e && e.parameter && e.parameter.api) {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LEADS_SHEET);
    const n = sh ? Math.max(sh.getLastRow() - HEADER_ROW, 0) : 0;
    return json_({ ok: true, app: 'CATE Exhibition Leads', leads: n, ready: !!sh });
  }
  // otherwise serve the lead-capture app itself (file index.html in this project)
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('CATE | Exhibition Lead Capture')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  let data;
  try { data = JSON.parse(e.postData.contents); }
  catch (err) { return json_({ ok: false, error: 'Bad JSON' }); }
  if (!data || data.token !== TOKEN) return json_({ ok: false, error: 'Unauthorized' });

  const lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (err) { return json_({ ok: false, error: 'Busy, retry' }); }
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(LEADS_SHEET);
    if (!sh) return json_({ ok: false, error: 'Run setup() first' });

    // de-duplicate on Lead ID (the app retries when offline)
    const last = sh.getLastRow();
    if (data.id && last > HEADER_ROW) {
      const found = sh.getRange(HEADER_ROW + 1, COL.id, last - HEADER_ROW, 1).createTextFinder(String(data.id)).matchEntireCell(true).findNext();
      if (found) return json_({ ok: true, duplicate: true, row: found.getRow() });
    }

    // date/time exactly as the device recorded them
    const t = data.t || {};
    const dateVal = (t.y && t.m && t.d) ? new Date(t.y, t.m - 1, t.d) : new Date();
    const timeVal = new Date(1899, 11, 30, t.hh || 0, t.mm || 0, 0);   // time-only serial

    const priority = PRIORITY_DAYS[data.priority] ? data.priority : 'Cold';
    const dueVal = new Date(dateVal.getFullYear(), dateVal.getMonth(), dateVal.getDate() + PRIORITY_DAYS[priority]);

    const row = Math.max(last, HEADER_ROW) + 1;
    const n = row - HEADER_ROW;
    const values = [[
      n, dateVal, timeVal, s_(data.name), s_(data.title), s_(data.company), s_(data.industry), s_(data.area),
      priority, s_(data.phone), s_(data.email), s_(data.notes, 1000), s_(data.engineer), dueVal, STATUSES[0], s_(data.id)
    ]];
    sh.getRange(row, COL.phone).setNumberFormat('@');
    sh.getRange(row, COL.date).setNumberFormat('dd/mm/yyyy');
    sh.getRange(row, COL.due).setNumberFormat('dd/mm/yyyy');
    sh.getRange(row, COL.time).setNumberFormat('HH:mm');
    sh.getRange(row, 1, 1, values[0].length).setValues(values);
    return json_({ ok: true, row: row, n: n });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function s_(v, max) { return v == null ? '' : String(v).trim().slice(0, max || 300); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* Quick self-test from the editor: run testInsert() then open the Leads tab */
function testInsert() {
  const fake = { postData: { contents: JSON.stringify({
    token: TOKEN, id: 'test-' + Date.now(), name: 'Test Visitor', title: 'Plant Manager', company: 'Demo Co.',
    industry: 'Food & Beverage', area: AREAS[0], phone: '01001234567', email: 'test@demo.com', engineer: 'Khaled',
    priority: 'Hot', notes: 'Needs a 75 kW screw compressor, asked about service contract',
    t: { y: 2026, m: 12, d: 17, hh: 10, mm: 30 } }) } };
  Logger.log(doPost(fake).getContent());
}
