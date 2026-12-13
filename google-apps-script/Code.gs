/**
 * ============================================================
 *  CATE – Exhibition Leads  ·  Google Apps Script backend
 * ============================================================
 *
 *  HOW TO INSTALL (once, ~5 minutes)
 *  1. Create a new Google Sheet on your account.
 *  2. Extensions → Apps Script. Delete the sample code, paste this
 *     whole file, and press the save (💾) icon.
 *     Also add a second script file named  Logos  and paste
 *     google-apps-script/Logos.gs into it (the two logos as base64).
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
const HEADER_ROW  = 7;              // data starts on row 8
const HEADERS = ['#', 'Date', 'Time', 'Customer Name', 'Title', 'Company', 'Industry', 'Area',
                 'Priority', 'Phone No.', 'Email', 'Interest', 'Notes', 'Engineer', 'Follow-up Due', 'Status', 'Lead ID'];
const COL = { num:1, date:2, time:3, name:4, title:5, company:6, industry:7, area:8,
              priority:9, phone:10, email:11, interest:12, notes:13, engineer:14, due:15, status:16, id:17 };
const LAST = 'Q';                   // last used column letter (17 columns)
// column letters used in formulas:  B date · D name · H area · I priority · L interest · N engineer · O due · P status
const AREAS = ['6th of October', '10th of Ramadan', 'Sadat City'];   // anything else typed in the app = "Other"
const INTERESTS = ['Compressors', 'Vacuum', 'Gas generator', 'E-Air', 'High pressure', 'After sales', 'Installation'];
const PRIORITY_DAYS = { Hot: 1, Warm: 2, Cold: 7 };          // follow-up deadline in days
const PRIORITY_COLORS = { Hot: ['#FEE2E2', '#B91C1C'], Warm: ['#FEF3C7', '#B45309'], Cold: ['#E0F2F8', '#006F8F'] };
const STATUSES = ['To Call', 'Called', 'Done', 'No Answer'];   // you update this column yourself

// Brand (cate-eg.com)
const BRAND = { teal:'#006F8F', cyan:'#0098C8', navy:'#001F2B', slate:'#1E293B',
                muted:'#64748B', light:'#F1F8FA', line:'#D9E4EA', yellow:'#FFD100', white:'#FFFFFF' };
// Logo fallback URLs – used only if the Logos.gs file (base64 images) is missing
const LOGO_CATE_URL = 'https://cate-eg.com/CATE.png';
const LOGO_AC_URL   = 'https://cate-eg.com/Atlas-Copco.png';
const FONT = 'Roboto';
const ROWS = 1000;                  // formatted data rows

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

/* ---------- small helpers ---------- */
function statusRule_() {
  return SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build();
}
// Places a logo as a floating image (no cell formula, no "allow access" prompt).
// Falls back to an IMAGE() formula in the given cell when Logos.gs is not present.
function placeLogo_(sh, which, col, row, ox, oy, w, h, fallbackA1) {
  const b64 = (which === 'cate')
    ? (typeof LOGO_CATE_B64 !== 'undefined' ? LOGO_CATE_B64 : null)
    : (typeof LOGO_AC_B64   !== 'undefined' ? LOGO_AC_B64   : null);
  if (b64) {
    const blob = Utilities.newBlob(Utilities.base64Decode(b64), 'image/png', which + '.png');
    sh.insertImage(blob, col, row, ox, oy).setWidth(w).setHeight(h);
  } else {
    sh.getRange(fallbackA1).setFormula(`=IMAGE("${which === 'cate' ? LOGO_CATE_URL : LOGO_AC_URL}",4,${h},${w})`)
      .setHorizontalAlignment('center').setVerticalAlignment('middle');
  }
}
// Brand header shared by both tabs: teal bar, logos, title, subtitle, yellow line.
function brandHeader_(sh, lastCol, title, subtitle, titleRange, subRange, acCol, acOffsetX, align) {
  align = align || 'left';
  sh.getImages().forEach(i => i.remove());
  sh.setRowHeight(1, 6);  sh.getRange(1, 1, 1, lastCol).setBackground(BRAND.teal);
  sh.setRowHeight(2, 42); sh.setRowHeight(3, 32);
  sh.getRange(2, 1, 2, lastCol).setBackground(BRAND.white);
  placeLogo_(sh, 'cate', 1, 2, 8, 6, 112, 61, 'A2:C3');
  sh.getRange(titleRange).merge().setValue(title)
    .setFontSize(20).setFontWeight('bold').setFontColor(BRAND.teal)
    .setHorizontalAlignment(align).setVerticalAlignment('bottom');
  sh.getRange(subRange).merge().setValue(subtitle)
    .setFontSize(9).setFontColor(BRAND.muted).setHorizontalAlignment(align).setVerticalAlignment('top');
  placeLogo_(sh, 'ac', acCol, 2, acOffsetX, 14, 92, 44, sh.getRange(2, acCol, 2, 1).getA1Notation());
}
function kpiTile_(sh, a1Label, a1Value, label, formula) {
  const lab = sh.getRange(a1Label), val = sh.getRange(a1Value);
  const whole = sh.getRange(a1Label + ':' + a1Value.replace(/[A-Z]+/, m => m));
  lab.setValue(label).setFontSize(8).setFontWeight('bold').setFontColor(BRAND.muted).setHorizontalAlignment('center').setVerticalAlignment('bottom');
  val.setFormula(formula).setFontSize(18).setFontWeight('bold').setFontColor(BRAND.teal).setHorizontalAlignment('center').setVerticalAlignment('top');
}

function buildLeadsSheet_(ss) {
  let sh = ss.getSheetByName(LEADS_SHEET);
  const existing = [];
  if (sh) {
    // keep any data already captured (find the header row by the "Lead ID" header, in case the layout moved)
    const hdr = sh.getRange('A1:A20').getValues().findIndex(r => String(r[0]).trim() === '#') + 1;
    const last = sh.getLastRow();
    if (hdr > 0 && last > hdr) {
      const oldHeaders = sh.getRange(hdr, 1, 1, HEADERS.length).getValues()[0].map(String);
      const rows = sh.getRange(hdr + 1, 1, last - hdr, HEADERS.length).getValues();
      if (oldHeaders.indexOf('Interest') < 0) rows.forEach(r => { r.splice(COL.interest - 1, 0, ''); r.length = HEADERS.length; });  // old 16-col layout → insert blank Interest
      existing.push(...rows);
    }
    const oldFilter = sh.getFilter(); if (oldFilter) oldFilter.remove();   // must go first: formatting skips rows hidden by a filter
    sh.getImages().forEach(i => i.remove());
    sh.clear();
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clearDataValidations();   // old dropdown rules would block the new header
    sh.getBandings().forEach(b => b.remove());
    sh.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(p => p.remove());
    sh.setFrozenRows(0);
    sh.getRange(1, 1, 20, HEADERS.length).breakApart();
    sh.showColumns(1, HEADERS.length);
  } else {
    sh = ss.insertSheet(LEADS_SHEET, 0);
  }
  sh.setTabColor(BRAND.teal);
  sh.setHiddenGridlines(true);
  sh.getRange(`A1:${LAST}${HEADER_ROW + ROWS}`).setFontFamily(FONT).setFontColor(BRAND.slate).setVerticalAlignment('middle');

  // ---- column widths (first 6 columns ≈ 740 px so the header fits a laptop screen)
  const widths = [40, 85, 55, 170, 130, 170, 115, 105, 75, 110, 170, 115, 220, 110, 95, 90, 120];
  widths.forEach((w, i) => sh.setColumnWidth(i + 1, w));

  // ---- branding block (rows 1-3)
  brandHeader_(sh, HEADERS.length, 'Exhibition Leads',
    'CATE – Compressed Air Technology Egypt  ·  Atlas Copco Authorized Distributor',
    'D2:N2', 'D3:N3', 15, 85, 'center');

  // ---- KPI tiles (rows 4-5)
  const r1 = HEADER_ROW + 1;
  sh.setRowHeight(4, 18); sh.setRowHeight(5, 34);
  sh.getRange(`A4:${LAST}5`).setBackground(BRAND.white);
  const tiles = [
    ['B4:D4', 'B5:D5', 'TOTAL LEADS',  `=COUNTA(D${r1}:D)`],
    ['E4:F4', 'E5:F5', 'TODAY',        `=COUNTIF(B${r1}:B,TODAY())`],
    ['G4:I4', 'G5:I5', 'HOT',          `=COUNTIF(I${r1}:I,"Hot")`],
    ['J4:K4', 'J5:K5', 'TO CALL',      `=COUNTIF(P${r1}:P,"To Call")`],
    ['L4:M4', 'L5:M5', 'DONE',         `=COUNTIF(P${r1}:P,"Done")`],
    ['N4:P4', 'N5:P5', 'OVERDUE',      `=COUNTIFS(P${r1}:P,"To Call",O${r1}:O,"<"&TODAY())`],
  ];
  tiles.forEach(([l, v, label, f]) => {
    if (l.includes(':')) { sh.getRange(l).merge(); sh.getRange(v).merge(); }
    const box = sh.getRange(l.split(':')[0] + ':' + (v.includes(':') ? v.split(':')[1] : v));
    box.setBackground(BRAND.light)
       .setBorder(true, true, true, true, false, false, BRAND.white, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    kpiTile_(sh, l.split(':')[0], v.split(':')[0], label, f);
  });
  sh.getRange('N5').setFontColor('#B91C1C');   // overdue in red

  // ---- yellow brand line (row 6)
  sh.setRowHeight(6, 5);
  sh.getRange(`A6:${LAST}6`).setBackground(BRAND.yellow);

  // ---- header row (row 7)
  sh.setRowHeight(HEADER_ROW, 34);
  sh.getRange(HEADER_ROW, 1, 1, HEADERS.length).setValues([HEADERS])
    .setBackground(BRAND.teal).setFontColor(BRAND.white).setFontWeight('bold').setFontSize(10)
    .setHorizontalAlignment('center').setWrap(false);
  sh.setFrozenRows(HEADER_ROW);
  sh.setFrozenColumns(0);

  // ---- data area formatting
  const data = sh.getRange(r1, 1, ROWS, HEADERS.length);
  data.setFontSize(10).setBorder(false, false, true, false, false, true, BRAND.line, SpreadsheetApp.BorderStyle.SOLID);
  const band = data.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
  band.setFirstRowColor(BRAND.white).setSecondRowColor(BRAND.light);
  sh.setRowHeights(r1, ROWS, 26);
  const c = n => sh.getRange(r1, n, ROWS, 1);
  c(COL.num).setHorizontalAlignment('center').setFontColor(BRAND.muted);
  c(COL.date).setNumberFormat('dd/mm/yyyy').setHorizontalAlignment('center');
  c(COL.time).setNumberFormat('HH:mm').setHorizontalAlignment('center');
  c(COL.name).setFontWeight('bold');
  // Area / Priority come from the app → validation without the dropdown arrow (keeps empty rows clean)
  c(COL.area).setHorizontalAlignment('center')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(AREAS, false).setAllowInvalid(true).build());
  c(COL.priority).setHorizontalAlignment('center').setFontWeight('bold')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(Object.keys(PRIORITY_DAYS), false).setAllowInvalid(true).build());
  c(COL.phone).setNumberFormat('@').setHorizontalAlignment('center');
  c(COL.email).setFontColor(BRAND.teal);
  c(COL.interest).setHorizontalAlignment('center').setFontWeight('bold').setFontColor('#8A6400');
  c(COL.notes).setWrap(true).setFontSize(9).setFontColor(BRAND.muted);
  c(COL.engineer).setHorizontalAlignment('center');
  c(COL.due).setNumberFormat('dd/mm/yyyy').setHorizontalAlignment('center').setFontWeight('bold');
  c(COL.status).setHorizontalAlignment('center');   // dropdown is added per row when a lead arrives
  c(COL.id).setFontColor('#B0BCC6').setFontSize(8);
  sh.hideColumns(COL.id);                             // internal id – unhide if you ever need it

  // Conditional formatting: area tints, priority colours, status colours, overdue rows
  const rules = [];
  [[AREAS[0], '#E0F2F8'], [AREAS[1], '#FFF6CC'], [AREAS[2], '#E6F4EA']].forEach(([txt, bg]) => {
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(txt).setBackground(bg).setFontColor(BRAND.slate).setRanges([c(COL.area)]).build());
  });
  Object.entries(PRIORITY_COLORS).forEach(([p, [bg, fg]]) => {
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(p).setBackground(bg).setFontColor(fg).setRanges([c(COL.priority)]).build());
  });
  [['To Call', '#FEF3C7', '#B45309'], ['Called', '#E0F2F8', '#006F8F'], ['Done', '#DCFCE7', '#15803D'], ['No Answer', '#F1F5F9', '#64748B']].forEach(([s, bg, fg]) => {
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(s).setBackground(bg).setFontColor(fg).setRanges([c(COL.status)]).build());
  });
  // overdue: still "To Call" and due date passed → whole row light red
  rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(`=AND($P${r1}="To Call",$O${r1}<>"",$O${r1}<TODAY())`)
    .setBackground('#FFF1F2').setRanges([data]).build());
  sh.setConditionalFormatRules(rules);

  // filter arrows on the header row: click the arrow on Priority / Area / Engineer / Status to show only those rows
  sh.getRange(HEADER_ROW, 1, ROWS + 1, HEADERS.length).createFilter();

  // protect the branding block rows 1-6 (warning only). Row 7 is left out so the filter arrows work without a warning.
  sh.getRange(1, 1, HEADER_ROW - 1, HEADERS.length).protect().setWarningOnly(true).setDescription('Header – do not edit');

  // restore kept rows (+ their Status dropdown)
  if (existing.length) {
    sh.getRange(r1, 1, existing.length, HEADERS.length).setValues(existing);
    sh.getRange(r1, COL.status, existing.length, 1).setDataValidation(statusRule_());
  }
}

function buildDashboard_(ss) {
  let d = ss.getSheetByName(DASH_SHEET);
  if (d) {
    d.getImages().forEach(i => i.remove());
    d.clear(); d.getCharts().forEach(c => d.removeChart(c)); d.getBandings().forEach(b => b.remove());
    d.getRange('A1:L60').breakApart();
  } else d = ss.insertSheet(DASH_SHEET, 1);
  d.setTabColor(BRAND.yellow);
  d.setHiddenGridlines(true);
  d.getRange('A1:L80').setFontFamily(FONT).setFontColor(BRAND.slate).setVerticalAlignment('middle').setBackground(BRAND.white);
  [16, 150, 80, 60, 150, 80, 60, 130, 90].forEach((w, i) => d.setColumnWidth(i + 1, w));
  const NCOL = 9;

  const L = LEADS_SHEET, r1 = HEADER_ROW + 1;
  brandHeader_(d, NCOL, 'Exhibition Dashboard', 'Live summary of the Leads tab  ·  updates automatically',
    'C2:F2', 'C3:F3', 8, 120);
  d.setRowHeight(4, 5); d.getRange(1, 4, 1, NCOL).setBackground(BRAND.yellow);
  d.getRange(4, 1, 1, NCOL).setBackground(BRAND.yellow);

  // KPI tiles (rows 6-7)
  const tiles = [
    ['B', 'Total leads',  `=COUNTA('${L}'!D${r1}:D)`],
    ['E', 'Hot leads',    `=COUNTIF('${L}'!I${r1}:I,"Hot")`],
    ['H', 'To call now',  `=COUNTIFS('${L}'!P${r1}:P,"To Call",'${L}'!O${r1}:O,"<="&TODAY())`],
  ];
  d.setRowHeight(6, 20); d.setRowHeight(7, 44);
  tiles.forEach(([c, label, f]) => {
    const next = String.fromCharCode(c.charCodeAt(0) + 1);
    d.getRange(`${c}6:${next}7`).setBackground(BRAND.light);
    d.getRange(`${c}6:${next}6`).merge(); d.getRange(`${c}7:${next}7`).merge();
    d.getRange(`${c}6`).setValue(label.toUpperCase()).setFontSize(9).setFontColor(BRAND.muted).setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('bottom');
    d.getRange(`${c}7`).setFontSize(24).setFontWeight('bold').setFontColor(BRAND.teal).setHorizontalAlignment('center').setVerticalAlignment('top').setFormula(f);
  });

  // Tables
  const head = (a1, txt) => d.getRange(a1).setValue(txt).setBackground(BRAND.teal).setFontColor(BRAND.white).setFontWeight('bold').setFontSize(10);
  const line = a1 => d.getRange(a1).setBorder(false, false, true, false, false, true, BRAND.line, SpreadsheetApp.BorderStyle.SOLID);
  // by Area
  head('B9', 'Area'); head('C9', 'Leads');
  AREAS.forEach((a, i) => {
    d.getRange(10 + i, 2).setValue(a);
    d.getRange(10 + i, 3).setFormula(`=COUNTIF('${L}'!H${r1}:H,B${10 + i})`).setHorizontalAlignment('center');
  });
  d.getRange(13, 2).setValue('Other');
  d.getRange(13, 3).setFormula(`=COUNTA('${L}'!H${r1}:H)-SUM(C10:C12)`).setHorizontalAlignment('center');
  line('B10:C13');
  // by Engineer
  head('E9', 'Engineer'); head('F9', 'Leads');
  d.getRange('E10').setFormula(`=IFERROR(QUERY('${L}'!N${r1}:N,"select N, count(N) where N is not null group by N order by count(N) desc label N '', count(N) ''",0),"")`);
  d.getRange('F10:F12').setHorizontalAlignment('center'); line('E10:F12');
  // by Day
  head('H9', 'Day'); head('I9', 'Leads');
  d.getRange('H10').setFormula(`=IFERROR(QUERY('${L}'!B${r1}:B,"select B, count(B) where B is not null group by B order by B label B '', count(B) ''",0),"")`);
  d.getRange('H10:H12').setNumberFormat('dd/mm/yyyy');
  d.getRange('I10:I12').setHorizontalAlignment('center'); line('H10:I12');

  // by Priority
  head('B15', 'Priority'); head('C15', 'Leads');
  Object.keys(PRIORITY_DAYS).forEach((p, i) => {
    d.getRange(16 + i, 2).setValue(p).setFontWeight('bold').setFontColor(PRIORITY_COLORS[p][1]);
    d.getRange(16 + i, 3).setFormula(`=COUNTIF('${L}'!I${r1}:I,B${16 + i})`).setHorizontalAlignment('center');
  });
  line('B16:C18');
  // by Interest (what visitors asked about)
  head('B20', 'Interest'); head('C20', 'Leads');
  d.getRange('B21').setFormula(`=IFERROR(QUERY('${L}'!L${r1}:L,"select L, count(L) where L is not null group by L order by count(L) desc label L '', count(L) ''",0),"")`);
  d.getRange('C21:C30').setHorizontalAlignment('center'); line('B21:C30');

  // Follow-ups due (To Call, due today or earlier) – oldest first
  d.getRange('E14:I14').merge(); head('E14', 'Follow-ups due now  (status "To Call", due ≤ today)');
  d.getRange('E15').setFormula(
    `=IFERROR(QUERY('${L}'!A${r1}:${LAST},"select D, F, I, J, O where P = 'To Call' and O <= date '"&TEXT(TODAY(),"yyyy-mm-dd")&"' order by O, I label D 'Customer', F 'Company', I 'Priority', J 'Phone', O 'Due'",0),"Nothing due – well done")`);
  d.getRange('E15:I15').setFontWeight('bold').setFontColor(BRAND.muted).setFontSize(9);
  d.getRange('I16:I40').setNumberFormat('dd/mm/yyyy');
  d.getRange('H16:H40').setNumberFormat('@');

  // Chart: leads by area
  const chart = d.newChart().setChartType(Charts.ChartType.COLUMN)
    .addRange(d.getRange('B9:C13')).setNumHeaders(1)
    .setPosition(9, 11, 0, 0)
    .setOption('title', 'Leads by Area')
    .setOption('colors', [BRAND.teal])
    .setOption('legend', { position: 'none' })
    .setOption('vAxis', { minValue: 0, format: '0', gridlines: { color: BRAND.line } })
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
    .setFaviconUrl('https://cate-eg.com/Only%20CATE.png')   // must be a public .png/.ico URL (same icon as the website)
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
      priority, s_(data.phone), s_(data.email), s_(data.interest, 80), s_(data.notes, 1000), s_(data.engineer), dueVal, STATUSES[0], s_(data.id)
    ]];
    sh.getRange(row, COL.phone).setNumberFormat('@');
    sh.getRange(row, COL.date).setNumberFormat('dd/mm/yyyy');
    sh.getRange(row, COL.due).setNumberFormat('dd/mm/yyyy');
    sh.getRange(row, COL.time).setNumberFormat('HH:mm');
    sh.getRange(row, 1, 1, values[0].length).setValues(values);
    sh.getRange(row, COL.status).setDataValidation(statusRule_());   // dropdown only on real rows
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
    priority: 'Hot', interest: 'Compressors', notes: 'Needs a 75 kW screw compressor, asked about service contract',
    t: { y: 2026, m: 12, d: 17, hh: 10, mm: 30 } }) } };
  Logger.log(doPost(fake).getContent());
}

/* ---------------------------------------------------------------
 *  DEMO DATA (optional) – to preview the sheet before the exhibition.
 *  demoFill()  : adds 24 sample visitors (Lead ID starts with "DEMO-").
 *  demoClear() : removes only those DEMO- rows. Real leads are untouched.
 *  Run either one from the editor: pick the function → ▶ Run.
 * --------------------------------------------------------------- */
function demoFill() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LEADS_SHEET);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const day = off => new Date(today.getFullYear(), today.getMonth(), today.getDate() + off);
  const tm = (h, m) => new Date(1899, 11, 30, h, m, 0);
  const ENG = ['Khaled Magdy', 'Ahmed Samir', 'Mostafa Adel'];
  // [dayOffset, hh, mm, name, title, company, industry, area, priority, phone, email, notes, engineer, status]
  const D = [
    [-2, 10, 15, 'Mohamed Hassan',   'Maintenance Manager', 'Juhayna Food Industries', 'Food & Beverage',   '6th of October',  'Hot',  '01001234567', 'm.hassan@juhayna.com',     'Needs 2 × GA 37 VSD⁺ for new line – quotation this week', 'Khaled Magdy', 'Called'],
    [-2, 10, 40, 'Sara Abdelrahman', 'Procurement Head',    'Edita Food Industries',   'Food & Beverage',   '6th of October',  'Warm', '01112345678', 's.abdelrahman@edita.com',  'Comparing offers, has Kaeser quote',                    'Ahmed Samir',  'To Call'],
    [-2, 11, 5,  'Tamer Fouad',      'Plant Manager',       'Oriental Weavers',        'Textiles',          '10th of Ramadan', 'Hot',  '01223456789', 't.fouad@orientalweavers.com', 'Old GA 22 (2009) – wants replacement + service contract', 'Mostafa Adel', 'To Call'],
    [-2, 11, 30, 'Hany Mahmoud',     'Utilities Engineer',  'Sadat Steel',             'Steel',             'Sadat City',      'Cold', '01034567890', 'h.mahmoud@sadatsteel.com', 'Just collecting catalogues',                            'Khaled Magdy', 'No Answer'],
    [-2, 12, 10, 'Nour El-Din Aly',  'Technical Director',  'Pharco Pharmaceuticals',  'Pharmaceuticals',   '6th of October',  'Hot',  '01145678901', 'n.aly@pharco.com',         'Oil-free ZT 55 needed for clean air – urgent',          'Ahmed Samir',  'Done'],
    [-2, 13, 0,  'Ahmed Khalil',     'Owner',               'Delta Plastics',          'Plastics',          '10th of Ramadan', 'Warm', '01256789012', 'a.khalil@deltaplast.com',  'Interested in GX 11 FF',                                'Mostafa Adel', 'Called'],
    [-2, 14, 20, 'Mai Sobhy',        'Purchasing Manager',  'El Araby Group',          'Home Appliances',   '10th of Ramadan', 'Cold', '01067890123', 'm.sobhy@elaraby.com',      'Budget next year',                                      'Khaled Magdy', 'To Call'],
    [-2, 15, 45, 'Karim Lotfy',      'Maintenance Engineer','Ezz Steel',               'Steel',             'Sadat City',      'Warm', '01178901234', 'k.lotfy@ezzsteel.com',     'Dryer FD 180 + filters',                                'Ahmed Samir',  'To Call'],
    [-1, 9,  50, 'Yasmin Farouk',    'Operations Manager',  'Americana Foods',         'Food & Beverage',   '6th of October',  'Hot',  '01289012345', 'y.farouk@americana.com',   'Energy audit requested – AIRnet piping too',            'Mostafa Adel', 'To Call'],
    [-1, 10, 25, 'Omar Nabil',       'Project Engineer',    'Arabian Cement',          'Cement',            'Sadat City',      'Warm', '01090123456', 'o.nabil@arabiancement.com','Blower ZS 37 for aeration',                             'Khaled Magdy', 'Called'],
    [-1, 11, 0,  'Dina Mostafa',     'QA Manager',          'Eva Pharma',              'Pharmaceuticals',   '6th of October',  'Hot',  '01101234567', 'd.mostafa@evapharma.com',  'Class 0 certificate needed – send ZR brochure',         'Ahmed Samir',  'Done'],
    [-1, 11, 35, 'Sherif Gamal',     'Factory Manager',     'Nile Textile',            'Textiles',          '10th of Ramadan', 'Cold', '01212345678', 's.gamal@niletextile.com',  'Visiting only',                                         'Mostafa Adel', 'No Answer'],
    [-1, 12, 15, 'Amr Saeed',        'Maintenance Manager', 'Cairo Poultry',           'Food & Beverage',   '10th of Ramadan', 'Warm', '01023456789', 'a.saeed@cairopoultry.com', 'Service contract for 3 compressors',                    'Khaled Magdy', 'To Call'],
    [-1, 13, 40, 'Rania Adel',       'Procurement Specialist','GlaxoSmithKline Egypt', 'Pharmaceuticals',   '6th of October',  'Hot',  '01134567890', 'r.adel@gsk.com',           'Tender closing 20 Dec – send offer',                    'Ahmed Samir',  'To Call'],
    [-1, 14, 5,  'Mahmoud Ezzat',    'Workshop Supervisor', 'Ghabbour Auto',           'Automotive',        '6th of October',  'Cold', '01245678901', 'm.ezzat@ghabbour.com',     'Small piston compressor for workshop',                  'Mostafa Adel', 'Called'],
    [-1, 15, 30, 'Heba Yousef',      'Engineering Manager', 'Sipes Paints',            'Chemicals',         '10th of Ramadan', 'Warm', '01056789012', 'h.yousef@sipes.com',       'Nitrogen generator NGP inquiry',                        'Khaled Magdy', 'To Call'],
    [0,  9,  40, 'Khaled Ibrahim',   'General Manager',     'Misr Glass',              'Glass',             'Sadat City',      'Hot',  '01167890123', 'k.ibrahim@misrglass.com',  'Wants site visit next week',                            'Ahmed Samir',  'To Call'],
    [0,  10, 10, 'Salma Hamed',      'Supply Chain Manager','Nestlé Egypt',            'Food & Beverage',   '6th of October',  'Warm', '01278901234', 's.hamed@eg.nestle.com',    'Spare parts framework agreement',                       'Mostafa Adel', 'To Call'],
    [0,  10, 55, 'Wael Shawky',      'Maintenance Engineer','Egyptian Packaging',      'Paper & Packaging', '10th of Ramadan', 'Cold', '01089012345', 'w.shawky@egypack.com',     'Asked about rental units',                              'Khaled Magdy', 'To Call'],
    [0,  11, 20, 'Marwa Hegazy',     'Plant Manager',       'Sadat Fertilizers',       'Chemicals',         'Sadat City',      'Hot',  '01190123456', 'm.hegazy@sadatfert.com',   'Compressor down – needs emergency rental + new unit',   'Ahmed Samir',  'To Call'],
    [0,  12, 0,  'Hossam Ragab',     'Owner',               'Ragab Plastics',          'Plastics',          '10th of Ramadan', 'Warm', '01201234567', 'hossam@ragabplast.com',    'G 15 with dryer',                                       'Mostafa Adel', 'To Call'],
    [0,  12, 45, 'Nadia Kamal',      'Procurement Manager', 'Lecico Egypt',            'Ceramics',          '6th of October',  'Cold', '01012345678', 'n.kamal@lecico.com',       'Catalogue sent by email',                               'Khaled Magdy', 'To Call'],
    [0,  13, 30, 'Mostafa Elsayed',  'Technical Manager',   'Beltone Textiles',        'Textiles',          '10th of Ramadan', 'Hot',  '01123456789', 'm.elsayed@beltone.com',    'GA 75 VSD⁺ – price before Thursday',                    'Ahmed Samir',  'To Call'],
    [0,  14, 15, 'Eman Tarek',       'Facility Manager',    'Sadat Dairy',             'Food & Beverage',   'Sadat City',      'Warm', '01234567890', 'e.tarek@sadatdairy.com',   'Air quality audit (ISO 8573)',                          'Mostafa Adel', 'To Call'],
  ];
  const last = sh.getLastRow();
  const start = Math.max(last, HEADER_ROW) + 1;
  const rows = D.map((r, i) => {
    const [off, hh, mm, name, title, company, industry, area, priority, phone, email, notes, engineer, status] = r;
    const dateVal = day(off);
    const dueVal = new Date(dateVal.getFullYear(), dateVal.getMonth(), dateVal.getDate() + PRIORITY_DAYS[priority]);
    const n = notes.toLowerCase();
    const interest = /service|spare|rental|contract/.test(n) ? 'After sales' : /dryer|filter|piping|airnet|audit|iso/.test(n) ? 'Installation'
                   : /nitrogen|ngp/.test(n) ? 'Gas generator' : /blower|zs 37/.test(n) ? 'Vacuum' : /catalog|visiting/.test(n) ? 'Other' : 'Compressors';
    return [start + i - HEADER_ROW, dateVal, tm(hh, mm), name, title, company, industry, area, priority, phone, email, interest, notes,
            engineer, dueVal, status, 'DEMO-' + String(i + 1).padStart(3, '0')];
  });
  const rng = sh.getRange(start, 1, rows.length, HEADERS.length);
  sh.getRange(start, COL.phone, rows.length, 1).setNumberFormat('@');
  sh.getRange(start, COL.date, rows.length, 1).setNumberFormat('dd/mm/yyyy');
  sh.getRange(start, COL.due, rows.length, 1).setNumberFormat('dd/mm/yyyy');
  sh.getRange(start, COL.time, rows.length, 1).setNumberFormat('HH:mm');
  rng.setValues(rows);
  sh.getRange(start, COL.status, rows.length, 1).setDataValidation(statusRule_());
  Logger.log(rows.length + ' demo rows added (rows ' + start + '–' + (start + rows.length - 1) + '). Run demoClear() to remove them.');
}

function demoClear() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LEADS_SHEET);
  const last = sh.getLastRow();
  if (last <= HEADER_ROW) { Logger.log('Nothing to clear.'); return; }
  const ids = sh.getRange(HEADER_ROW + 1, COL.id, last - HEADER_ROW, 1).getValues();
  let removed = 0;
  for (let i = ids.length - 1; i >= 0; i--) {
    if (String(ids[i][0]).startsWith('DEMO-')) { sh.deleteRow(HEADER_ROW + 1 + i); removed++; }
  }
  // renumber the remaining rows
  const left = sh.getLastRow() - HEADER_ROW;
  if (left > 0) sh.getRange(HEADER_ROW + 1, COL.num, left, 1).setValues(Array.from({ length: left }, (_, i) => [i + 1]));
  Logger.log(removed + ' demo rows removed.');
}
