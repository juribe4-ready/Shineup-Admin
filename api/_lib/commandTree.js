// Command Center (solo lectura): árbol horas → ratios → precio → dinero, Hoy vs Semana y comparaciones.
// + metas leídas desde Notion (base METAS) con valores de respaldo.
// Solo campos de Airtable que ya usa el resto de la app (Cleanings, Staff, Turnos).
const BASE = 'appBwnoxgyIXILe6M';
const TOKEN = process.env.AIRTABLE_TOKEN;
const AT = `https://api.airtable.com/v0/${BASE}`;
const H = () => ({ Authorization: `Bearer ${TOKEN}` });
const SHIFT_H = 8; // Disponible: desde que abre el turno, hasta 8 h después como máximo

const dAdd = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const mondayOf = (d) => { const x = new Date(d + 'T12:00:00Z'); return dAdd(d, -((x.getUTCDay() + 6) % 7)); };
const todayET = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const segOf = (t) => /deep/i.test(t || '') ? 'Deep' : /str/i.test(t || '') ? 'STR' : 'Relleno';

async function all(url, pages = 60) {
  let recs = [], off = null, n = 0;
  do {
    const r = await fetch(`${url}${url.includes('?') ? '&' : '?'}pageSize=100${off ? `&offset=${off}` : ''}`, { headers: H() });
    if (!r.ok) throw new Error(`Airtable ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const d = await r.json(); recs = recs.concat(d.records || []); off = d.offset || null; n++;
  } while (off && n < pages);
  return recs;
}

// ms del instante "fecha + hora de reloj de Nueva York"
function etMs(date, h, m) {
  const [y, mo, d] = date.split('-').map(Number);
  let guess = Date.UTC(y, mo - 1, d, h, m);
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(guess)).map(x => [x.type, x.value]));
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
    guess -= asUtc - Date.UTC(y, mo - 1, d, h, m);
  }
  return guess;
}
const clockET = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(ms)).map(x => [x.type, x.value])); return { h: +p.hour, m: +p.minute }; };

const SEG2 = () => ({ ing: 0, limp: 0, std: 0, limpStd: 0, ingStd: 0, revDone: 0, limpDone: 0, n: 0 });
const ZERO = () => ({ disp: 0, turno: 0, limp: 0, std: 0, limpStd: 0, ingStd: 0, ingreso: 0, revDone: 0, limpDone: 0, labor: 0, nDone: 0, nDoneStd: 0, nCasas: 0, nTurnos: 0,
  gapAll: 0, nGapAll: 0, gapSS: 0, nGapSS: 0, s2: { STR: SEG2(), Relleno: SEG2() } });
function addInto(t, s) {
  for (const k of Object.keys(t)) { if (typeof t[k] === 'object') addInto(t[k], s[k]); else t[k] += s[k]; }
  return t;
}
const div = (a, b) => (b > 0 ? a / b : null);
function ratios(s) {
  const margen = s.ingreso - s.labor;
  return {
    util: div(s.turno, s.disp), carga: div(s.limp, s.disp), productivo: div(s.limp, s.turno), ritmo: div(s.limpStd, s.std),
    precioHHStd: div(s.ingStd, s.std), revHH: div(s.revDone, s.limpDone), margen, revPAH: div(s.ingreso, s.disp), margenPAH: div(margen, s.disp),
    traslado: div(s.gapAll, s.nGapAll), trasladoSS: div(s.gapSS, s.nGapSS),
    rend: div(s.std, s.limpStd), tarifa: div(s.labor, s.turno),
    // Precio por hora estándar = North Star ÷ Rendimiento (el estándar de casas sin estándar se estima con el ritmo de las demás)
    precioEst: (div(s.revDone, s.limpDone) !== null && div(s.std, s.limpStd) !== null) ? div(s.revDone, s.limpDone) / div(s.std, s.limpStd) : null,
    cobertura: div(s.nDoneStd, s.nDone),
  };
}

// Métricas de UN día, "hasta" cut (ms). cut=Infinity → día completo.
function dayCalc(date, cut, cl, sh, rate, dbg) {
  const s = ZERO(); const now = Date.now();
  for (const t of sh.filter(x => x.date === date)) {
    const st = Date.parse(t.start); if (!(st <= cut)) continue;
    let en = t.end ? Date.parse(t.end) : NaN;
    if (isNaN(en)) { if (date === todayET() && !isNaN(cut) && cut !== Infinity) en = now; else { dbg.openPast++; continue; } }
    const eff = Math.min(en, cut);
    const turnoH = Math.max(0, eff - st) / 3600000;
    const dispH = Math.max(turnoH, (Math.min(cut === Infinity ? st + SHIFT_H * 3600000 : cut, st + SHIFT_H * 3600000) - st) / 3600000);
    s.turno += turnoH; s.disp += dispH; s.labor += turnoH * (rate[t.sid] || 0); s.nTurnos++;
  }
  const mine = cl.filter(c => c.date === date);
  const groups = {};
  for (const c of mine) {
    if (!c.start || Date.parse(c.start) > cut) continue;
    const st = Date.parse(c.start); const endMs = c.end ? Date.parse(c.end) : null;
    const e = Math.min(endMs ?? (cut === Infinity ? st : cut), cut);
    const h = Math.max(0, e - st) / 3600000; if (h <= 0 || h >= 16) continue;
    const hh = h * c.n; s.limp += hh; s.nCasas++;
    const k2 = c.seg === 'STR' ? 'STR' : 'Relleno'; const g = s.s2[k2]; g.limp += hh;
    if (c.done && endMs !== null && endMs <= cut) {
      s.nDone++; s.ingreso += c.price; g.ing += c.price; g.n++;
      s.revDone += c.price; s.limpDone += hh; g.revDone += c.price; g.limpDone += hh;
      if (c.std > 0) { s.std += c.std; s.limpStd += hh; s.ingStd += c.price; s.nDoneStd++; g.std += c.std; g.limpStd += hh; g.ingStd += c.price; }
    }
    if (c.ids.length && endMs !== null) (groups[[...c.ids].sort().join('+')] ||= []).push({ ...c, st, endMs });
  }
  for (const g of Object.values(groups)) {
    g.sort((a, b) => a.st - b.st);
    for (let i = 0; i + 1 < g.length; i++) {
      const gap = (g[i + 1].st - g[i].endMs) / 60000; if (!(gap > 0) || gap > 240) continue;
      s.gapAll += gap; s.nGapAll++;
      if (g[i].seg === 'STR' && g[i + 1].seg === 'STR') { s.gapSS += gap; s.nGapSS++; }
    }
  }
  return s;
}

export async function handleCommandTree(req, res) {
  try {
    const real = todayET(); const q = String(req.query?.date || '');
    const today = /^\d{4}-\d{2}-\d{2}$/.test(q) && q <= real ? q : real; const live = today === real;
    const nowMs = Date.now(); const ck = clockET(nowMs);
    const mon = mondayOf(today); const wd = Math.round((new Date(today + 'T12:00:00Z') - new Date(mon + 'T12:00:00Z')) / 86400000);
    const from = dAdd(mon, -35);
    const cf = encodeURIComponent(`AND(IS_AFTER({Date},'${dAdd(from, -1)}'),IS_BEFORE({Date},'${dAdd(today, 1)}'))`);
    const tf = encodeURIComponent(`AND(IS_AFTER({Fecha},'${dAdd(from, -1)}'),IS_BEFORE({Fecha},'${dAdd(today, 1)}'))`);
    const fields = ['Date', 'Status', 'Price', 'Start Time', 'End Time', 'Assigned Staff', 'Labor (from Property)', 'Cleaning Type Text', '#Cleaners'].map(x => `fields[]=${encodeURIComponent(x)}`).join('&');
    const staffUrl = (r) => `${AT}/tblgHwN1wX6u3ZtNY?fields[]=Name&fields[]=Role${r ? `&fields[]=${encodeURIComponent('Cost/Hour')}` : ''}`;
    const [cleanRecs, staffRecs, turnoRecs] = await Promise.all([
      all(`${AT}/tblabOdNknnjrYUU1?${fields}&filterByFormula=${cf}`, 150),
      all(staffUrl(true)).catch(() => all(staffUrl(false))),
      all(`${AT}/Turnos?filterByFormula=${tf}`),
    ]);
    const rate = {}, isCl = {}, noRate = new Set();
    for (const r of staffRecs) { const v = Number(r.fields?.['Cost/Hour']); rate[r.id] = Number.isFinite(v) && v > 0 ? v : 0; isCl[r.id] = String(r.fields?.Role || '').toLowerCase().includes('cleaner'); }
    const sh = [];
    for (const r of turnoRecs) {
      const f = r.fields || {}; const sid = Array.isArray(f['Persona']) ? f['Persona'][0] : null;
      const date = String(f['Fecha'] || '').slice(0, 10);
      if (!date || !sid || !isCl[sid] || !f['Inicio']) continue;
      if (!rate[sid]) noRate.add(sid);
      sh.push({ date, sid, start: f['Inicio'], end: f['Fin'] || null });
    }
    const cl = cleanRecs.map(r => {
      const f = r.fields || {}; const ids = (Array.isArray(f['Assigned Staff']) ? f['Assigned Staff'] : []).filter(id => isCl[id]);
      const lab = Array.isArray(f['Labor (from Property)']) ? f['Labor (from Property)'][0] : f['Labor (from Property)'];
      return { date: String(f['Date'] || '').slice(0, 10), status: f['Status'], done: f['Status'] === 'Done', price: Number(f['Price']) || 0, start: f['Start Time'] || null, end: f['End Time'] || null,
        ids, n: ids.length || Number(f['#Cleaners']) || 1, std: (Number(lab) || 0) / 60, seg: segOf(f['Cleaning Type Text']) };
    }).filter(c => c.date && c.status !== 'Cancelled');
    const dbg = { cleanings: cl.length, turnos: sh.length, openPast: 0, nowET: `${String(ck.h).padStart(2, '0')}:${String(ck.m).padStart(2, '0')}`, sinTarifa: noRate.size };

    // "a la misma hora": el día D cortado al reloj de ahora
    const cutOf = (d) => (!live ? Infinity : d === real ? nowMs : etMs(d, ck.h, ck.m));
    const period = (days) => { // days: [{date, clip}]
      const sum = ZERO();
      for (const x of days) addInto(sum, dayCalc(x.date, x.clip ? cutOf(x.date) : Infinity, cl, sh, rate, dbg));
      return { k: 1, sums: sum, ...{ r: ratios(sum) } };
    };
    const weekDays = (m, upto, clipLast) => Array.from({ length: upto + 1 }, (_, i) => ({ date: dAdd(m, i), clip: clipLast && i === upto }));
    const hoy = period([{ date: today, clip: true }]);
    const sem = period(weekDays(mon, wd, true));
    const semPas = period(weekDays(dAdd(mon, -7), wd, true));
    const avgOf = (periods) => { const t = ZERO(); periods.forEach(p => addInto(t, p.sums)); const k = periods.length; const sums = JSON.parse(JSON.stringify(t));
      const sc = (o) => { for (const key of Object.keys(o)) { if (typeof o[key] === 'object') sc(o[key]); else o[key] = o[key] / k; } }; sc(sums);
      return { k, sums, r: ratios(t) }; }; // ratios de sumas (no promedio de ratios)
    const p4w = avgOf([1, 2, 3, 4].map(i => period(weekDays(dAdd(mon, -7 * i), wd, true))));
    const p4d = avgOf([1, 2, 3, 4].map(i => period([{ date: dAdd(today, -7 * i), clip: true }])));

    // sparklines: 5 semanas (4 completas + la actual hasta ahora)
    const spark = { util: [], carga: [], productivo: [], ritmo: [], precioHHStd: [], revHH: [], margenPAH: [], ingreso: [] };
    const weekLabels = [];
    for (let i = 4; i >= 0; i--) {
      const m = dAdd(mon, -7 * i);
      const p = i === 0 ? sem : period(weekDays(m, 6, false));
      weekLabels.push(m);
      for (const k of Object.keys(spark)) spark[k].push(k === 'ingreso' ? p.sums.ingreso : p.r[k]);
    }
    return res.status(200).json({ today, live, nowET: dbg.nowET, weekday: wd, hoy, sem, semPas, p4w, p4d, spark, weekLabels, shiftH: SHIFT_H, debug: dbg,
      notas: { disponible: 'por turno: desde que abre hasta ahora (máx. 8 h), nunca menos que el turno', labor: 'Σ horas de turno × Cost/Hour de cada cleaner (Turnos), hasta la hora actual', hoyAlaHora: 'los días de comparación se cortan a la misma hora del reloj' } });
  } catch (e) { return res.status(200).json({ error: e.message }); }
}

// ───────── Metas desde Notion (base METAS) ─────────
const FALLBACK = {
  rev_hh: { label: 'Revenue / HH', meta: 50, unit: 'dólares', dir: 'up' },
  traslado_str: { label: 'Traslado STR→STR', meta: 10, unit: 'minutos', dir: 'down' },
  ingreso_mes: { label: 'Ingreso del mes', meta: 80000, unit: 'dólares', dir: 'up' },
  mix_str: { label: 'Mix STR', meta: 60, unit: 'porcentaje', dir: 'up' },
  mix_vertical: { label: 'Mix Vertical', meta: 25, unit: 'porcentaje', dir: 'up' },
  mix_relleno: { label: 'Mix Relleno', meta: 15, unit: 'porcentaje', dir: 'up' },
  carga: { label: 'Carga', meta: null, unit: 'porcentaje', dir: 'up' },
  utilizacion: { label: 'Utilización', meta: null, unit: 'porcentaje', dir: 'up' },
  productivo: { label: 'Productivo', meta: null, unit: 'porcentaje', dir: 'up' },
  ritmo: { label: 'Ritmo', meta: null, unit: 'porcentaje', dir: 'down' },
};
export async function handleMetas(req, res) {
  const token = process.env.NOTION_TOKEN;
  const db = process.env.NOTION_METAS_DB || '42b9a6b3e5178178bc03ef3f9e0e116c';
  const out = { source: 'respaldo', configured: !!token, error: null, metas: JSON.parse(JSON.stringify(FALLBACK)), rows: 0 };
  if (!token) { out.error = 'Falta NOTION_TOKEN en Vercel: se usan metas de respaldo'; return res.status(200).json(out); }
  try {
    const r = await fetch(`https://api.notion.com/v1/databases/${db}/query`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' }, body: JSON.stringify({ page_size: 100 }) });
    const j = await r.json();
    if (!r.ok) throw new Error(`Notion ${r.status} ${j.message || ''}`.trim());
    const txt = (p) => (p?.title || p?.rich_text || []).map(x => x.plain_text).join('');
    let n = 0;
    for (const pg of j.results || []) {
      const p = pg.properties || {}; const key = txt(p['Clave']).trim(); if (!key) continue;
      const meta = typeof p['Meta']?.number === 'number' ? p['Meta'].number : null;
      const dirTxt = p['Dirección']?.select?.name || '';
      out.metas[key] = { label: txt(p['Medida']) || key, meta, unit: p['Unidad']?.select?.name || '', dir: /menor/i.test(dirTxt) ? 'down' : 'up' }; n++;
    }
    out.rows = n; out.source = 'notion';
  } catch (e) { out.error = e.message; }
  return res.status(200).json(out);
}

// ───────── Detalle al tocar STR / Relleno: las casas del periodo, de más lenta a más rápida ─────────
export async function handleCommandDetail(req, res) {
  try {
    const real = todayET(); const q = String(req.query?.date || '');
    const asOf = /^\d{4}-\d{2}-\d{2}$/.test(q) && q <= real ? q : real; const live = asOf === real;
    const seg = req.query?.seg === 'STR' ? 'STR' : 'Relleno';
    const scope = req.query?.scope === 'hoy' ? 'hoy' : 'sem';
    const from = scope === 'hoy' ? asOf : mondayOf(asOf);
    const ck = clockET(Date.now());
    const cut = !live ? Infinity : etMs(asOf, ck.h, ck.m);
    const cf = encodeURIComponent(`AND(IS_AFTER({Date},'${dAdd(from, -1)}'),IS_BEFORE({Date},'${dAdd(asOf, 1)}'))`);
    const fields = ['Date', 'Status', 'Price', 'Start Time', 'End Time', 'Assigned Staff', 'Labor (from Property)', 'Cleaning Type Text', '#Cleaners', 'Property Text', 'ClosingMediaURLs', 'Photos & Videos'].map(x => `fields[]=${encodeURIComponent(x)}`).join('&');
    const [recs, staffRecs] = await Promise.all([
      all(`${AT}/tblabOdNknnjrYUU1?${fields}&filterByFormula=${cf}`, 100),
      all(`${AT}/tblgHwN1wX6u3ZtNY?fields[]=Name&fields[]=Role`),
    ]);
    const name = {}, isCl = {};
    for (const r of staffRecs) { name[r.id] = String(r.fields?.Name || '').split(' ')[0]; isCl[r.id] = String(r.fields?.Role || '').toLowerCase().includes('cleaner'); }
    const urlsOf = (f) => { let m = f['ClosingMediaURLs'] ? String(f['ClosingMediaURLs']).split('\n').map(u => u.trim()).filter(Boolean) : []; if (!m.length && Array.isArray(f['Photos & Videos'])) m = f['Photos & Videos'].filter(p => p && p.url).map(p => p.url); return m; };
    const rows = [];
    for (const r of recs) {
      const f = r.fields || {}; const date = String(f['Date'] || '').slice(0, 10);
      if (!date || f['Status'] === 'Cancelled' || !f['Start Time']) continue;
      const k2 = segOf(f['Cleaning Type Text']) === 'STR' ? 'STR' : 'Relleno'; if (k2 !== seg) continue;
      const st = Date.parse(f['Start Time']); if (!(st <= cut)) continue;
      const en = f['End Time'] ? Date.parse(f['End Time']) : null;
      const ids = (Array.isArray(f['Assigned Staff']) ? f['Assigned Staff'] : []).filter(id => isCl[id]);
      const n = ids.length || Number(f['#Cleaners']) || 1;
      const lab = Array.isArray(f['Labor (from Property)']) ? f['Labor (from Property)'][0] : f['Labor (from Property)'];
      const std = (Number(lab) || 0) / 60; const done = f['Status'] === 'Done' && en !== null && en <= cut;
      const realH = Math.max(0, Math.min(en ?? cut, cut === Infinity ? (en ?? st) : cut) - st) / 3600000 * n;
      if (!(realH > 0) || realH > 16 * n) continue;
      const price = Number(f['Price']) || 0;
      rows.push({ id: r.id, property: f['Property Text'] || 'Casa', date, type: f['Cleaning Type Text'] || '', squad: ids.map(i => name[i]).filter(Boolean).sort().join(' + '), n,
        std: std > 0 ? Math.round(std * 100) / 100 : null, real: Math.round(realH * 100) / 100, rend: done && std > 0 ? std / realH : null, price, hh: done ? price / realH : null,
        done, status: f['Status'] || '', photos: urlsOf(f), start: f['Start Time'], end: f['End Time'] || null });
    }
    rows.sort((a, b) => (a.rend ?? 9) - (b.rend ?? 9));
    return res.status(200).json({ seg, scope, from, to: asOf, rows });
  } catch (e) { return res.status(200).json({ error: e.message, rows: [] }); }
}
