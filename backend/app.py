# -*- coding: utf-8 -*-
"""
Proje 8 — SQL Injection Tespiti: Arka Uç Servisi (FastAPI)
Kaydedilmiş modeli yükler, sorguları analiz eder, geçmişi SQLite'ta tutar.
"""
import re
import json
import sqlite3
from pathlib import Path
from datetime import datetime

import joblib
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

BASE = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE / "models" / "best_model.joblib"
METRICS_PATH = BASE / "models" / "metrics.json"
DB_PATH = Path(__file__).resolve().parent / "history.db"
FRONTEND_DIR = BASE / "frontend"

# ----- Model yükleme -----
model = joblib.load(MODEL_PATH)
with open(METRICS_PATH, encoding="utf-8") as f:
    METRICS = json.load(f)

# ----- Şüpheli kalıplar (sorguda hangi unsurlar şüpheli) -----
SUSPECT_PATTERNS = {
    "Tek tırnak (')": r"'",
    "Yorum (--)": r"--",
    "Yorum (/*)": r"/\*",
    "OR mantığı": r"\bor\b",
    "UNION": r"\bunion\b",
    "SELECT": r"\bselect\b",
    "DROP/DELETE": r"\b(drop|delete)\b",
    "Zaman geciktirme": r"\b(sleep|waitfor|delay|pg_sleep|benchmark)\b",
    "Noktalı virgül (;)": r";",
    "Eşitlik (1=1)": r"\d\s*=\s*\d",
    "Sistem komutu": r"\b(xp_cmdshell|exec|execute)\b",
}


def suspicious_tokens(query: str):
    found = []
    for name, pat in SUSPECT_PATTERNS.items():
        if re.search(pat, query, flags=re.IGNORECASE):
            found.append(name)
    return found


def danger_level(is_sqli: bool, confidence: float) -> str:
    if not is_sqli:
        return "Güvenli"
    if confidence >= 0.90:
        return "Yüksek"
    if confidence >= 0.70:
        return "Orta"
    return "Düşük"


def analyze_query(query: str) -> dict:
    proba = float(model.predict_proba([query])[0, 1])
    is_sqli = proba >= 0.5
    # güven = tahmin edilen sınıfın olasılığı
    confidence = proba if is_sqli else 1 - proba
    return {
        "query": query,
        "is_sqli": is_sqli,
        "label": "SQLi" if is_sqli else "Normal",
        "confidence": round(confidence, 4),
        "sqli_probability": round(proba, 4),
        "danger_level": danger_level(is_sqli, proba),
        "suspicious_tokens": suspicious_tokens(query) if is_sqli else [],
    }


# ----- Veritabanı (geçmiş) -----
def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with db() as conn:
        conn.execute(
            """CREATE TABLE IF NOT EXISTS history(
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                query TEXT, label TEXT, is_sqli INTEGER,
                confidence REAL, danger_level TEXT, created_at TEXT)"""
        )


init_db()

# ----- FastAPI -----
app = FastAPI(title="SQL Injection Tespiti API")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
)


class QueryIn(BaseModel):
    query: str


@app.post("/api/analyze")
def analyze(inp: QueryIn):
    """Tam analiz: SQLi var/yok, güven, tehlike seviyesi, şüpheli unsurlar. Geçmişe kaydedilir."""
    res = analyze_query(inp.query)
    with db() as conn:
        conn.execute(
            "INSERT INTO history(query,label,is_sqli,confidence,danger_level,created_at) VALUES(?,?,?,?,?,?)",
            (res["query"], res["label"], int(res["is_sqli"]),
             res["confidence"], res["danger_level"], datetime.now().isoformat(timespec="seconds")),
        )
    return res


@app.post("/api/quick-check")
def quick_check(inp: QueryIn):
    """Yazarken anlık/hafif ön değerlendirme. Geçmişe KAYDEDİLMEZ."""
    if not inp.query.strip():
        return {"is_sqli": False, "label": "—", "confidence": 0.0, "danger_level": "—"}
    res = analyze_query(inp.query)
    return {
        "is_sqli": res["is_sqli"],
        "label": res["label"],
        "confidence": res["confidence"],
        "danger_level": res["danger_level"],
    }


@app.get("/api/history")
def get_history(search: str = "", result: str = "all"):
    """Geçmiş sorgular; arama ve sonuç türüne göre filtreleme."""
    q = "SELECT * FROM history WHERE 1=1"
    params = []
    if search:
        q += " AND query LIKE ?"
        params.append(f"%{search}%")
    if result in ("SQLi", "Normal"):
        q += " AND label = ?"
        params.append(result)
    q += " ORDER BY id DESC"
    with db() as conn:
        rows = [dict(r) for r in conn.execute(q, params).fetchall()]
    return {"count": len(rows), "items": rows}


@app.delete("/api/history")
def clear_history():
    """Tüm geçmişi temizler."""
    with db() as conn:
        conn.execute("DELETE FROM history")
    return {"status": "ok", "message": "Geçmiş temizlendi"}


@app.get("/api/models/metrics")
def model_metrics():
    """Karşılaştırılan tüm modellerin performans metrikleri + en iyi model."""
    return METRICS


# ----- Web arayüzünü (frontend) sun -----
if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
