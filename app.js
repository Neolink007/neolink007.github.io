'use strict';
{
// ---------- Configuración de los juegos ----------
const G = {
  pb: { name: 'Powerball', n: 69, b: 26, bn: 'Powerball', start: '2015-10-07', price: 2, days: [1, 3, 6],
    prizes: { '5,0': 1e6, '4,1': 5e4, '4,0': 100, '3,1': 100, '3,0': 7, '2,1': 7, '1,1': 4, '0,1': 4 } },
  mm: { name: 'Mega Millions', n: 70, b: 24, bn: 'Mega Ball', start: '2025-04-08', price: 5, days: [2, 5],
    // Premios base; el multiplicador impreso en el boleto (2x–10x) los multiplica.
    prizes: { '5,0': 1e6, '4,1': 1e4, '4,0': 500, '3,1': 200, '3,0': 10, '2,1': 10, '1,1': 7, '0,1': 5 } },
};
const METHODS = [
  { id: 'rnd', name: 'Azar puro', d: 'Cada número tiene la misma probabilidad, igual que en el sorteo real.' },
  { id: 'hot', name: 'Calientes', d: 'Da más peso a los números que más han salido.' },
  { id: 'cold', name: 'Fríos', d: 'Da más peso a los números que llevan más sorteos sin salir.' },
  { id: 'bal', name: 'Equilibrado', d: 'Combinaciones típicas: 2–3 impares, mezcla de altos y bajos, suma cerca del promedio.' },
  { id: 'anti', name: 'Anti‑popular', d: 'Evita fechas (1–31), secuencias y patrones populares. Si ganas, es menos probable compartir el premio.' },
];
const DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// ---------- Utilidades ----------
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const fmt = (x, d = 0) => Number(x).toLocaleString('es-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const money = x => '$' + fmt(x, x % 1 ? 2 : 0);
const C = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const ball = (n, x, cls = '') => `<span class="ball${x ? ' x' : ''}${cls ? ' ' + cls : ''}">${Number(n)}</span>`;
const isoAdd = (iso, k) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + k)); return t.toISOString().slice(0, 10); };
const dow = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const nice = iso => { const [y, m, d] = iso.split('-').map(Number); return `${DAYS[dow(iso)]} ${d} ${MONTHS[m - 1]}${y !== new Date().getFullYear() ? ' ' + y : ''}`; };
function nyNow() { // fecha y hora actuales en Nueva York (hora de los sorteos)
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { d: `${p.year}-${p.month}-${p.day}`, h: +p.hour % 24 };
}
function nextDraw(g, from) {
  const now = nyNow(); let d = from || now.d;
  if (!from && G[g].days.includes(dow(d)) && now.h >= 23) d = isoAdd(d, 1);
  while (!G[g].days.includes(dow(d))) d = isoAdd(d, 1);
  return d;
}
function drawDates(g, first, n) { const out = []; let d = nextDraw(g, first); while (out.length < n) { out.push(d); d = nextDraw(g, isoAdd(d, 1)); } return out; }
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2200); }
const store = {
  get(k, def) { try { const v = JSON.parse(localStorage.getItem('bc_' + k)); return v ?? def; } catch { return def; } },
  set(k, v) { try { localStorage.setItem('bc_' + k, JSON.stringify(v)); } catch { toast('No se pudo guardar en este dispositivo'); } },
};

// ---------- Estado ----------
const st = {
  g: store.get('game', 'pb'), m: 'rnd', sub: 'tickets', tix: [],
  data: { pb: [], mm: [] }, updated: { pb: null, mm: null }, demo: { pb: false, mm: false },
  tickets: store.get('tickets', []), favs: store.get('favs', []), seen: store.get('seen', {}),
};
if (!G[st.g]) st.g = 'pb';

// ---------- Datos ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function demoDraws(g) { // solo si todavía no hay datos reales
  const R = rng(g === 'pb' ? 7 : 11), c = G[g], out = []; let d = nextDraw(g, isoAdd(nyNow().d, -400));
  while (d < nyNow().d) { const s = new Set(); while (s.size < 5) s.add(1 + Math.floor(R() * c.n)); out.push({ d, w: [...s].sort((a, b) => a - b), b: 1 + Math.floor(R() * c.b) }); d = nextDraw(g, isoAdd(d, 1)); }
  return out;
}
const validDraw = (g, r) => r && typeof r.d === 'string' && Array.isArray(r.w) && r.w.length === 5 && r.w.every(x => Number.isInteger(x) && x >= 1 && x <= G[g].n) && Number.isInteger(r.b) && r.b >= 1 && r.b <= G[g].b;
async function loadData() {
  await Promise.all(['pb', 'mm'].map(async g => {
    let j = null;
    try { const r = await fetch(`data/${g}.json`, { cache: 'no-cache' }); if (r.ok) j = await r.json(); } catch {}
    const draws = (j && Array.isArray(j.draws) ? j.draws : []).filter(r => validDraw(g, r) && r.d >= G[g].start);
    if (draws.length) { st.data[g] = draws.sort((a, b) => (a.d < b.d ? -1 : 1)); st.updated[g] = j.updated; st.demo[g] = false; }
    else { st.data[g] = demoDraws(g); st.demo[g] = true; }
  }));
}
const byDate = g => new Map(st.demo[g] ? [] : st.data[g].map(r => [r.d, r]));

// ---------- Premios ----------
function prize(t, r) {
  const hits = t.w.filter(x => r.w.includes(x)).length, bm = t.b === r.b, key = `${hits},${bm ? 1 : 0}`, c = G[t.g];
  if (key === '5,1') return { hits, bm, amt: 0, jackpot: true, label: '¡PREMIO MAYOR!' };
  const base = c.prizes[key] || 0;
  if (!base) return { hits, bm, amt: 0, label: 'Sin premio' };
  if (t.g === 'pb') {
    if (t.pp && r.x) { const amt = key === '5,0' ? 2e6 : base * r.x; return { hits, bm, amt, label: `${money(amt)} (Power Play ${r.x}x)` }; }
    return { hits, bm, amt: base, label: money(base) };
  }
  if (t.mx) { const amt = base * t.mx; return { hits, bm, amt, label: `${money(amt)} (${t.mx}x)` }; }
  return { hits, bm, amt: base * 2, label: `${money(base * 2)} a ${money(base * 10)} según tu multiplicador` };
}
function ticketDraws(t) { return drawDates(t.g, t.first, t.n); }
function ticketCost(t) { return t.n * (G[t.g].price + (t.g === 'pb' && t.pp ? 1 : 0)); }

// ---------- Generador ----------
function stats(draws, c) {
  const f = Array(c.n + 1).fill(0), bf = Array(c.b + 1).fill(0), last = Array(c.n + 1).fill(-1), blast = Array(c.b + 1).fill(-1);
  draws.forEach((x, i) => { x.w.forEach(n => { f[n]++; last[n] = i; }); bf[x.b]++; blast[x.b] = i; });
  const D = draws.length; return { f, bf, gap: last.map(l => D - 1 - l), bgap: blast.map(l => D - 1 - l), D };
}
function wpick(w, k, R) {
  w = w.slice(); const out = [];
  for (let j = 0; j < k; j++) {
    let t = 0; for (let i = 1; i < w.length; i++) t += w[i];
    let r = R() * t, i = 1; for (; i < w.length; i++) { r -= w[i]; if (r <= 0) break; }
    if (i >= w.length) i = w.length - 1; while (i > 1 && !w[i]) i--; out.push(i); w[i] = 0;
  }
  return out.sort((a, b) => a - b);
}
const uni = (n, k, R) => wpick(Array.from({ length: n + 1 }, (_, i) => (i ? 1 : 0)), k, R);
function okBal(w, c) {
  const odd = w.filter(x => x % 2).length, low = w.filter(x => x <= c.n / 2).length, s = w.reduce((a, b) => a + b, 0);
  const mu = 5 * (c.n + 1) / 2, sd = Math.sqrt(5 * (c.n * c.n - 1) / 12 * (c.n - 5) / (c.n - 1));
  return odd >= 2 && odd <= 3 && low >= 2 && low <= 3 && Math.abs(s - mu) <= 0.67 * sd;
}
function okAnti(w) {
  if (w.filter(x => x > 31).length < 3) return false;
  for (let i = 0; i < 3; i++) if (w[i + 1] === w[i] + 1 && w[i + 2] === w[i] + 2) return false;
  const d = w[1] - w[0]; if (w.every((x, i) => !i || x - w[i - 1] === d)) return false;
  return new Set(w.map(x => x % 10)).size >= 3;
}
function gen(m, s, c, R) {
  if (m === 'hot') return { w: wpick(s.f.map((v, i) => (i ? v + 1 : 0)), 5, R), b: wpick(s.bf.map((v, i) => (i ? v + 1 : 0)), 1, R)[0] };
  if (m === 'cold') return { w: wpick(s.gap.map((v, i) => (i ? v + 1 : 0)), 5, R), b: wpick(s.bgap.map((v, i) => (i ? v + 1 : 0)), 1, R)[0] };
  const ok = m === 'bal' ? okBal : m === 'anti' ? okAnti : () => true; let w, t = 0;
  do { w = uni(c.n, 5, R); } while (!ok(w, c) && ++t < 500);
  return { w, b: uni(c.b, 1, R)[0] };
}

// ---------- Vistas ----------
function renderHome() {
  const g = st.g, c = G[g], d = st.data[g], last = d[d.length - 1];
  $('lastLbl').textContent = st.demo[g] ? 'Datos de ejemplo (aún no hay resultados reales)' : `Último sorteo · ${nice(last.d)}`;
  $('lastBalls').innerHTML = last.w.map(n => ball(n)).join('') + ball(last.b, 1);
  $('lastMeta').textContent = g === 'pb' && last.x ? `Power Play ${last.x}x` : c.name;
  $('nextDraw').textContent = 'Próximo: ' + nice(nextDraw(g));
  $('hist').innerHTML = d.slice(-11, -1).reverse().map(r => `<li><span class="d">${nice(r.d)}</span><span class="balls">${r.w.map(n => ball(n)).join('')}${ball(r.b, 1)}</span></li>`).join('');
  $('dataInfo').textContent = st.demo[g] ? 'Los resultados reales aparecerán cuando se active la actualización automática.' : `${fmt(d.length)} sorteos · actualizado ${st.updated[g] ? new Date(st.updated[g]).toLocaleString('es-US', { dateStyle: 'medium', timeStyle: 'short' }) : ''}`;
  // Resumen de mis jugadas (todos los juegos)
  let spent = 0, won = 0; const rows = [], fresh = [];
  for (const t of st.tickets) {
    spent += ticketCost(t); const map = byDate(t.g);
    for (const dd of ticketDraws(t)) {
      const r = map.get(dd); if (!r) continue; const p = prize(t, r); won += p.amt;
      rows.push({ t, r, p });
      if (!st.seen[t.id + dd]) fresh.push({ t, r, p });
    }
  }
  $('sumSpent').textContent = money(spent); $('sumWon').textContent = money(won);
  rows.sort((a, b) => (a.r.d < b.r.d ? 1 : -1));
  $('recent').innerHTML = rows.length ? rows.slice(0, 6).map(({ t, r, p }) => resultRow(t, r, p)).join('') : `<div class="card empty">Todavía no hay resultados de tus jugadas.<br><a href="#jugadas">Registrar una jugada</a></div>`;
  const al = $('newAlert');
  if (fresh.length) {
    const w = fresh.filter(x => x.p.amt || x.p.jackpot).length;
    al.hidden = false; al.textContent = `Hay ${fresh.length} resultado${fresh.length > 1 ? 's' : ''} nuevo${fresh.length > 1 ? 's' : ''} de tus jugadas` + (w ? ` · ¡${w} con premio! 🎉` : '.');
    fresh.forEach(x => { st.seen[x.t.id + x.r.d] = 1; }); store.set('seen', st.seen);
  } else al.hidden = true;
}
function resultRow(t, r, p) {
  return `<div class="card tk"><div class="hd"><span class="mut small">${G[t.g].name} · ${nice(r.d)}</span><b class="${p.amt || p.jackpot ? 'win' : 'mut'}">${esc(p.label)}</b></div>
  <div class="balls">${t.w.map(n => ball(n, 0, r.w.includes(n) ? 'hit' : 'dim')).join('')}${ball(t.b, 1, t.b === r.b ? 'hit' : 'dim')}</div>
  <div class="mut small">${p.hits} acierto${p.hits === 1 ? '' : 's'}${p.bm ? ' + ' + G[t.g].bn : ''}</div></div>`;
}

function renderGen() {
  $('methods').innerHTML = METHODS.map(m => `<button type="button" data-m="${m.id}" aria-pressed="${m.id === st.m}">${m.name}</button>`).join('');
  $('methodDesc').textContent = METHODS.find(m => m.id === st.m).d;
  const t = st.tix[0];
  $('genHero').innerHTML = t ? t.w.map(n => ball(n)).join('') + ball(t.b, 1) : '';
  $('tix').innerHTML = st.tix.map((t, i) => `<li><span class="balls">${t.w.map(n => ball(n)).join('')}${ball(t.b, 1)}</span><span class="acts"><button class="btn o sm" data-fav="${i}" aria-label="Guardar en favoritas">★ Guardar</button><button class="btn sm" data-play="${i}">Jugar</button></span></li>`).join('');
}
function generate() { const c = G[st.g]; const s = stats(st.data[st.g], c); st.tix = Array.from({ length: +$('qty').value }, () => gen(st.m, s, c, Math.random)); renderGen(); }

// --- Mis jugadas ---
function numInputs(box, g, vals = []) {
  const c = G[g];
  box.innerHTML = Array.from({ length: 6 }, (_, i) => `<input type="number" inputmode="numeric" min="1" max="${i < 5 ? c.n : c.b}" aria-label="${i < 5 ? 'Número ' + (i + 1) : c.bn}" placeholder="${i < 5 ? '' : (g === 'pb' ? 'PB' : 'MB')}" value="${vals[i] ?? ''}">`).join('');
}
function readNums(box, g) {
  const v = [...box.querySelectorAll('input')].map(i => parseInt(i.value, 10)), c = G[g];
  const w = v.slice(0, 5), b = v[5];
  if (v.some(x => !Number.isInteger(x))) return { err: 'Completa los 6 números.' };
  if (w.some(x => x < 1 || x > c.n)) return { err: `Los 5 números van del 1 al ${c.n}.` };
  if (new Set(w).size < 5) return { err: 'Los 5 números no se pueden repetir.' };
  if (b < 1 || b > c.b) return { err: `La ${c.bn} va del 1 al ${c.b}.` };
  return { w: w.sort((a, b2) => a - b2), b };
}
function openForm(pre) {
  const g = st.g, f = $('tForm'); f.hidden = false; $('newTicket').hidden = true;
  $('tFormTitle').textContent = `Nueva jugada de ${G[g].name}`;
  numInputs($('tNums'), g, pre ? [...pre.w, pre.b] : []);
  $('tDate').value = nextDraw(g); $('tN').value = '1'; $('tPP').checked = false; $('tMX').value = ''; $('tFav').checked = false; $('tErr').textContent = '';
  $('tPPw').hidden = g !== 'pb'; $('tMXw').hidden = g !== 'mm';
  updCost(); f.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function updCost() { const t = { g: st.g, n: +$('tN').value, pp: $('tPP').checked }; const dd = drawDates(st.g, $('tDate').value || nextDraw(st.g), t.n); $('tCost').textContent = `Costo: ${money(ticketCost(t))} · ${t.n > 1 ? `del ${nice(dd[0])} al ${nice(dd[dd.length - 1])}` : nice(dd[0])}`; }
function renderTickets() {
  const list = st.tickets.slice().sort((a, b) => (a.first < b.first ? 1 : -1));
  $('tickets').innerHTML = list.length ? list.map(t => {
    const map = byDate(t.g), dd = ticketDraws(t);
    const res = dd.map(d => { const r = map.get(d); if (!r) return `<div class="res"><span>${nice(d)}</span><span class="mut">${d >= nyNow().d ? 'Pendiente' : 'Esperando resultado'}</span></div>`; const p = prize(t, r); return `<div class="res"><span>${nice(d)} · ${p.hits}${p.bm ? '+1' : ''}</span><b class="${p.amt || p.jackpot ? 'win' : 'mut'}">${esc(p.label)}</b></div>`; }).join('');
    const extra = t.g === 'pb' ? (t.pp ? ' · Power Play' : '') : (t.mx ? ` · ${t.mx}x` : '');
    return `<div class="card tk"><div class="hd"><span class="mut small">${G[t.g].name} · ${t.n} sorteo${t.n > 1 ? 's' : ''}${extra} · ${money(ticketCost(t))}</span><button class="btn o sm" data-del="${t.id}">Borrar</button></div>
      <div class="balls">${t.w.map(n => ball(n)).join('')}${ball(t.b, 1)}</div>${res}</div>`;
  }).join('') : '<div class="card empty">Aún no has registrado jugadas. Registra lo que juegues y la app revisará los resultados por ti.</div>';
}
function renderFavs() {
  numInputs($('fNums'), st.g);
  const list = st.favs.filter(f => f.g === st.g);
  $('favs').innerHTML = list.length ? list.map(f => `<div class="card tk"><div class="hd"><b>${esc(f.name || 'Sin nombre')}</b><span class="acts"><button class="btn o sm" data-fdel="${f.id}">Borrar</button><button class="btn sm" data-fplay="${f.id}">Jugar</button></span></div><div class="balls">${f.w.map(n => ball(n)).join('')}${ball(f.b, 1)}</div></div>`).join('') : `<div class="card empty">No tienes favoritas de ${G[st.g].name}. Guárdalas aquí o con ★ en Generar.</div>`;
}
function renderMine() {
  document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-selected', b.dataset.sub === st.sub));
  $('sub-tickets').hidden = st.sub !== 'tickets'; $('sub-favs').hidden = st.sub !== 'favs';
  renderTickets(); renderFavs();
}
function addFav(g, w, b, name) {
  if (st.favs.some(f => f.g === g && f.b === b && f.w.join() === w.join())) { toast('Ya está en tus favoritas'); return; }
  st.favs.push({ id: uid(), g, w, b, name: name || '' }); store.set('favs', st.favs); toast('Guardada en favoritas');
}

// --- Estadísticas ---
function phi(z) { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
function chiP(x, df) { const z = (Math.pow(x / df, 1 / 3) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df)); return 1 - phi(z); }
function renderStats() {
  const c = G[st.g], d = st.data[st.g], s = stats(d, c);
  $('statsSub').textContent = `${fmt(s.D)} sorteos${st.demo[st.g] ? ' de ejemplo' : ''} desde ${nice(d[0].d)}. Toca un número para ver los detalles.`;
  const slip = (f, gap, n) => { const a = f.slice(1), lo = Math.min(...a), hi = Math.max(...a); let h = ''; for (let i = 1; i <= n; i++) { const p = hi > lo ? (f[i] - lo) / (hi - lo) : 0.5; h += `<button type="button" class="cell" data-info="${i}: salió ${f[i]} veces · ${gap[i]} sorteos sin salir" style="background:color-mix(in oklab,var(--acc) ${Math.round(p * 85)}%,var(--card));color:${p > 0.6 ? '#fff' : 'inherit'}">${i}</button>`; } return h; };
  $('slipW').innerHTML = slip(s.f, s.gap, c.n); $('slipB').innerHTML = slip(s.bf, s.bgap, c.b); $('ballTitle').textContent = c.bn;
  const idx = Array.from({ length: c.n }, (_, i) => i + 1);
  $('hot').innerHTML = idx.slice().sort((a, b) => s.f[b] - s.f[a]).slice(0, 8).map(n => ball(n) + `<span class="mut">${s.f[n]}×</span>`).join('');
  $('cold').innerHTML = idx.slice().sort((a, b) => s.gap[b] - s.gap[a]).slice(0, 8).map(n => ball(n) + `<span class="mut">${s.gap[n]}</span>`).join('');
  const oe = Array(6).fill(0); d.forEach(x => oe[x.w.filter(n => n % 2).length]++); const mo = Math.max(...oe);
  $('oe').innerHTML = oe.map((v, k) => `<div class="bar"><span>${k} impares</span><i style="width:${v / mo * 100}%"></i><span>${Math.round(v / s.D * 100)}%</span></div>`).join('');
  const e = 5 * s.D / c.n; let x = 0; for (let i = 1; i <= c.n; i++) x += (s.f[i] - e) ** 2 / e; const p = chiP(x, c.n - 1);
  $('chi').innerHTML = `χ² = ${fmt(x, 1)}, p = ${fmt(p, 3)}. ` + (p > 0.05 ? '<b>No hay evidencia de sesgo:</b> las diferencias entre números "calientes" y "fríos" son las que produce el azar puro.' : 'La diferencia es algo mayor de lo esperado, algo que pasa por puro azar 1 de cada 20 veces; con más sorteos suele desaparecer.');
  $('btT').tBodies[0].innerHTML = ''; $('btInfo').textContent = ''; $('btNote').textContent = '';
}
function backtest() {
  const c = G[st.g], d = st.data[st.g], D = d.length, start = Math.max(30, D - 150);
  if (D < 60) { $('btInfo').textContent = 'Se necesitan al menos 60 sorteos.'; return; }
  const R = rng(42), K = 20, res = METHODS.map(() => ({ w: 0, b: 0, n: 0 }));
  for (let i = start; i < D; i++) {
    const s = stats(d.slice(0, i), c), tgt = new Set(d[i].w);
    METHODS.forEach((m, j) => { for (let k = 0; k < K; k++) { const t = gen(m.id, s, c, R); res[j].w += t.w.filter(x => tgt.has(x)).length; res[j].b += t.b === d[i].b; res[j].n++; } });
  }
  const ew = 25 / c.n;
  $('btT').tBodies[0].innerHTML = res.map((r, j) => { const a = r.w / r.n, diff = (a / ew - 1) * 100; return `<tr><td>${METHODS[j].name}</td><td>${fmt(a, 3)}</td><td>${fmt(r.b / r.n * 100, 1)}%</td><td>${diff >= 0 ? '+' : ''}${fmt(diff, 1)}%</td></tr>`; }).join('') +
    `<tr><td><b>Azar (teoría)</b></td><td><b>${fmt(ew, 3)}</b></td><td><b>${fmt(100 / c.b, 1)}%</b></td><td>—</td></tr>`;
  $('btInfo').textContent = `${fmt(D - start)} sorteos probados${st.demo[st.g] ? ' (de ejemplo)' : ''}.`;
  $('btNote').textContent = 'Diferencias de unos pocos % arriba o abajo cambian de un periodo a otro: es ruido, no habilidad.';
}

// --- Valor esperado ---
function renderEV() {
  const c = G[st.g], combos = C(c.n, 5) * c.b, tax = (+$('fed').value + +$('ky').value) / 100;
  const J = +$('jp').value * 1e6, net = J * (+$('cash').value / 100) * (1 - tax), lam = +$('sold').value * 1e6 / combos, share = lam > 0 ? (1 - Math.exp(-lam)) / lam : 1;
  const evJ = net * share / combos; let evS = 0;
  const avgMult = st.g === 'mm' ? 4 : 1; // promedio aproximado del multiplicador de Mega Millions (2x–10x)
  for (const k in c.prizes) { const [w, b] = k.split(',').map(Number), p = C(5, w) * C(c.n - 5, 5 - w) / C(c.n, 5) * (b ? 1 / c.b : (c.b - 1) / c.b), amt = c.prizes[k] * avgMult; evS += p * amt * (amt >= 600 ? 1 - tax : 1); }
  const ev = evJ + evS;
  $('evBig').textContent = money(Math.round(ev * 100) / 100);
  $('evTxt').innerHTML = `Por cada boleto de <b>${money(c.price)}</b> recuperas en promedio <b>${money(Math.round(ev * 100) / 100)}</b> (${fmt(ev / c.price * 100)}%).`;
  $('evKv').innerHTML = [['Probabilidad del premio mayor', `1 en ${fmt(combos)}`], ['Premio neto en efectivo', money(Math.round(net / 1e5) / 10) + ' M'], ['Probabilidad de compartirlo', fmt((1 - share) * 100) + '%'], ['Valor del premio mayor', money(Math.round(evJ * 100) / 100)], ['Valor de premios menores' + (st.g === 'mm' ? ' (mult. promedio ~4x)' : ''), money(Math.round(evS * 100) / 100)]]
    .map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
}

// ---------- Navegación ----------
const VIEWS = ['inicio', 'generar', 'jugadas', 'stats', 'mas'];
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'inicio';
  VIEWS.forEach(x => { $('v-' + x).hidden = x !== v; });
  document.querySelectorAll('.tabbar a').forEach(a => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (v === 'inicio') renderHome(); if (v === 'jugadas') renderMine(); if (v === 'stats') renderStats(); if (v === 'mas') renderEV(); if (v === 'generar') renderGen();
  window.scrollTo(0, 0);
}
function setGame(g) {
  st.g = g; store.set('game', g); document.documentElement.classList.toggle('mm', g === 'mm');
  document.querySelector('meta[name=theme-color]').content = g === 'mm' ? '#b88400' : '#d7192a';
  document.querySelectorAll('.gsw button').forEach(b => b.setAttribute('aria-selected', b.dataset.g === g));
  $('tForm').hidden = true; $('newTicket').hidden = false; generate(); route();
}

// ---------- Eventos ----------
document.querySelector('.gsw').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setGame(b.dataset.g); });
window.addEventListener('hashchange', route);
$('methods').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.m = b.dataset.m; generate(); } });
$('go').addEventListener('click', generate); $('qty').addEventListener('change', generate);
$('tix').addEventListener('click', e => {
  const f = e.target.closest('[data-fav]'), p = e.target.closest('[data-play]');
  if (f) { const t = st.tix[+f.dataset.fav]; addFav(st.g, t.w, t.b); }
  if (p) { const t = st.tix[+p.dataset.play]; st.sub = 'tickets'; location.hash = 'jugadas'; setTimeout(() => openForm(t), 0); }
});
document.querySelector('.seg').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.sub = b.dataset.sub; renderMine(); } });
$('newTicket').addEventListener('click', () => openForm());
$('tCancel').addEventListener('click', () => { $('tForm').hidden = true; $('newTicket').hidden = false; });
['tN', 'tPP', 'tDate'].forEach(id => $(id).addEventListener('change', updCost));
$('tForm').addEventListener('submit', e => {
  e.preventDefault(); const r = readNums($('tNums'), st.g); if (r.err) { $('tErr').textContent = r.err; return; }
  const first = $('tDate').value; if (!/^\d{4}-\d{2}-\d{2}$/.test(first)) { $('tErr').textContent = 'Elige la fecha del primer sorteo.'; return; }
  const t = { id: uid(), g: st.g, w: r.w, b: r.b, first: nextDraw(st.g, first), n: +$('tN').value, created: new Date().toISOString() };
  if (st.g === 'pb') t.pp = $('tPP').checked; else if ($('tMX').value) t.mx = +$('tMX').value;
  st.tickets.push(t); store.set('tickets', st.tickets);
  if ($('tFav').checked) addFav(st.g, r.w, r.b);
  $('tForm').hidden = true; $('newTicket').hidden = false; toast('Jugada guardada'); renderTickets();
});
$('tickets').addEventListener('click', e => {
  const b = e.target.closest('[data-del]'); if (!b) return;
  if (b.dataset.armed) { st.tickets = st.tickets.filter(t => t.id !== b.dataset.del); store.set('tickets', st.tickets); renderTickets(); toast('Jugada borrada'); }
  else { b.dataset.armed = 1; b.textContent = '¿Seguro? Toca de nuevo'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Borrar'; } }, 3000); }
});
$('fForm').addEventListener('submit', e => { e.preventDefault(); const r = readNums($('fNums'), st.g); if (r.err) { $('fErr').textContent = r.err; return; } $('fErr').textContent = ''; addFav(st.g, r.w, r.b, $('fName').value.trim()); $('fName').value = ''; renderFavs(); });
$('favs').addEventListener('click', e => {
  const d = e.target.closest('[data-fdel]'), p = e.target.closest('[data-fplay]');
  if (d) { if (d.dataset.armed) { st.favs = st.favs.filter(f => f.id !== d.dataset.fdel); store.set('favs', st.favs); renderFavs(); } else { d.dataset.armed = 1; d.textContent = '¿Seguro?'; } }
  if (p) { const f = st.favs.find(x => x.id === p.dataset.fplay); st.sub = 'tickets'; renderMine(); openForm(f); }
});
['slipW', 'slipB'].forEach(id => $(id).addEventListener('click', e => { const b = e.target.closest('[data-info]'); if (b) toast(b.dataset.info); }));
$('runBt').addEventListener('click', () => { $('btInfo').textContent = 'Calculando…'; setTimeout(backtest, 30); });
['jp', 'cash', 'fed', 'ky', 'sold'].forEach(id => $(id).addEventListener('input', renderEV));
$('exp').addEventListener('click', () => {
  const txt = JSON.stringify({ app: 'boleto-claro', v: 1, date: new Date().toISOString(), tickets: st.tickets, favs: st.favs });
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = `boleto-claro-respaldo-${nyNow().d}.json`; a.click(); } catch {}
  const ta = $('expTxt'); ta.hidden = false; ta.value = txt;
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('Respaldo descargado y copiado'), () => toast('Respaldo listo'));
});
$('imp').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); if (j.app !== 'boleto-claro') throw 0;
    const okT = (j.tickets || []).filter(t => G[t.g] && Array.isArray(t.w) && t.w.length === 5 && Number.isInteger(t.b) && /^\d{4}-\d{2}-\d{2}$/.test(t.first) && t.n >= 1);
    const okF = (j.favs || []).filter(t => G[t.g] && Array.isArray(t.w) && t.w.length === 5 && Number.isInteger(t.b));
    const ids = new Set(st.tickets.map(t => t.id)), fids = new Set(st.favs.map(t => t.id));
    okT.forEach(t => { if (!ids.has(t.id)) st.tickets.push(t); }); okF.forEach(t => { if (!fids.has(t.id)) st.favs.push(t); });
    store.set('tickets', st.tickets); store.set('favs', st.favs); $('bkMsg').textContent = `Importadas ${okT.length} jugadas y ${okF.length} favoritas.`;
  } catch { $('bkMsg').textContent = 'Ese archivo no es un respaldo de Boleto Claro.'; }
  e.target.value = '';
});

// ---------- Inicio ----------
document.documentElement.classList.toggle('mm', st.g === 'mm');
document.querySelectorAll('.gsw button').forEach(b => b.setAttribute('aria-selected', b.dataset.g === st.g));
loadData().then(() => { generate(); route(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadData().then(route); });
}
