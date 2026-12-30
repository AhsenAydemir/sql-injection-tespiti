// SQLi İnceleme Tezgahı — arayüz mantığı
const API = ""; // aynı sunucudan sunuluyor
const $ = (s) => document.querySelector(s);

// ---------- Ekran gezinme ----------
document.querySelectorAll(".nav-item").forEach((b) => {
  b.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    const scr = b.dataset.screen;
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    $("#screen-" + scr).classList.add("active");
    if (scr === "modeller") loadModels();
    if (scr === "gecmis") loadHistory();
  });
});

// ---------- Model durumu ----------
async function pingModel() {
  try {
    const r = await fetch(API + "/api/models/metrics");
    if (r.ok) { $("#modelDot").classList.add("ok"); $("#modelState").textContent = "model hazır"; }
  } catch { $("#modelState").textContent = "arka uç kapalı"; }
}
pingModel();

// ---------- 01 Analiz: anlık değerlendirme ----------
const input = $("#queryInput");
let timer = null;
input.addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(quickCheck, 220);
});

async function quickCheck() {
  const q = input.value.trim();
  const con = $("#console"), sig = $("#signal"), fill = $("#meterFill");
  if (!q) {
    con.className = "console"; sig.className = "signal";
    $("#liveTag").textContent = "bekleniyor"; $("#signalWord").textContent = "—";
    $("#signalPct").textContent = ""; fill.style.width = "0"; fill.className = "meter-fill";
    return;
  }
  try {
    const r = await fetch(API + "/api/quick-check", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: q }),
    });
    const d = await r.json();
    const sqli = d.is_sqli;
    const pct = Math.round(d.confidence * 100);
    con.className = "console " + (sqli ? "danger" : "safe");
    sig.className = "signal " + (sqli ? "danger" : "safe");
    fill.className = "meter-fill " + (sqli ? "danger" : "safe");
    fill.style.width = pct + "%";
    $("#liveTag").textContent = sqli ? "tehdit" : "temiz";
    $("#signalWord").textContent = sqli ? "Tehdit algılandı" : "Temiz görünüyor";
    $("#signalPct").textContent = "güven %" + pct;
  } catch {
    $("#signalWord").textContent = "arka uca ulaşılamadı";
  }
}

// ---------- 01 → tam analiz ----------
$("#analyzeBtn").addEventListener("click", async () => {
  const q = input.value.trim();
  if (!q) { input.focus(); return; }
  const btn = $("#analyzeBtn"); btn.textContent = "çalışıyor…";
  try {
    const r = await fetch(API + "/api/analyze", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: q }),
    });
    const d = await r.json();
    renderResult(d);
    // Sonuç ekranına geç
    document.querySelector('.nav-item[data-screen="sonuc"]').click();
  } catch { alert("Arka uca ulaşılamadı. Sunucu çalışıyor mu?"); }
  btn.textContent = "Tam analiz çalıştır";
});

function renderResult(d) {
  $("#sonucEmpty").classList.add("hidden");
  $("#sonucBox").classList.remove("hidden");
  const sqli = d.is_sqli;
  const v = $("#verdict");
  v.className = "verdict " + (sqli ? "sqli" : "normal");
  $("#verdictLabel").textContent = sqli ? "SQL Injection" : "Normal sorgu";
  $("#confVal").textContent = "%" + Math.round(d.confidence * 100);
  $("#dangerVal").textContent = d.danger_level;
  const m = $("#confMeter");
  m.className = "meter-fill " + (sqli ? "danger" : "safe");
  m.style.width = Math.round(d.confidence * 100) + "%";
  $("#analyzedQuery").textContent = d.query;
  const chips = $("#tokenChips");
  if (d.suspicious_tokens && d.suspicious_tokens.length) {
    chips.innerHTML = d.suspicious_tokens.map((t) => `<span class="chip">${esc(t)}</span>`).join("");
  } else {
    chips.innerHTML = '<span class="muted">Şüpheli unsur bulunmadı.</span>';
  }
}

// ---------- 03 Modeller ----------
let modelsLoaded = false;
async function loadModels() {
  if (modelsLoaded) return;
  try {
    const r = await fetch(API + "/api/models/metrics");
    const d = await r.json();
    const best = d.en_iyi_model, models = d.modeller;
    $("#bestBanner").innerHTML =
      `En iyi model: <b>${esc(best)}</b> — en yüksek F1 (${models[best].f1.toFixed(4)}) ve ROC-AUC (${models[best].roc_auc.toFixed(4)}) değerleriyle seçildi. Veri dengesiz olduğundan accuracy yerine F1 ve ROC-AUC önceliklendirildi.`;
    // Tablo
    const cols = ["accuracy", "precision", "recall", "f1", "roc_auc"];
    const head = ["Model", "Accuracy", "Precision", "Recall", "F1", "ROC-AUC"];
    let html = "<thead><tr>" + head.map((h, i) => `<th class="${i ? "num" : ""}">${h}</th>`).join("") + "</tr></thead><tbody>";
    for (const [ad, m] of Object.entries(models)) {
      html += `<tr class="${ad === best ? "best" : ""}"><td>${esc(ad)}</td>` +
        cols.map((c) => `<td class="num">${m[c].toFixed(4)}</td>`).join("") + "</tr>";
    }
    html += "</tbody>";
    $("#metricsTable").innerHTML = html;
    // Grafik (F1 + AUC, eksen 0.90-1.0)
    const lo = 0.9, span = 1 - lo;
    let ch = "";
    for (const [ad, m] of Object.entries(models)) {
      const f1w = Math.max(0, (m.f1 - lo) / span) * 100;
      const aw = Math.max(0, (m.roc_auc - lo) / span) * 100;
      ch += `<div class="bar-group"><div class="lbl">${esc(ad)}</div><div class="bars">
        <div class="bar f1"><span class="trk"><i style="width:${f1w}%"></i></span><b>F1 ${m.f1.toFixed(3)}</b></div>
        <div class="bar auc"><span class="trk"><i style="width:${aw}%"></i></span><b>AUC ${m.roc_auc.toFixed(3)}</b></div>
      </div></div>`;
    }
    ch += `<div class="legend"><span><i style="background:var(--brand)"></i>F1</span><span><i style="background:#7a93c6"></i>ROC-AUC</span></div>`;
    $("#chart").innerHTML = ch;
    modelsLoaded = true;
  } catch { $("#bestBanner").textContent = "Metrikler yüklenemedi. Arka uç çalışıyor mu?"; }
}

// ---------- 04 Geçmiş ----------
let filter = "all";
$("#searchInput").addEventListener("input", debounce(loadHistory, 250));
document.querySelectorAll(".seg-btn").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
  b.classList.add("active"); filter = b.dataset.f; loadHistory();
}));
$("#clearBtn").addEventListener("click", async () => {
  if (!confirm("Tüm geçmiş silinsin mi? Bu işlem geri alınamaz.")) return;
  await fetch(API + "/api/history", { method: "DELETE" });
  loadHistory();
});

async function loadHistory() {
  const search = $("#searchInput").value.trim();
  const url = API + "/api/history?result=" + encodeURIComponent(filter) + "&search=" + encodeURIComponent(search);
  let d;
  try { d = await (await fetch(url)).json(); }
  catch { $("#historyTable").innerHTML = ""; $("#historyEmpty").textContent = "Arka uca ulaşılamadı."; $("#historyEmpty").classList.remove("hidden"); return; }
  const rows = d.items;
  if (!rows.length) {
    $("#historyTable").innerHTML = "";
    $("#historyEmpty").textContent = search || filter !== "all" ? "Eşleşen kayıt yok." : "Kayıt yok.";
    $("#historyEmpty").classList.remove("hidden"); return;
  }
  $("#historyEmpty").classList.add("hidden");
  let html = "<thead><tr><th>Sorgu</th><th>Sonuç</th><th class='num'>Güven</th><th>Tehlike</th><th>Zaman</th></tr></thead><tbody>";
  for (const r of rows) {
    const sqli = r.label === "SQLi";
    html += `<tr><td class="q" title="${esc(r.query)}">${esc(r.query)}</td>
      <td><span class="tag ${sqli ? "sqli" : "normal"}">${r.label}</span></td>
      <td class="num">%${Math.round(r.confidence * 100)}</td>
      <td>${esc(r.danger_level)}</td>
      <td><span class="when">${esc(r.created_at.replace("T", " "))}</span></td></tr>`;
  }
  html += "</tbody>";
  $("#historyTable").innerHTML = html;
}

// ---------- yardımcılar ----------
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
