// Descarga los resultados oficiales de Powerball y Mega Millions y los guarda en data/pb.json y data/mm.json.
// Fuentes: New York Open Data (principal) y Texas Lottery (respaldo). Los números son los mismos en todos los estados.
// Se ejecuta solo con GitHub Actions (ver .github/workflows/update-data.yml). Requiere Node 18 o más nuevo.
import { readFile, writeFile } from 'node:fs/promises';

const GAMES = {
  pb: {
    name: 'Powerball', n: 69, b: 26, start: '2015-10-07',
    ny: 'https://data.ny.gov/resource/d6yy-54nr.json?$limit=50000',
    tx: 'https://www.texaslottery.com/export/sites/lottery/Games/Powerball/Winning_Numbers/powerball.csv',
  },
  mm: {
    name: 'Mega Millions', n: 70, b: 24, start: '2025-04-08',
    ny: 'https://data.ny.gov/resource/5xaw-6ayf.json?$limit=50000',
    tx: 'https://www.texaslottery.com/export/sites/lottery/Games/Mega_Millions/Winning_Numbers/megamillions.csv',
  },
};

const pad = n => String(n).padStart(2, '0');

function valid(g, r) {
  const c = GAMES[g];
  return r && r.d >= c.start && r.w.length === 5 && new Set(r.w).size === 5 &&
    r.w.every(x => x >= 1 && x <= c.n) && r.b >= 1 && r.b <= c.b;
}

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'boleto-claro-data-updater' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

// New York Open Data (Socrata). Campos: draw_date, winning_numbers, mega_ball (solo MM), multiplier.
async function fromNY(g) {
  const rows = JSON.parse(await get(GAMES[g].ny));
  const out = [];
  for (const row of rows) {
    const keys = Object.keys(row);
    const dk = keys.find(k => /date/i.test(k));
    const wk = keys.find(k => /winning/i.test(k));
    const mk = keys.find(k => /mega_?ball/i.test(k));
    const xk = keys.find(k => /multiplier/i.test(k));
    if (!dk || !wk) continue;
    const nums = String(row[wk]).match(/\d+/g)?.map(Number) || [];
    const d = String(row[dk]).slice(0, 10);
    let w, b;
    if (g === 'pb') { w = nums.slice(0, 5); b = nums[5]; }
    else { w = nums.slice(0, 5); b = mk ? Number(row[mk]) : nums[5]; }
    const r = { d, w: w.sort((a, b) => a - b), b };
    const x = xk ? parseInt(row[xk], 10) : NaN;
    if (Number.isFinite(x) && x > 0) r.x = x;
    if (valid(g, r)) out.push(r);
  }
  return out;
}

// Texas Lottery CSV: Juego, Mes, Día, Año, N1..N5, Bola, (Multiplicador)
async function fromTX(g) {
  const out = [];
  for (const line of (await get(GAMES[g].tx)).split(/\r?\n/)) {
    const p = line.split(',').map(s => s.trim());
    if (p.length < 10) continue;
    const [mo, da, yr] = p.slice(1, 4).map(Number);
    const nums = p.slice(4, 10).map(Number);
    if (!yr || nums.some(isNaN)) continue;
    const r = { d: `${yr}-${pad(mo)}-${pad(da)}`, w: nums.slice(0, 5).sort((a, b) => a - b), b: nums[5] };
    const x = parseInt(p[10], 10);
    if (g === 'pb' && Number.isFinite(x) && x > 0) r.x = x;
    if (valid(g, r)) out.push(r);
  }
  return out;
}

async function update(g) {
  const file = `data/${g}.json`;
  let old = { draws: [] };
  try { old = JSON.parse(await readFile(file, 'utf8')); } catch {}
  const map = new Map((old.draws || []).map(r => [r.d, r]));
  let got = 0;
  for (const [label, fn] of [['Texas', fromTX], ['Nueva York', fromNY]]) {
    try {
      const rows = await fn(g);
      // Nueva York va de último para que, si hay diferencias, mande su versión.
      for (const r of rows) map.set(r.d, { ...map.get(r.d), ...r });
      got += rows.length;
      console.log(`${GAMES[g].name}: ${rows.length} sorteos desde ${label}`);
    } catch (e) {
      console.warn(`${GAMES[g].name}: no se pudo leer ${label} (${e.message})`);
    }
  }
  if (!got) { console.warn(`${GAMES[g].name}: ninguna fuente respondió; se conservan los datos anteriores.`); return false; }
  const draws = [...map.values()].sort((a, b) => (a.d < b.d ? -1 : 1));
  const before = JSON.stringify(old.draws || []);
  if (JSON.stringify(draws) === before) { console.log(`${GAMES[g].name}: sin cambios.`); return false; }
  await writeFile(file, JSON.stringify({ updated: new Date().toISOString(), draws }) + '\n');
  console.log(`${GAMES[g].name}: guardados ${draws.length} sorteos (último ${draws.at(-1).d}).`);
  return true;
}

const changed = (await Promise.all(['pb', 'mm'].map(update))).some(Boolean);
console.log(changed ? 'Hubo cambios.' : 'Nada nuevo.');
