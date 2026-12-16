/* ============================================================
   CATE – Exhibition Lead Capture System – App logic
   · Every "Save Visitor" is stored locally (localStorage) AND
     sent to the Google Sheet (Apps Script web app).
   · Offline? The record waits in a queue and is sent
     automatically when the connection is back.
   · Engineers cannot delete anything. Admin tools (Excel export,
     local cleanup) sit behind a PIN.
   ============================================================ */

/* ---------------- CONFIG – edit these ---------------- */
const CONFIG = {
  // Paste the Apps Script "Web app" URL here (ends with /exec).
  // Leave empty to run local-only (records stay "pending").
  SHEET_URL: 'https://script.google.com/macros/s/AKfycbydJRhcoxz4wGr_Ulc_9lZafnyUQSRKL1KobPop6LdnCeDAQOHx3HR1PQeo2ltEMqA5xw/exec',
  // Must match TOKEN inside google-apps-script/Code.gs
  TOKEN: 'CATE-2026',
  // PIN for the admin panel (lock icon at the bottom of the list)
  ADMIN_PIN: '2026',
  // Names shown in the "Who is on the counter?" picker
  ENGINEERS: ['Mohamed Ramadan', 'Ahmed Salah', 'Osama Zain', 'Zeyad Tarek', 'Mohamed Ibrahim', 'Mahmoud Hamdy'],
  // How often to retry pending records (ms)
  SYNC_INTERVAL_MS: 30000,
};
/* ----------------------------------------------------- */

(function(){
  'use strict';
  const STORAGE_KEY  = 'cate_exhibition_leads_v2';
  const ENGINEER_KEY = 'cate_exhibition_engineer';
  const $ = s => document.querySelector(s);
  const form = $('#leadForm');
  const rowsEl = $('#rows');
  const fields = ['name','title','company','industry','industryOther','area','areaOther','phone','email','interest','interestOther','notes'];

  /* ---------- Premium dropdown: wraps a native <select> (kept for form values) ---------- */
  const DD = new Map();
  function ddEnhance(sel){
    if(DD.has(sel)) return DD.get(sel);
    const dd = document.createElement('div'); dd.className = 'dd';
    dd.innerHTML = '<button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="dd-val"></span><span class="dd-chev"><i class="fa-solid fa-chevron-down"></i></span></button><div class="dd-menu" role="listbox"></div>';
    sel.classList.add('dd-native'); sel.tabIndex = -1;
    sel.insertAdjacentElement('afterend', dd);
    const btn = dd.firstElementChild, menu = dd.lastElementChild;
    const api = { dd, btn, menu, sel, refresh, open, close };
    function refresh(){
      const o = sel.selectedOptions[0];
      const val = btn.firstElementChild;
      if(!o || !o.value){ val.className = 'dd-val placeholder'; val.textContent = (sel.options[0] && !sel.options[0].value) ? sel.options[0].textContent : 'Select…'; }
      else { val.className = 'dd-val'; val.innerHTML = esc(o.textContent) + (o.dataset.ar ? '<span class="ar">' + esc(o.dataset.ar) + '</span>' : ''); }
    }
    function build(){
      menu.innerHTML = [...sel.options].filter(o => o.value).map(o =>
        `<div class="dd-opt${o.selected?' selected':''}${o.dataset.other?' other':''}" role="option" tabindex="-1" data-value="${esc(o.value)}" aria-selected="${o.selected}">
           <span class="dot"></span><span class="t">${esc(o.textContent)}</span>${o.dataset.ar?`<span class="ar">${esc(o.dataset.ar)}</span>`:''}<span class="ck"><i class="fa-solid fa-check"></i></span></div>`).join('');
    }
    function open(){
      if(dd.classList.contains('open')) return;
      DD.forEach(x => x !== api && x.close());
      build();
      dd.classList.add('open'); btn.setAttribute('aria-expanded','true');
      // Always open downward. Fit the menu to the space below the field; if that is
      // too little, scroll the page down (keeping the field under the sticky bar) so
      // the whole menu is visible instead of opening upward over the header.
      const GAP = 8, PAD = 12, MAXH = 300, MINH = 170;
      const sticky = [...document.querySelectorAll('.header,header')].find(e => getComputedStyle(e).position === 'sticky');
      const stickyH = sticky ? sticky.getBoundingClientRect().height : 0;
      const r = btn.getBoundingClientRect();
      const want = Math.min(MAXH, menu.scrollHeight + 2);
      let avail = window.innerHeight - r.bottom - GAP - PAD;
      if(avail < want && !dd.closest('.modal')){   // inside a fixed modal, scrolling the page would not move the field
        const canScroll = Math.max(0, r.top - stickyH - PAD);          // keep the field below the sticky header
        const by = Math.min(want - avail, canScroll);
        if(by > 0){
          const doc = document.documentElement;
          const room = doc.scrollHeight - window.innerHeight - window.scrollY; // how far the page can still scroll
          if(room < by) document.body.style.paddingBottom = (by - room + PAD) + 'px';   // make room; cleared on close
          window.scrollBy(0, by); avail += by;
        }
      }
      menu.style.maxHeight = Math.max(MINH, Math.min(MAXH, avail)) + 'px';
      const cur = menu.querySelector('.selected') || menu.firstElementChild;
      if(cur){ cur.classList.add('active'); menu.scrollTop = Math.max(0, cur.offsetTop - menu.clientHeight / 2 + cur.offsetHeight / 2); }
    }
    function close(focusBtn){
      if(!dd.classList.contains('open')) return;
      dd.classList.remove('open'); btn.setAttribute('aria-expanded','false');
      document.body.style.paddingBottom = '';
      if(focusBtn) btn.focus();
    }
    function choose(opt){
      sel.value = opt.dataset.value; refresh(); close(true);
      sel.dispatchEvent(new Event('change', { bubbles:true }));
    }
    btn.addEventListener('click', ()=> dd.classList.contains('open') ? close() : open());
    btn.addEventListener('keydown', e => {
      if(['ArrowDown','ArrowUp',' ','Enter'].includes(e.key)){ e.preventDefault(); open(); (menu.querySelector('.active') || menu.firstElementChild)?.focus(); }
    });
    menu.addEventListener('click', e => { const o = e.target.closest('.dd-opt'); if(o) choose(o); });
    menu.addEventListener('mousemove', e => { const o = e.target.closest('.dd-opt'); if(o && !o.classList.contains('active')){ menu.querySelectorAll('.active').forEach(x => x.classList.remove('active')); o.classList.add('active'); } });
    menu.addEventListener('keydown', e => {
      const opts = [...menu.children]; let i = opts.indexOf(document.activeElement);
      if(e.key === 'ArrowDown'){ e.preventDefault(); i = Math.min(opts.length-1, i+1); }
      else if(e.key === 'ArrowUp'){ e.preventDefault(); i = Math.max(0, i-1); }
      else if(e.key === 'Home'){ e.preventDefault(); i = 0; } else if(e.key === 'End'){ e.preventDefault(); i = opts.length-1; }
      else if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); if(i >= 0) choose(opts[i]); return; }
      else if(e.key === 'Escape'){ e.preventDefault(); close(true); return; }
      else if(e.key === 'Tab'){ close(); return; }
      else if(e.key.length === 1){ const k = e.key.toLowerCase(); const j = opts.findIndex((o, idx) => idx > i && o.textContent.trim().toLowerCase().startsWith(k)); i = j >= 0 ? j : opts.findIndex(o => o.textContent.trim().toLowerCase().startsWith(k)); if(i < 0) return; }
      else return;
      opts.forEach(o => o.classList.remove('active')); opts[i].classList.add('active'); opts[i].focus();
    });
    document.addEventListener('pointerdown', e => { if(!dd.contains(e.target)) close(); });
    refresh();
    DD.set(sel, api);
    return api;
  }
  const ddRefresh = sel => DD.get(sel)?.refresh();
  document.querySelectorAll('#leadForm select, #engineerSelect').forEach(ddEnhance);
  // Stored/sent as Hot / Warm / Cold (the Google Sheet works with those); shown on screen only as the letters V / I / C
  const PRIORITY = { Hot: { days:1, code:'V', label:'Follow-up in 1 day' },
                     Warm:{ days:2, code:'I', label:'Follow-up in 2 days' },
                     Cold:{ days:7, code:'C', label:'Follow-up in 7 days' } };
  const prCode = p => (PRIORITY[p] || PRIORITY.Cold).code;

  /* ---------- Storage ---------- */
  function load(){
    try{
      let d = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if(!Array.isArray(d)){
        // migrate v1 records (no sync info) if present
        const v1 = JSON.parse(localStorage.getItem('cate_exhibition_leads_v1') || '[]');
        d = Array.isArray(v1) ? v1.map(l => ({...l, engineer: l.engineer || '', sync: 'pending'})) : [];
      }
      return d;
    }catch(e){ return []; }
  }
  function persist(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(leads)); }
  let leads = load();
  let engineer = localStorage.getItem(ENGINEER_KEY) || '';

  /* ---------- Helpers ---------- */
  const pad = n => String(n).padStart(2,'0');
  function fmtDate(iso){ const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth()+1)}/${d.getFullYear()}`; }
  function fmtTime(iso){ const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  function isToday(iso){ return new Date(iso).toDateString() === new Date().toDateString(); }
  function esc(s){ return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function normPhone(p){ return String(p||'').replace(/[^\d+]/g,''); }
  const digits = p => normPhone(p).replace(/\D/g,'');
  const linked = () => /^https:\/\/script\.google\.com\/.+\/exec$/.test(CONFIG.SHEET_URL) || /^https?:\/\/localhost/.test(CONFIG.SHEET_URL);

  /* ---------- Toast ---------- */
  function toast(type, title, msg, ms = 3200){
    const wrap = $('#toasts');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const icon = type==='success' ? 'fa-check' : type==='error' ? 'fa-xmark' : type==='warn' ? 'fa-triangle-exclamation' : 'fa-circle-info';
    el.innerHTML = `<div class="ti"><i class="fa-solid ${icon}"></i></div><div><b>${esc(title)}</b><span>${esc(msg||'')}</span></div>`;
    wrap.appendChild(el);
    requestAnimationFrame(()=> el.classList.add('show'));
    setTimeout(()=>{ el.classList.remove('show'); setTimeout(()=> el.remove(), 400); }, ms);
  }

  /* ---------- Generic confirm modal ---------- */
  let modalResolve = null;
  function confirmDialog({title, text, ar, okLabel='OK', danger=false}){
    $('#modalTitle').textContent = title;
    $('#modalText').textContent = text;
    $('#modalAr').textContent = ar || '';
    $('#modalOk').textContent = okLabel;
    $('#modalOk').className = 'btn ' + (danger ? 'btn-danger-solid' : 'btn-primary');
    $('#modalIcon').className = 'mi ' + (danger ? 'danger' : 'brand');
    $('#modal').classList.add('open');
    return new Promise(res => { modalResolve = res; });
  }
  function closeModal(v){ $('#modal').classList.remove('open'); if(modalResolve){ modalResolve(v); modalResolve = null; } }
  $('#modalCancel').addEventListener('click', ()=> closeModal(false));
  $('#modalOk').addEventListener('click', ()=> closeModal(true));
  $('#modal').addEventListener('click', e => { if(e.target === e.currentTarget) closeModal(false); });
  document.addEventListener('keydown', e => {
    if(e.key !== 'Escape') return;
    if($('#modal').classList.contains('open')) closeModal(false);
    if($('#adminModal').classList.contains('open')) closeAdmin();
  });

  /* ---------- Engineer picker ---------- */
  const engModal = $('#engineerModal');
  const engSelect = $('#engineerSelect');
  const engOther = $('#engineerOther');
  function fillEngineers(){
    engSelect.innerHTML = '<option value="" disabled selected>Select your name…</option>' +
      CONFIG.ENGINEERS.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('') +
      '<option value="__other">Other…</option>';
  }
  function openEngineer(){
    fillEngineers();
    if(engineer){
      if(CONFIG.ENGINEERS.includes(engineer)) engSelect.value = engineer;
      else { engSelect.value = '__other'; engOther.value = engineer; }
    }
    engOther.parentElement.style.display = engSelect.value === '__other' ? 'block' : 'none';
    ddRefresh(engSelect);
    engModal.classList.add('open');
    setTimeout(()=> (engSelect.value === '__other' ? engOther : DD.get(engSelect).btn).focus(), 50);
  }
  engSelect.addEventListener('change', ()=>{
    const other = engSelect.value === '__other';
    engOther.parentElement.style.display = other ? 'block' : 'none';
    if(other) engOther.focus();
  });
  $('#engineerForm').addEventListener('submit', e => {
    e.preventDefault();
    const v = engSelect.value === '__other' ? engOther.value.trim() : engSelect.value;
    if(!v){ const dd = DD.get(engSelect).dd; dd.classList.add('shake'); setTimeout(()=> dd.classList.remove('shake'), 500); return; }
    engineer = v.slice(0, 60);
    localStorage.setItem(ENGINEER_KEY, engineer);
    engModal.classList.remove('open');
    renderEngineer();
    toast('success', 'Welcome, ' + engineer.split(' ')[0], 'Your name is attached to every visitor you save.');
    form.elements.name.focus();
  });
  $('#engineerChip').addEventListener('click', openEngineer);
  function renderEngineer(){ $('#engineerName').textContent = engineer || 'Not set'; }

  /* ---------- Validation ---------- */
  const validators = {
    name:    v => v.trim().length >= 2,
    company: v => v.trim().length >= 2,
    area:    v => !!v,
    areaOther: v => form.elements.area.value !== 'Other' || v.trim().length >= 2,
    industryOther: v => form.elements.industry.value !== 'Other' || v.trim().length >= 2,
    interest: v => !!v,
    interestOther: v => form.elements.interest.value !== 'Other' || v.trim().length >= 2,
    phone:   v => { const d = digits(v); return d.length >= 8 && d.length <= 15 && /^[\d\s+()-]+$/.test(v.trim()); },
    email:   v => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()),
    priority:v => !!PRIORITY[v],
  };
  const dueDate = (iso, pr) => { const d = new Date(iso); d.setDate(d.getDate() + (PRIORITY[pr]?.days ?? 7)); return d.toISOString(); };
  function setInvalid(name, bad){ form.querySelector(`[data-field="${name}"]`).classList.toggle('invalid', bad); }
  function validateField(name){
    const ok = validators[name] ? validators[name](form.elements[name].value) : true;
    setInvalid(name, !ok); return ok;
  }
  function validateAll(){
    let ok = true, first = null;
    for(const n of Object.keys(validators)){
      if(!validateField(n)){ ok = false; if(!first) first = form.elements[n]; }
    }
    if(first){
      const el = first instanceof RadioNodeList ? first[0] : first;
      el.focus(); const f = el.closest('.field'); f.classList.add('shake'); setTimeout(()=> f.classList.remove('shake'), 500);
    }
    return ok;
  }
  form.querySelectorAll('input[name="priority"]').forEach(r => r.addEventListener('change', ()=> validateField('priority')));
  fields.forEach(n => {
    const el = form.elements[n]; if(!el) return;
    el.addEventListener('input', ()=>{ if(el.closest('.field').classList.contains('invalid')) validateField(n); if(n==='phone') checkDup(); });
    el.addEventListener('change', ()=>{ if(n==='area' || n==='interest' || n==='industry'){ validateField(n); toggleOther(n); } });
    el.addEventListener('blur', ()=>{ if(el.value.trim()) validateField(n); });
  });
  // "Other" in Area / Interest reveals a free-text box
  function toggleOther(n){
    const other = n + 'Other', show = form.elements[n].value === 'Other';
    const f = form.querySelector(`[data-field="${other}"]`);
    f.hidden = !show;
    if(show) form.elements[other].focus(); else { form.elements[other].value = ''; f.classList.remove('invalid'); }
  }
  function checkDup(){
    const d = digits(form.elements.phone.value);
    $('#dupHint').classList.toggle('show', d.length >= 8 && leads.some(l => digits(l.phone) === d));
  }

  /* ---------- Save ---------- */
  form.addEventListener('submit', e => {
    e.preventDefault();
    if(!engineer){ openEngineer(); return; }
    if(!validateAll()){ toast('error','Missing information','Please complete the required fields.'); return; }
    const now = new Date();
    const lead = {
      id: now.getTime().toString(36) + '-' + Math.random().toString(36).slice(2,8),
      name: form.elements.name.value.trim(),
      title: form.elements.title.value.trim(),
      company: form.elements.company.value.trim(),
      industry: form.elements.industry.value === 'Other' ? form.elements.industryOther.value.trim() : form.elements.industry.value,
      area: form.elements.area.value === 'Other' ? form.elements.areaOther.value.trim() : form.elements.area.value,
      phone: form.elements.phone.value.trim(),
      email: form.elements.email.value.trim().toLowerCase(),
      priority: form.elements.priority.value,
      interest: form.elements.interest.value === 'Other' ? form.elements.interestOther.value.trim() : form.elements.interest.value,
      notes: form.elements.notes.value.trim(),
      engineer,
      timestamp: now.toISOString(),
      sync: 'pending', syncedAt: null, lastError: '',
    };
    leads.unshift(lead);
    persist();
    render(lead.id);
    resetForm();
    toast('success','Visitor saved', `${lead.name} · ${lead.company} · ${prCode(lead.priority)}`);
    const st = $('#statTotal'); st.classList.remove('bump'); void st.offsetWidth; st.classList.add('bump');
    syncPending();
  });

  function resetForm(){
    form.reset();
    form.elements.area.selectedIndex = 0;
    form.elements.interest.selectedIndex = 0;
    form.elements.industry.selectedIndex = 0;
    toggleOther('area'); toggleOther('interest'); toggleOther('industry');
    form.querySelectorAll('select').forEach(ddRefresh);
    form.querySelectorAll('.field.invalid').forEach(f => f.classList.remove('invalid'));
    $('#dupHint').classList.remove('show');
    form.elements.name.focus();
  }
  $('#resetBtn').addEventListener('click', resetForm);

  /* ---------- Google Sheet sync ---------- */
  let syncing = false;
  function payload(l){
    const d = new Date(l.timestamp);
    return {
      token: CONFIG.TOKEN, id: l.id, name: l.name, title: l.title, company: l.company, industry: l.industry,
      area: l.area, phone: l.phone, email: l.email, engineer: l.engineer,
      priority: l.priority || 'Cold', interest: l.interest || '', notes: l.notes || '',
      t: { y: d.getFullYear(), m: d.getMonth()+1, d: d.getDate(), hh: d.getHours(), mm: d.getMinutes() },
      iso: l.timestamp,
    };
  }
  async function pushLead(l){
    // Plain string body = "simple request" → no CORS preflight (Apps Script needs this)
    const ctrl = new AbortController();
    const timer = setTimeout(()=> ctrl.abort(), 20000);
    try{
      const res = await fetch(CONFIG.SHEET_URL, { method:'POST', body: JSON.stringify(payload(l)), redirect:'follow', signal: ctrl.signal });
      const j = await res.json();
      if(!j.ok) throw Object.assign(new Error(j.error || 'Rejected by sheet'), { rejected: true });
      return j;
    } finally { clearTimeout(timer); }
  }
  async function syncPending(manual){
    if(syncing) return;
    if(!linked()){ renderSync(); return; }
    const queue = leads.filter(l => l.sync !== 'synced').reverse(); // oldest first
    if(!queue.length || !navigator.onLine){ renderSync(); return; }
    syncing = true; renderSync();
    let sent = 0, failed = 0;
    for(const l of queue){
      try{
        await pushLead(l);
        l.sync = 'synced'; l.syncedAt = new Date().toISOString(); l.lastError = '';
        sent++;
      }catch(err){
        l.lastError = err.message || String(err);
        if(err.rejected){ l.sync = 'error'; failed++; continue; }   // server said no → keep going
        l.sync = 'pending'; break;                                   // network problem → stop, retry later
      }finally{ persist(); }
    }
    syncing = false;
    render();
    if(manual) toast(sent ? 'success' : 'warn', `${sent} sent`, failed ? `${failed} rejected – see admin panel` : (queue.length - sent - failed ? 'Some still pending (offline?)' : 'Sheet is up to date'));
  }
  setInterval(()=> syncPending(), CONFIG.SYNC_INTERVAL_MS);
  window.addEventListener('online',  ()=>{ toast('info','Back online','Sending pending visitors…'); syncPending(); });
  window.addEventListener('offline', ()=> renderSync());

  function renderSync(){
    const chip = $('#syncChip'), txt = $('#syncText'), sub = $('#syncSub');
    const pending = leads.filter(l => l.sync === 'pending').length;
    const errors  = leads.filter(l => l.sync === 'error').length;
    let cls = 'ok', t = 'All synced', s = 'Google Sheet is up to date';
    if(!linked()){ cls = 'warn'; t = 'Not linked'; s = 'Set SHEET_URL in js/app.js'; }
    else if(syncing){ cls = 'busy'; t = 'Syncing…'; s = `${pending} record(s) in queue`; }
    else if(!navigator.onLine){ cls = 'warn'; t = 'Offline'; s = pending ? `${pending} waiting to send` : 'Will reconnect automatically'; }
    else if(errors){ cls = 'err'; t = `${errors} rejected`; s = 'Check token / sheet setup'; }
    else if(pending){ cls = 'warn'; t = `${pending} pending`; s = 'Retrying automatically'; }
    chip.className = 'stat sync ' + cls;
    txt.textContent = t; sub.textContent = s;
  }
  $('#syncChip').addEventListener('click', ()=> syncPending(true));

  /* ---------- Render list ---------- */
  function filtered(){
    const q = $('#searchBox').value.trim().toLowerCase();
    if(!q) return leads;
    const qd = q.replace(/\D/g,'');
    return leads.filter(l =>
      [l.name,l.title,l.company,l.industry,l.area,l.email,l.engineer,l.priority,prCode(l.priority),l.interest,l.notes].some(v => (v||'').toLowerCase().includes(q)) ||
      (qd && digits(l.phone).includes(qd))
    );
  }
  function syncIcon(l){
    if(l.sync === 'synced') return `<span class="sy ok" title="Saved to Google Sheet ${l.syncedAt ? fmtTime(l.syncedAt) : ''}"><i class="fa-solid fa-cloud-check"></i></span>`;
    if(l.sync === 'error')  return `<span class="sy err" title="${esc(l.lastError)}"><i class="fa-solid fa-cloud-xmark"></i></span>`;
    return `<span class="sy pend" title="Waiting to send"><i class="fa-solid fa-cloud-arrow-up"></i></span>`;
  }
  function priorityPill(l){
    const p = PRIORITY[l.priority] ? l.priority : 'Cold';
    return `<span class="pr ${p.toLowerCase()}" title="${PRIORITY[p].label} · due ${fmtDate(dueDate(l.timestamp, p))}">${PRIORITY[p].code}</span>`;
  }
  function render(highlightId){
    const list = filtered();
    const total = leads.length;
    $('#statTotal').textContent = total;
    $('#statToday').textContent = leads.filter(l => isToday(l.timestamp)).length;
    $('#statLast').textContent = total ? `${leads[0].name.split(' ')[0]} · ${fmtTime(leads[0].timestamp)}` : '—';
    $('#listCount').textContent = total;
    $('#emptyState').style.display = list.length ? 'none' : 'block';
    $('#emptyState').innerHTML = total && !list.length
      ? '<i class="fa-solid fa-magnifying-glass"></i>No visitors match your search.'
      : '<i class="fa-regular fa-folder-open"></i>No visitors registered on this device yet.';
    $('#showingInfo').textContent = total ? `Showing ${list.length} of ${total}` : '';
    renderSync();

    rowsEl.innerHTML = list.map(l => `
      <tr data-id="${l.id}" class="${l.id===highlightId?'new':''}">
        <td class="mono" style="color:var(--muted)">${total - leads.indexOf(l)}</td>
        <td><div class="name">${esc(l.name)}</div>${l.title?`<div class="sub">${esc(l.title)}</div>`:''}</td>
        <td>${esc(l.company)}${l.industry?`<div class="sub">${esc(l.industry)}</div>`:''}</td>
        <td>${priorityPill(l)}</td>
        <td><span class="pill">${esc(l.area)}</span></td>
        <td class="mono"><a href="tel:${esc(normPhone(l.phone))}">${esc(l.phone)}</a>${l.email?`<div class="sub"><a href="mailto:${esc(l.email)}">${esc(l.email)}</a></div>`:''}</td>
        <td>${l.interest?`<div><span class="interest">${esc(l.interest)}</span></div>`:''}${l.notes?`<div class="note" title="${esc(l.notes)}">${esc(l.notes)}</div>`:(l.interest?'':'<span class="sub">—</span>')}</td>
        <td class="mono">${fmtDate(l.timestamp)}<div class="sub">${fmtTime(l.timestamp)} · ${esc(l.engineer||'')}</div></td>
        <td style="text-align:center">${syncIcon(l)}</td>
      </tr>`).join('');
  }
  $('#searchBox').addEventListener('input', ()=> render());

  /* ---------- Admin panel (PIN) ---------- */
  const adminModal = $('#adminModal');
  function closeAdmin(){ adminModal.classList.remove('open'); $('#adminPin').value=''; $('#adminLocked').style.display='block'; $('#adminTools').style.display='none'; }
  $('#adminBtn').addEventListener('click', ()=>{ adminModal.classList.add('open'); setTimeout(()=> $('#adminPin').focus(), 50); });
  $('#adminClose').addEventListener('click', closeAdmin);
  adminModal.addEventListener('click', e => { if(e.target === e.currentTarget) closeAdmin(); });
  $('#adminPinForm').addEventListener('submit', e => {
    e.preventDefault();
    if($('#adminPin').value !== String(CONFIG.ADMIN_PIN)){
      $('#adminPin').value=''; $('#adminPin').classList.add('shake'); setTimeout(()=> $('#adminPin').classList.remove('shake'), 500);
      toast('error','Wrong PIN',''); return;
    }
    $('#adminLocked').style.display='none'; $('#adminTools').style.display='block';
    renderAdmin();
  });
  function renderAdmin(){
    const synced = leads.filter(l => l.sync==='synced').length;
    const pending = leads.filter(l => l.sync!=='synced').length;
    $('#adminInfo').innerHTML =
      `<div><b>${leads.length}</b> on this device · <b>${synced}</b> in Sheet · <b>${pending}</b> pending</div>
       <div class="sub">${linked() ? 'Sheet: linked' : 'Sheet: <span style="color:#B45309">not linked (edit CONFIG.SHEET_URL)</span>'} · Engineer: ${esc(engineer||'—')}</div>`;
    $('#adminClearBtn').disabled = !synced;
  }
  $('#adminSyncBtn').addEventListener('click', ()=> syncPending(true));
  $('#adminTestBtn').addEventListener('click', async ()=>{
    if(!linked()){ toast('warn','Not linked','Paste the Apps Script URL in js/app.js'); return; }
    try{
      const r = await fetch(CONFIG.SHEET_URL + '?api=1', { redirect:'follow' }); const j = await r.json();
      toast(j.ok && j.ready ? 'success' : 'warn', j.ok ? 'Connected' : 'Unexpected reply', j.ready ? `${j.leads} lead(s) in the Sheet` : 'Run setup() in Apps Script first');
    }catch(err){ toast('error','Cannot reach the Sheet', err.message); }
  });
  $('#adminEngineerBtn').addEventListener('click', ()=>{ closeAdmin(); openEngineer(); });
  $('#adminExportBtn').addEventListener('click', exportExcel);
  $('#adminClearBtn').addEventListener('click', async ()=>{
    const synced = leads.filter(l => l.sync==='synced').length;
    if(!synced) return;
    const ok = await confirmDialog({
      title:'Remove synced records from this device?',
      text:`${synced} record(s) already saved in the Google Sheet will be removed from this device only. Pending records are kept.`,
      ar:'السجلات المتزامنة محفوظة في الشيت، هيتم مسحها من الجهاز بس',
      okLabel:'Remove local copies', danger:true
    });
    if(!ok) return;
    leads = leads.filter(l => l.sync !== 'synced'); persist(); render(); renderAdmin();
    toast('info','Local copies removed', `${synced} record(s)`);
  });

  /* ---------- Excel export (admin) ---------- */
  function exportRows(){
    return [...leads].reverse().map((l,i) => ({
      '#': i+1, 'Date': fmtDate(l.timestamp), 'Time': fmtTime(l.timestamp),
      'Customer Name': l.name, 'Title': l.title, 'Company': l.company, 'Industry': l.industry,
      'Area': l.area, 'Priority': l.priority || 'Cold', 'Phone No.': l.phone, 'Email': l.email,
      'Interest': l.interest || '', 'Notes': l.notes || '', 'Engineer': l.engineer, 'Follow-up Due': fmtDate(dueDate(l.timestamp, l.priority)),
      'Sheet Status': l.sync === 'synced' ? 'Synced' : l.sync === 'error' ? 'Rejected' : 'Pending',
    }));
  }
  function fileStamp(){ const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }
  function exportExcel(){
    if(!leads.length){ toast('error','Nothing to export','No records on this device.'); return; }
    const rows = exportRows();
    if(typeof XLSX === 'undefined'){
      const head = Object.keys(rows[0]);
      const csv = [head.join(','), ...rows.map(r => head.map(h => `"${String(r[h]??'').replace(/"/g,'""')}"`).join(','))].join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿'+csv], {type:'text/csv;charset=utf-8'}));
      a.download = `CATE-Exhibition-Leads-${fileStamp()}.csv`; a.click();
      toast('info','Exported as CSV','Excel library offline – CSV opens in Excel too.'); return;
    }
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{wch:5},{wch:12},{wch:8},{wch:26},{wch:24},{wch:28},{wch:22},{wch:18},{wch:10},{wch:16},{wch:30},{wch:40},{wch:18},{wch:14},{wch:14}];
    ws['!autofilter'] = { ref: ws['!ref'] };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Exhibition Leads');
    wb.Props = { Title:'CATE Exhibition Leads', Author:'CATE – Compressed Air Technology Egypt', CreatedDate:new Date() };
    XLSX.writeFile(wb, `CATE-Exhibition-Leads-${fileStamp()}.xlsx`);
    toast('success','Excel file downloaded', `${rows.length} record(s) exported.`);
  }

  /* ---------- Keyboard: Ctrl/Cmd + Enter saves ---------- */
  document.addEventListener('keydown', e => {
    if((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !engModal.classList.contains('open') && !adminModal.classList.contains('open')){ e.preventDefault(); form.requestSubmit(); }
  });

  /* ---------- Init ---------- */
  $('#year').textContent = new Date().getFullYear();
  renderEngineer();
  render();
  if(!engineer) openEngineer(); else form.elements.name.focus();
  syncPending();
})();
