# Makine Öğrenmesiyle SQL Injection Tespiti

Web uygulamasına gelen sorguların **SQL Injection** içerip içermediğini otomatik tespit eden bir makine öğrenmesi sistemi. Eğitilen model, işlevsel bir web arayüzüyle sunulur.

**Teknoloji:** Python · scikit-learn · **FastAPI** (arka uç) · saf HTML/CSS/JS (arayüz). *Streamlit kullanılmamıştır.*

## Proje yapısı

```
sql-injection-tespiti/
├── data/
│   └── sqli_dataset.csv          # temizlenmiş veri seti (33.698 satır)
├── notebooks/
│   ├── 01_veri_analizi.ipynb     # EDA: sınıf dağılımı, uzunluk, kalıplar
│   └── 02_model_gelistirme.ipynb # 4 algoritma karşılaştırması + en iyi model
├── models/
│   ├── best_model.joblib         # kaydedilmiş en iyi model (Linear SVM)
│   └── metrics.json              # tüm modellerin performans metrikleri
├── backend/
│   └── app.py                    # FastAPI servisi (uç noktalar)
├── frontend/
│   ├── index.html                # 4 ekranlı arayüz
│   ├── style.css
│   └── app.js
├── requirements.txt
└── README.md
```

## Kurulum

Python 3.10+ gerekir.

```bash
pip install -r requirements.txt
```

## Çalıştırma

```bash
cd backend
python app.py
```

Ardından tarayıcıda: **http://127.0.0.1:8000**

Arka uç hem API'yi hem web arayüzünü aynı adresten sunar.

## Web arayüzü — dört ekran

1. **Analiz** — Sorgu girişi; yazarken anlık değerlendirme ve tehlikede görsel uyarı (renk, alarm ikonu); tam analizi başlatan buton.
2. **Sonuç** — Saldırı var/yok, modelin güveni, tehlike ciddiyeti ve sorgudaki şüpheli unsurlar.
3. **Modeller** — Tüm modellerin karşılaştırması (tablo + grafik); en iyi model ve seçilme nedeni.
4. **Geçmiş** — Tüm geçmiş sorgular; arama, sonuç türüne göre filtreleme ve geçmişi tamamen temizleme.

## API uç noktaları

| Yöntem | Yol | Açıklama |
|---|---|---|
| POST | `/api/analyze` | Tam analiz: SQLi var/yok, güven, tehlike, şüpheli unsurlar (geçmişe kaydedilir) |
| POST | `/api/quick-check` | Yazarken anlık/hafif ön değerlendirme |
| GET | `/api/history` | Geçmiş sorgular (`?search=`, `?result=SQLi/Normal`) |
| DELETE | `/api/history` | Geçmişi temizle |
| GET | `/api/models/metrics` | Tüm modellerin performans metrikleri |

## Model

- **Özellik çıkarımı:** Karakter n-gram TF-IDF (SQLi kalıplarını yakalar).
- **Karşılaştırılan algoritmalar:** Lojistik Regresyon, Naive Bayes, Random Forest, Linear SVM.
- **Seçim ölçütü:** Veri dengesiz olduğundan accuracy yerine **F1** ve **ROC-AUC**.
- **En iyi model:** Random Forest (F1 ≈ 0.997).

## Veri seti

Kamuya açık Kaggle "SQL Injection Dataset" (Modified_SQL_Dataset) temel alınmıştır. Bu veri setinde normal sınıf (0) kullanıcı girdilerinden, saldırı sınıfı (1) injection dizelerinden oluşur. Modelin **zararsız SQL sorgularını** da (örn. `SELECT * FROM users WHERE id = 5`) doğru şekilde *normal* sınıflandırabilmesi için, veri setine **veri artırma (data augmentation)** ile ~1600 adet zararsız SQL cümlesi (0 etiketli) eklenmiştir. Birleştirilmiş ve temizlenmiş hâli `data/sqli_dataset.csv`.

## Notebook'ları çalıştırma (isteğe bağlı)

```bash
cd notebooks
jupyter notebook
```
`02_model_gelistirme.ipynb` çalıştırılırsa `models/` klasöründeki model ve metrikler yeniden üretilir.
