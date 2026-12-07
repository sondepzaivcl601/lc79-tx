const express = require('express');
const fs = require('fs');
const path = require('path');

const SOURCE = 'https://wtx.tele68.com/v1/tx/sessions';
const OUT = path.join(__dirname, 'lc79.json');
const PORT = process.env.PORT || 3000;
const REFRESH_MS = 5000;
const HISTORY_LIMIT = 20;

let cache = { latest: null, history: [] };
let lastError = null;

function nowStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function toLc79(item, fetchedAt) {
  const d = Array.isArray(item.dices) ? item.dices : [];
  return {
    ket_qua: item.resultTruyenThong,
    phien: item.id,
    tong: item.point,
    update_at: fetchedAt,
    xuc_xac_1: d[0] ?? null,
    xuc_xac_2: d[1] ?? null,
    xuc_xac_3: d[2] ?? null
  };
}

async function fetchData() {
  const res = await fetch(SOURCE, {
    headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const list = Array.isArray(json.list) ? json.list : null;
  if (!list || list.length === 0) throw new Error('API khong tra ve list hop le');
  const fetchedAt = nowStr();
  const mapped = list.map((it) => toLc79(it, fetchedAt));
  return { latest: mapped[0], history: mapped.slice(0, HISTORY_LIMIT) };
}

async function refresh() {
  try {
    const data = await fetchData();
    cache = data;
    lastError = null;
    try {
      fs.writeFileSync(OUT, JSON.stringify(data, null, 2), 'utf8');
    } catch (_) { /* Render ephemeral, bo qua loi ghi file */ }
    console.log(`[${new Date().toISOString()}] lc79 phien ${data.latest.phien} - ${data.latest.ket_qua}`);
  } catch (e) {
    lastError = e.message;
    console.error('Refresh loi:', e.message);
  }
}

const app = express();

app.get('/api/tx/lc79', (req, res) => {
  if (!cache.latest) {
    return res.status(503).json({ error: 'Chua co du lieu', detail: lastError });
  }
  res.json(cache.latest);
});

app.get('/api/tx/lc79/history', (req, res) => {
  if (!cache.history.length) {
    return res.status(503).json({ error: 'Chua co du lieu', detail: lastError });
  }
  res.json(cache.history);
});

app.get('/api/tx/lc79/health', (req, res) => {
  res.json({
    ok: !!cache.latest,
    lastError,
    phien: cache.latest?.phien ?? null,
    historyCount: cache.history.length
  });
});

app.listen(PORT, () => {
  console.log(`LC79 API chay tai http://localhost:${PORT}/api/tx/lc79`);
  refresh();
  setInterval(refresh, REFRESH_MS);
});
