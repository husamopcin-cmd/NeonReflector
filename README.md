# ⚡ Neon Reflector — Lazer Yansıtma / Ayna Bulmaca Oyunu

**Neon Reflector**, oyuncuların ızgara üzerine yönlendirilebilir aynalar yerleştirerek bir lazer kaynağından çıkan ışını hedefe ulaştırmaya çalıştığı, HTML5 Canvas tabanlı 15 bölümlük premium bir siber-neon optik bulmaca oyunudur. Web Audio API ile gerçek zamanlı sentezlenmiş sesler, akıcı parçacık efektleri, CRT tarama çizgisi filtresi ve LocalStorage tabanlı kayıt desteği barındırır.

---

## ✨ Oyun Özellikleri

- **HTML5 Canvas Optik Motoru:** Lazer ışınının başlangıç noktasından hedefe yayılmasını hesaplayan anlık ışın izleme (real-time raycasting) mekaniği.
- **Zengin Optik Elemanlar:**
  - **Aynalar (/) ve (\\):** Lazer ışınını 90 derece bükerek yönünü değiştirir.
  - **Prizma Bölücüler (5):** Lazer ışınını ikiye bölerek (biri yatay/biri dikey eksende) iki farklı hedefe aynı anda ulaşılmasını sağlar.
  - **Portallar (6 & 7):** Giriş portalına çarpan lazeri çıkış portalına solucan deliği mantığıyla anında ışınlar.
  - **Renk Filtreleri (Kırmızı & Cyan):** Lazerin rengini değiştirir. Bazı hedefler sadece kendisiyle aynı renkteki lazerle aktifleşebilir.
- **Web Audio API Ses Sentezleyici:** Oyun hiçbir harici `.mp3` veya `.wav` ses dosyasına ihtiyaç duymaz! Tüm sesler tarayıcıda kodla anlık üretilir:
  - **Lazer Uğultusu:** Frekans modülasyonlu (LFO) düşük frekanslı lazer vınıltısı.
  - **Döndürme / Yerleştirme:** Tıklama ile aynanın dönmesini belirten mekanik tık sesi.
  - **Seviye Tamamlama:** C Majör akor arpeji ve patlama ses sentezi.
- **15 El Yapımı Siber Bulmaca:** Kolay yansıtma görevlerinden başlayıp prizmalar, renk filtreleri ve portal geçitlerinin birlikte çözüldüğü siber-büyük sınava uzanan kademeli zorluk eğrisi.

---

## 📂 Klasör Yapısı

```text
├── assets/
│   ├── css/
│   │   └── style.css      # Cyber-Neon CRT scanline tasarımlı CSS stilleri
│   └── js/
│       └── game.js        # Canvas çizimleri, Raycasting motoru ve ses sentezleyicisi
│   index.html             # Oyun ekranı, seviye seçimi ve HUD paneli
└── README.md              # Oyun dokümantasyonu
```

---

## ⚙️ Kurulum ve Çalıştırma

### Doğrudan Tarayıcı Üzerinden
Hiçbir PHP veya sunucu kurulumu gerektirmeden `index.html` dosyasına tarayıcınızdan doğrudan çift tıklayarak oyunu anında başlatabilir ve oynayabilirsiniz.

### Geliştirici Sunucusu ile
Projeyi yerel bir web sunucusunda çalıştırmak isterseniz:
```bash
# Proje ana dizininde:
php -S 127.0.0.1:8000
```
Ardından tarayıcınızdan `http://127.0.0.1:8000/NeonReflector/index.html` adresine giderek lazerleri bükmeye başlayabilirsiniz!
