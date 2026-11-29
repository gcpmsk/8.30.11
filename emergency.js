/* =====================================================================
   🚨 EMERGENCY WALA — Live Stock + Storage Hall (खाली बोरा / Pouch / काम की तारीख़) + Settings
   ---------------------------------------------------------------------
   • sg_em_cfg  — settings (limit, 2 owner number, "1 qty = कितने किलो" table)
   • sg_em_hall  — Storage Hall की Fill entry (खाली बोरा / Pouch roll / माल का शुरुआती stock)
   • sg_em_tasks — Storage Hall के काम (बोरा / चक्की / कुटकी / कोई भी) + तारीख़
   • माल आवत: Notebook के "माल आवत खाते" से अपने आप (गेहूँ, चना दाल, Wheat Roast, जीरा)
   Live stock PostgreSQL में गिना जाता है (em_stock): आवत − हर Atta Receipt की कटौती.
   Low-stock alert (WhatsApp + AI call) n8n के cw_tick() से जाता है.
   ===================================================================== */
'use strict';
const EM_CFG = 'sg_em_cfg', EM_HALL = 'sg_em_hall', EM_TASK = 'sg_em_tasks';
const EM = { tab: 'stock', stock: null, err: '' };
const EM_TT = { bora: ['🧵', 'बोरा'], chakki: ['⚙️', 'चक्की'], kutaki: ['🔨', 'कुटकी'], other: ['📌', 'काम'] };
const EM_DEF = { jute: 0.7, bagKg: 50, nb: true, repeatH: 24, owners: ['', ''], from: '', waTemplate: '', waLang: 'hi',
  mats: [{ k: 'wheat', n: 'गेहूँ', unit: 'kg', limit: 200 }, { k: 'chana', n: 'चना दाल', unit: 'kg', limit: 0 }, { k: 'wroast', n: 'Wheat Roast', unit: 'kg', limit: 0 }, { k: 'jira', n: 'जीरा', unit: 'kg', limit: 0 }],
  emp: [{ k: 'jute', n: 'खाली सूती बोरा (Wheat जूट)', unit: 'pcs', limit: 0 }, { k: 'plastic', n: 'खाली Plastic बोरा (Wheat Plastic)', unit: 'pcs', limit: 0 },
    { k: 'pouch5', n: '5kg Pouch रोलिंग पैकेट बंडल', unit: 'pcs', limit: 0 }, { k: 'pouch10', n: '10kg Pouch रोलिंग पैकेट बंडल', unit: 'pcs', limit: 0 },
    { k: 'thaila5', n: '5kg आटा थैला', unit: 'pcs', limit: 0 }, { k: 'thaila10', n: '10kg आटा थैला', unit: 'pcs', limit: 0 },
    { k: 'a18', n: '18kg आटा खाली बोरा', unit: 'pcs', limit: 0 }, { k: 'a23', n: '23kg आटा खाली बोरा', unit: 'pcs', limit: 0 }, { k: 'a48', n: '48kg आटा खाली बोरा', unit: 'pcs', limit: 0 },
    { k: 'chokar', n: 'चोकर खाली बोरा', unit: 'pcs', limit: 0 }],
  ded: { 'Atta Gold': { m: 'wheat', kg: 50 }, 'Atta 50kg': { m: 'wheat', kg: 50 }, 'Atta 47kg': { m: 'wheat', kg: 47 }, 'Atta 18kg': { m: 'wheat', kg: 18 }, 'Atta 10kg': { m: 'wheat', kg: 10 }, 'Atta 5kg': { m: 'wheat', kg: 5 }, 'Chokar (30kg)': { m: 'wheat', kg: 30 } },
  use: [{ item: 'Atta Gold', m: 'a23', qpu: 1 }, { item: 'Atta 47kg', m: 'a48', qpu: 1 }, { item: 'Atta 50kg', m: 'a48', qpu: 1 }, { item: 'Atta 18kg', m: 'a18', qpu: 1 },
    { item: 'Atta 10kg', m: 'pouch10', qpu: 100 }, { item: 'Atta 5kg', m: 'pouch5', qpu: 100 }, { item: 'Chokar (30kg)', m: 'chokar', qpu: 1 }],
  recipe: { Sattu: { chana: 0.6, wroast: 0.4, jira: 0 }, Besan: { chana: 1 } } };
const emE = s => (typeof esc === 'function' ? esc(s) : String(s ?? ''));
const emN = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const emF = n => (Math.round(emN(n) * 10) / 10).toLocaleString('en-IN');
function emMrg(def, sv) { const o = (sv || []).filter(x => x.k !== 'pbag'); def.forEach(d => { if (!o.some(x => x.k === d.k)) o.push(d); }); return o; }
function emCfg() { let c = {}; try { c = JSON.parse(localStorage.getItem(EM_CFG) || '{}') || {}; } catch (e) {} const d = JSON.parse(JSON.stringify(EM_DEF)), r = Object.assign(d, c);
  r.mats = emMrg(EM_DEF.mats, c.mats); r.emp = emMrg(EM_DEF.emp, c.emp); return r; }
const emToday = () => (typeof todayStr === 'function' ? todayStr() : DATE);
const emDV = d => { const p = String(d || '').split('-'); return p.length === 3 ? p[2] + p[1] + p[0] : ''; };
function emArr(k) { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function emSet(k, v) { localStorage.setItem(k, JSON.stringify(v)); try { window.sgSync && window.sgSync.push(); } catch (e) {} }
const emId = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function emOpen() { emRender(); emLoad(); }
window.emOpen = emOpen;
async function emLoad() {
  try { if (typeof cwFlush === 'function') await cwFlush(); EM.stock = await cwApi({ view: 'stock' }); EM.err = ''; } catch (e) { EM.err = e.message || String(e); }
  if (EM.tab === 'stock') emPane();
}
function emRender() {
  const el = document.getElementById('em-body'); if (!el) return;
  const tabs = [['stock', '📦 Live Stock'], ['hall', '🏬 Storage Hall'], ['set', '⚙️ Settings']];
  el.innerHTML = `<div class="cw-head"><button class="back-btn" data-go="home">← Home</button>
      <div class="cw-title">🚨 EMERGENCY WALA<small>Live Stock · Storage Hall · Low-Stock Alert</small></div><button class="cw-go grey sm" id="em-ref">↻ Refresh</button></div>
    <div class="cw-tabs">${tabs.map(t => `<button class="cw-tab ${EM.tab === t[0] ? 'on' : ''}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div><div id="em-pane"></div>`;
  el.querySelectorAll('.cw-tab').forEach(b => b.addEventListener('click', () => { EM.tab = b.dataset.t; emRender(); if (EM.tab === 'stock') emLoad(); }));
  el.querySelector('#em-ref').addEventListener('click', () => { toast('↻'); emLoad(); });
  emPane();
}
function emPane() { const el = document.getElementById('em-pane'); if (!el) return; ({ stock: emStock, hall: emHall, set: emSettings })[EM.tab](el); }

/* ---------- 📦 Live Stock ---------- */
function emCard(m, s) {
  const kg = m.unit === 'kg', cur = kg ? emN(m.bora) : emN(m.bal), u = kg ? 'बोरा' : 'पीस', neg = emN(m.bal) < 0;
  const pct = m.limit > 0 ? Math.max(3, Math.min(100, Math.max(0, cur) / (m.limit * 3) * 100)) : 100;
  return `<div class="em-mat ${m.low ? 'low' : ''}"><h5>${emE(m.n)}${m.low ? '<span class="em-low">LOW STOCK</span>' : ''}</h5>
    <div class="big" ${neg ? 'style="color:#dc2626"' : ''}>${emF(cur)}<small>${u}</small></div>${kg ? `<div class="sub">= <b>${emF(m.bal)} kg</b> (1 बोरा = ${emF(m.bagKg)} kg)</div>` : ''}
    <div class="sub">आवत/Fill ${emF(m.in)} − निकासी ${emF(m.out)}${m.auto > 0 ? ` <small>(बिक्री/रसीद से auto)</small>` : ''}</div>
    <div class="sub">📋 Order चाहिए: <b>${emF(kg ? m.pend / emN(m.bagKg || 1) : m.pend)} ${u}</b>${kg ? ` <small>(${emF(m.pend)} kg)</small>` : ''}
      ${m.need > 0 ? `· <b style="color:#dc2626">और चाहिए ${emF(kg ? m.need / emN(m.bagKg || 1) : m.need)} ${u}</b>` : ''}</div>
    <div class="sub">🚦 Limit: ${m.limit > 0 ? `<b>${emF(m.limit)} ${u}</b>` : '<i>set नहीं</i>'}</div>
    <div class="em-meter"><i style="width:${pct}%"></i></div></div>`;
}
function emTaskRows(limit) {
  const t = emArr(EM_TASK).filter(x => !x.done).sort((a, b) => emDV(a.date).localeCompare(emDV(b.date))), td = emDV(emToday());
  return t.slice(0, limit || 99).map(x => { const tt = EM_TT[x.type] || EM_TT.other, d = emDV(x.date), cl = d < td ? 'late' : d === td ? 'today' : '';
    return `<div class="em-e em-task ${cl}"><b>${tt[0]} ${emE(x.type === 'other' ? (x.title || 'काम') : tt[1] + (x.title ? ' — ' + x.title : ''))}</b><small>📅 ${emE(x.date)} ${d < td ? '(देर हो गई)' : d === td ? '(आज)' : ''}</small>${x.note ? `<span>${emE(x.note)}</span>` : ''}</div>`; }).join('');
}
function emStock(el) {
  const s = EM.stock, c = emCfg();
  if (!s) { el.innerHTML = `<div class="tvempty">${EM.err ? '⚠️ ' + emE(EM.err) : 'Stock गिना जा रहा है…'}</div>`; return; }
  const own = (c.owners || []).filter(x => String(x || '').replace(/\D/g, '').length >= 10).length, M = s.mats || [];
  const raw = M.filter(m => m.g !== 'e'), emp = M.filter(m => m.g === 'e');
  const tasks = emTaskRows(8);
  el.innerHTML = `${!c.from ? '<div class="cw-warn" style="margin-bottom:10px">⚠️ पहले ⚙️ Settings में <b>Stock कब से गिनना है</b> (तारीख़) भरें और 🏬 Storage Hall में आज का गिना हुआ stock Fill करें — वरना पुरानी सारी रसीदें घट जाएँगी.</div>' : ''}
    ${own < 2 ? '<div class="cw-warn" style="margin-bottom:10px">⚠️ ⚙️ Settings में दोनों Owner नंबर भरें — तभी Low-Stock alert जाएगा.</div>' : ''}
    <div class="cw-card"><h4>📊 आज <small>${emE(s.at || '')}</small></h4><div class="cw-pf">
      <div>आज रसीद कटी<b>${emE(String(s.rc.n))}</b></div><div>आज गेहूँ का माल निकला<b>${emF(s.rc.kg)} kg</b></div>
      <div>Pending order<b>${emE(String(s.pend.n))}</b></div><div>Pending के लिए गेहूँ चाहिए<b>${emF(s.pend.kg)} kg</b></div>
      <div>अब तक गेहूँ ख़र्च<b>${emF(s.wheatBags)} बोरा</b></div><div>Wheat में Plastic बोरा<b>${emF(s.plasticShare)}%</b> <small>बाक़ी सूती</small></div></div></div>
    <h4 class="em-h">🌾 माल (गेहूँ · दाल · Roast)</h4><div class="em-grid">${raw.map(m => emCard(m, s)).join('')}</div>
    <h4 class="em-h">🧺 खाली बोरा · Pouch रोलिंग पैकेट <small>(Storage Hall)</small></h4><div class="em-grid">${emp.map(m => emCard(m, s)).join('')}</div>
    <div class="cw-card"><h4>📅 आने वाले काम <small>बोरा · चक्की · कुटकी — 🏬 Storage Hall से जोड़ें</small></h4>${tasks || '<div class="tvempty">— कोई काम set नहीं —</div>'}</div>
    ${(s.unmapped || []).length ? `<div class="cw-warn" style="margin-bottom:10px">⚠️ इन रसीद item की Settings में कोई कटौती नहीं है, इसलिए stock से नहीं घट रहे: <b>${s.unmapped.map(emE).join(', ')}</b></div>` : ''}
    <div class="cw-card"><h4>🔔 पिछले Alert</h4>${(s.alerts || []).length ? s.alerts.map(a => `<div class="em-e"><small>${emE(a.t)}</small><span>${emE(a.body)}</span></div>`).join('') : '<div class="tvempty">— अभी तक कोई alert नहीं गया —</div>'}</div>`;
}

/* ---------- 🏬 Storage Hall — Fill + काम ---------- */
function emHall(el) {
  const c = emCfg(), hall = emArr(EM_HALL).slice().reverse(), S = EM.stock, bal = {};
  ((S && S.mats) || []).forEach(m => { bal[m.k] = m; });
  const row = (m, kg) => `<div class="em-fr"><span>${emE(m.n)}<small>${bal[m.k] ? ' · अभी ' + emF(bal[m.k].bal) + (kg ? ' kg' : ' पीस') : ''}</small></span>
      <input type="number" inputmode="decimal" step="any" data-fk="${emE(m.k)}" placeholder="${kg ? 'kg' : 'पीस'}"><i>${kg ? 'kg' : 'पीस'}</i></div>`;
  const nm = k => (c.mats.concat(c.emp).find(x => x.k === k) || { n: k }).n;
  el.innerHTML = `<div class="cw-card"><h4>🏬 Storage Hall — खाली बोरा · Pouch · माल Fill <small>जितना available है भरें; ख़र्च अपने आप घटता है</small></h4>
      <div class="cw-form"><label>Fill का तरीक़ा<select id="eh-mode"><option value="add">➕ और जोड़ें (नया माल आया)</option><option value="set">🔢 आज की गिनती = इतना है (ठीक कर दो)</option><option value="out">➖ घटाएँ</option></select></label>
        <label>तारीख़<input type="date" id="eh-date" value="${(() => { const p = emToday().split('-'); return p.length === 3 ? `${p[2]}-${p[1]}-${p[0]}` : ''; })()}"></label></div>
      <h5 class="em-h2">🧺 खाली बोरा / Pouch रोलिंग पैकेट बंडल</h5><div class="em-fgrid">${c.emp.map(m => row(m, false)).join('')}</div>
      <h5 class="em-h2">🌾 माल (kg में)</h5><div class="em-fgrid">${c.mats.map(m => row(m, true)).join('')}</div>
      <div class="cw-hint" style="margin:8px 0">ℹ️ गेहूँ / चना दाल / Wheat Roast / जीरा की <b>आवत Notebook के माल आवत खाते से अपने आप</b> आती है — यहाँ सिर्फ़ शुरुआती stock भरें. खाली सूती / Plastic बोरा गेहूँ ख़र्च होते ही अपने आप बढ़ता है (बाहर से आए खाली बोरे यहाँ जोड़ें).</div>
      <div class="cw-bar"><input id="eh-note" placeholder="नोट (optional)" style="flex:1;min-width:140px;padding:8px;border:1.5px solid #dbe3ee;border-radius:8px"><button class="cw-go" id="eh-fill">✅ Fill करें</button></div></div>
    <div class="cw-card"><h4>📅 काम जोड़ें <small>बोरा · चक्की · कुटकी या कुछ भी — तारीख़ के साथ Live Stock में दिखेगा</small></h4><div class="cw-form">
      <label>काम<select id="et-type"><option value="bora">🧵 बोरा</option><option value="chakki">⚙️ चक्की</option><option value="kutaki">🔨 कुटकी</option><option value="other">📌 दूसरा काम</option></select></label>
      <label>तारीख़<input type="date" id="et-date"></label><label>काम का नाम / किसका<input id="et-title" placeholder="जैसे: चक्की पत्थर बदलना"></label><label class="w">नोट<input id="et-note"></label></div>
      <div class="cw-bar"><button class="cw-go" id="et-add">➕ काम जोड़ें</button></div>
      <div id="et-list">${emTaskList()}</div></div>
    <div class="cw-card"><h4>📒 Fill की entry <small>${hall.length}</small></h4>${hall.slice(0, 120).map(e => `<div class="em-e ${e.cut ? 'cut' : ''} ${e.dir === 'out' ? 'out' : ''}"><small>${emE(e.date)} ${emE(e.ts || '')}</small><b>${emE(nm(e.mat))}</b>
      <span>${e.note ? emE(e.note) : ''}</span><span class="q">${e.dir === 'out' ? '−' : '+'}${emF(e.qty)}</span><button data-cut="${emE(e.id)}">${e.cut ? '↩ वापस' : '✂ Cut'}</button></div>`).join('') || '<div class="tvempty">— कोई entry नहीं —</div>'}</div>`;
  const g = s => el.querySelector(s), iso2 = v => { const f = String(v || '').split('-'); return f.length === 3 ? `${f[2]}-${f[1]}-${f[0]}` : emToday(); };
  g('#eh-fill').addEventListener('click', () => {
    const mode = g('#eh-mode').value, a = emArr(EM_HALL), dt = iso2(g('#eh-date').value), ins = [...el.querySelectorAll('[data-fk]')].filter(i => i.value !== '');
    let n = 0;
    ins.forEach(i => { const k = i.dataset.fk, v = emN(i.value); let q = v, dir = mode === 'out' ? 'out' : 'in';
      if (mode === 'set') { const cur = bal[k] ? emN(bal[k].bal) : 0; q = v - cur; dir = q < 0 ? 'out' : 'in'; q = Math.abs(q); if (q === 0) return; } else if (!(v > 0)) return;
      a.push({ id: emId(), date: dt, ts: nowTS(), mat: k, dir, qty: Math.round(q * 100) / 100, note: g('#eh-note').value.trim() + (mode === 'set' ? ' (गिनती ठीक)' : '') }); n++; });
    if (!n) { toast('कम से कम एक संख्या भरें'); return; }
    emSet(EM_HALL, a); toast('✔ ' + n + ' Fill हो गया'); emLoad().then(() => { if (EM.tab === 'hall') emPane(); }); emPane();
  });
  g('#et-add').addEventListener('click', () => {
    const ty = g('#et-type').value, d = g('#et-date').value, ti = g('#et-title').value.trim();
    if (!d) { toast('तारीख़ चुनें'); return; } if (ty === 'other' && !ti) { toast('काम का नाम लिखें'); return; }
    const a = emArr(EM_TASK); a.push({ id: emId(), type: ty, date: iso2(d), title: ti, note: g('#et-note').value.trim(), done: false, ts: nowTS() }); emSet(EM_TASK, a); toast('✔ काम जुड़ गया'); emPane();
  });
  el.querySelectorAll('[data-cut]').forEach(b => b.addEventListener('click', () => { const a = emArr(EM_HALL), e = a.find(x => x.id === b.dataset.cut); if (e) { e.cut = !e.cut; emSet(EM_HALL, a); emLoad(); emPane(); } }));
  el.querySelectorAll('[data-td]').forEach(b => b.addEventListener('click', () => { const a = emArr(EM_TASK), e = a.find(x => x.id === b.dataset.td); if (e) { if (b.dataset.act === 'rm') a.splice(a.indexOf(e), 1); else e.done = !e.done; emSet(EM_TASK, a); emPane(); } }));
}
function emTaskList() {
  const all = emArr(EM_TASK).sort((a, b) => emDV(a.date).localeCompare(emDV(b.date))), td = emDV(emToday());
  return all.map(x => { const tt = EM_TT[x.type] || EM_TT.other, d = emDV(x.date), cl = x.done ? 'cut' : d < td ? 'late' : d === td ? 'today' : '';
    return `<div class="em-e em-task ${cl}"><b>${tt[0]} ${emE(x.type === 'other' ? (x.title || 'काम') : tt[1] + (x.title ? ' — ' + x.title : ''))}</b><small>📅 ${emE(x.date)}</small>${x.note ? `<span>${emE(x.note)}</span>` : ''}
      <button data-td="${emE(x.id)}">${x.done ? '↩ वापस' : '✔ हो गया'}</button><button data-td="${emE(x.id)}" data-act="rm">🗑</button></div>`; }).join('') || '<div class="tvempty" style="margin-top:8px">— कोई काम नहीं —</div>';
}

/* ---------- ⚙️ Settings ---------- */
function emSettings(el) {
  const c = emCfg(), iso = /^(\d{2})-(\d{2})-(\d{4})$/.exec(c.from || '');
  const sel = (list, v) => list.map(m => `<option value="${emE(m.k)}" ${m.k === v ? 'selected' : ''}>${emE(m.n)}</option>`).join('');
  const dedRow = (k, d) => `<tr><td><input class="dn" value="${emE(k)}" placeholder="रसीद वाला पूरा नाम"></td><td><select class="dm">${sel(c.mats, d.m)}</select></td><td><input class="dk" type="number" step="any" value="${emE(String(d.kg ?? ''))}"></td></tr>`;
  const useRow = u => `<tr><td><input class="un" value="${emE(u.item)}" placeholder="रसीद वाला नाम"></td><td><select class="um">${sel(c.emp, u.m)}</select></td><td><input class="uq" type="number" step="any" value="${emE(String(u.qpu ?? 1))}"></td></tr>`;
  const rc = c.recipe || {}, rv = (cl, k) => emE(String((rc[cl] || {})[k] ?? ''));
  el.innerHTML = `<div class="cw-card"><h4>🔔 Low-Stock Alert <small>limit छूते ही दोनों Owner को WhatsApp + AI कॉल</small></h4><div class="cw-form">
      <label>Owner नंबर 1<input type="tel" id="es-o1" value="${emE(c.owners[0] || '')}" placeholder="10 अंक"></label><label>Owner नंबर 2<input type="tel" id="es-o2" value="${emE(c.owners[1] || '')}" placeholder="10 अंक"></label>
      <label>stock कम ही रहे तो दोबारा alert (घंटे)<input type="number" id="es-rep" value="${emE(String(c.repeatH))}"></label>
      <label>WhatsApp Template नाम <small style="font-weight:500">(ख़ाली = सादा text)</small><input id="es-tpl" value="${emE(c.waTemplate || '')}" placeholder="जैसे stock_alert"></label></div></div>
    <div class="cw-card"><h4>📦 Stock की गिनती</h4><div class="cw-form">
      <label>Stock कब से गिनना है<input type="date" id="es-from" value="${iso ? `${iso[3]}-${iso[2]}-${iso[1]}` : ''}"></label>
      <label>1 बोरा = कितने किलो (गेहूँ/दाल)<input type="number" id="es-bag" value="${emE(String(c.bagKg))}"></label>
      <label>सूती बोरा कटौती (kg प्रति बोरा) <small style="font-weight:500">सिर्फ़ सूती बोरे पर; Plastic बोरे पर नहीं</small><input type="number" step="any" id="es-jute" value="${emE(String(c.jute))}"></label>
      <label>Notebook का माल आवत अपने आप जोड़ें<select id="es-nb"><option value="1" ${c.nb ? 'selected' : ''}>हाँ</option><option value="0" ${c.nb ? '' : 'selected'}>नहीं</option></select></label></div>
      <h5 class="em-h2">🌾 माल — Alert limit <small>(बोरा में)</small></h5>
      <table class="em-tbl" id="es-mats"><tr><th>माल</th><th>इकाई</th><th>1 बोरा = kg</th><th>Alert limit</th></tr>${c.mats.map(m => `<tr data-k="${emE(m.k)}"><td><input class="mn" value="${emE(m.n)}"></td><td><select class="mu"><option value="kg" ${m.unit === 'kg' ? 'selected' : ''}>kg</option><option value="pcs" ${m.unit === 'pcs' ? 'selected' : ''}>पीस</option></select></td><td><input class="mb" type="number" step="any" value="${emE(String(m.bagKg || ''))}" placeholder="${emE(String(c.bagKg))}"></td><td><input class="ml" type="number" value="${emE(String(m.limit || ''))}" placeholder="0 = alert नहीं"></td></tr>`).join('')}</table>
      <div class="cw-bar"><button class="cw-go grey sm" id="es-addm">➕ नया माल</button></div>
      <h5 class="em-h2">🧺 खाली बोरा / Pouch — Alert limit <small>(पीस / बंडल)</small></h5>
      <table class="em-tbl" id="es-emp"><tr><th>नाम</th><th>Alert limit</th></tr>${c.emp.map(m => `<tr data-k="${emE(m.k)}"><td><input class="mn" value="${emE(m.n)}"></td><td><input class="ml" type="number" value="${emE(String(m.limit || ''))}" placeholder="0 = alert नहीं"></td></tr>`).join('')}</table></div>
    <div class="cw-card"><h4>🧾 रसीद / बिक्री कटते ही — गेहूँ कितना घटे <small>रसीद की 1 qty पर गेहूँ कितने kg (Notebook की रोकड़ + नगदी बिक्री पर भी यही लगेगा)</small></h4>
      <table class="em-tbl" id="es-ded"><tr><th>रसीद का Item</th><th>कौन सा माल घटे</th><th>1 qty = kg</th></tr>${Object.keys(c.ded).map(k => dedRow(k, c.ded[k])).join('')}</table>
      <div class="cw-bar"><button class="cw-go grey sm" id="es-addd">➕ Item जोड़ें</button></div></div>
    <div class="cw-card"><h4>🧵 खाली बोरा / Pouch कैसे ख़त्म हो <small>रसीद का 1 qty कटने पर कौन सा खाली बोरा / Pouch roll घटे</small></h4>
      <table class="em-tbl" id="es-use"><tr><th>रसीद का Item</th><th>कौन सा बोरा / Roll घटे</th><th>कितने qty में 1 बोरा / 1 roll ख़त्म</th></tr>${c.use.map(useRow).join('')}</table>
      <div class="cw-hint" style="margin:6px 0">जैसे 5kg / 10kg: एक रोल में कितने packet बनते हैं वह भरें (जैसे 100 → 100 packet की रसीद कटते ही 1 roll कम). 18/23/48kg बोरा या चोकर: 1 = हर बोरे पर 1 खाली बोरा कम.</div>
      <div class="cw-bar"><button class="cw-go grey sm" id="es-addu">➕ Item जोड़ें</button></div></div>
    <div class="cw-card"><h4>🔥 सत्तू / बेसन बनाने में कच्चा माल <small>1 kg तैयार माल में कितना कच्चा माल (kg) लगता है — बिक्री पर अपने आप घटेगा</small></h4>
      <table class="em-tbl" id="es-rec"><tr><th>तैयार माल (1 kg)</th><th>चना दाल kg</th><th>Wheat Roast kg</th><th>जीरा kg</th></tr>
        <tr data-c="Sattu"><td><b>सत्तू</b></td><td><input class="r-chana" type="number" step="any" value="${rv('Sattu', 'chana')}"></td><td><input class="r-wroast" type="number" step="any" value="${rv('Sattu', 'wroast')}"></td><td><input class="r-jira" type="number" step="any" value="${rv('Sattu', 'jira')}"></td></tr>
        <tr data-c="Besan"><td><b>बेसन</b></td><td><input class="r-chana" type="number" step="any" value="${rv('Besan', 'chana')}"></td><td><input class="r-wroast" type="number" step="any" value="${rv('Besan', 'wroast')}"></td><td><input class="r-jira" type="number" step="any" value="${rv('Besan', 'jira')}"></td></tr></table>
      <div class="cw-bar"><button class="cw-go" id="es-save">💾 Settings Save</button></div></div>`;
  el.querySelector('#es-addm').addEventListener('click', () => el.querySelector('#es-mats').insertAdjacentHTML('beforeend', `<tr data-k="m${Date.now().toString(36)}"><td><input class="mn" placeholder="नाम"></td><td><select class="mu"><option value="kg">kg</option><option value="pcs">पीस</option></select></td><td><input class="mb" type="number"></td><td><input class="ml" type="number"></td></tr>`));
  el.querySelector('#es-addd').addEventListener('click', () => el.querySelector('#es-ded').insertAdjacentHTML('beforeend', dedRow('', { m: 'wheat', kg: '' })));
  el.querySelector('#es-addu').addEventListener('click', () => el.querySelector('#es-use').insertAdjacentHTML('beforeend', useRow({ item: '', m: c.emp[0] && c.emp[0].k, qpu: 1 })));
  el.querySelector('#es-save').addEventListener('click', () => {
    const v = id => el.querySelector(id).value.trim(), f = v('#es-from').split('-'), n = {};
    n.owners = [v('#es-o1'), v('#es-o2')]; n.repeatH = emN(v('#es-rep')) || 24; n.waTemplate = v('#es-tpl'); n.waLang = c.waLang || 'hi';
    n.from = f.length === 3 ? `${f[2]}-${f[1]}-${f[0]}` : ''; n.bagKg = emN(v('#es-bag')) || 50; n.jute = emN(v('#es-jute')); n.nb = v('#es-nb') === '1';
    n.mats = [...el.querySelectorAll('#es-mats tr[data-k]')].map(r => { const o = { k: r.dataset.k, n: r.querySelector('.mn').value.trim(), unit: r.querySelector('.mu').value, limit: emN(r.querySelector('.ml').value) }; const b = emN(r.querySelector('.mb').value); if (b > 0) o.bagKg = b; return o; }).filter(m => m.n);
    n.emp = [...el.querySelectorAll('#es-emp tr[data-k]')].map(r => ({ k: r.dataset.k, n: r.querySelector('.mn').value.trim(), unit: 'pcs', limit: emN(r.querySelector('.ml').value) })).filter(m => m.n);
    n.ded = {}; el.querySelectorAll('#es-ded tr').forEach(r => { const a = r.querySelector('.dn'); if (!a) return; const nm = a.value.trim(), kg = emN(r.querySelector('.dk').value); if (nm && kg > 0) n.ded[nm] = { m: r.querySelector('.dm').value, kg }; });
    n.use = []; el.querySelectorAll('#es-use tr').forEach(r => { const a = r.querySelector('.un'); if (!a) return; const nm = a.value.trim(), q = emN(r.querySelector('.uq').value) || 1; if (nm) n.use.push({ item: nm, m: r.querySelector('.um').value, qpu: q }); });
    n.recipe = {}; el.querySelectorAll('#es-rec tr[data-c]').forEach(r => { const o = {}; ['chana', 'wroast', 'jira'].forEach(k => { const q = emN(r.querySelector('.r-' + k).value); if (q > 0) o[k] = q; }); n.recipe[r.dataset.c] = o; });
    emSet(EM_CFG, n); toast('⚙️ Emergency settings save ✔'); emLoad(); emPane();
  });
}
