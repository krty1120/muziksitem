# SonikStüdyo

Müzik kataloğu, kişisel çalma listesi stüdyosu, canlı yeni çıkanlar akışı ve Google ile giriş / bulut senkronizasyonu sunan müzik uygulaması.

## GitHub Pages ile Siteyi Yayınlama (Beyaz Ekran Çıkmadan)

Bu proje GitHub Pages üzerindeki **her üç yayınlama yöntemini** destekleyecek şekilde hazırlanmıştır:

1. **GitHub Actions (Önerilen)**: GitHub deponda **Settings -> Pages -> Source** kısmını **GitHub Actions** seçtiğinde `.github/workflows/deploy.yml` her push işleminde uygulamayı otomatik derleyip yayınlar.
2. **Branch (`main` / `docs`)**: Hazır derlenmiş statik dosyalar `docs/` klasöründe yer alır. Pages ayarından **Deploy from a branch -> `main` -> `/docs`** seçersen hemen açılır.
3. **Branch (`main` / `(root)`)**: Pages ayarında yanlışlıkla `/ (root)` seçili kalsa bile kök sayfa otomatik olarak hazır `docs/` sürümüne yönlendirir, beyaz ekran göstermez.

### Google ile Giriş Yap (Firebase) Ayarı

GitHub Pages adresinde **Google ile Giriş Yap** özelliğinin çalışması için Firebase Console'da alan adını yetkilendirmen gerekir:

1. [Firebase Console](https://console.firebase.google.com/) üzerinden projene gir.
2. **Authentication -> Settings -> Authorized domains** bölümüne kendi GitHub Pages alan adını ekle (örneğin: `kullanici-adin.github.io`).

### İsteğe Bağlı: Arka Plan Sunucusu (`server.ts`) Bağlama

GitHub Pages statik barındırma sunduğu için müzik arama, yeni çıkanlar, sanatçı diskografisi, şarkı sözleri, ruh haline göre liste kurma ve Google ile giriş doğrudan tarayıcıda çalışır. Canlı **AI sohbet** özelliğini de GitHub Pages sitende kullanmak istersen:

1. `server.ts` sunucusunu Render, Railway veya Fly.io gibi bir Node.js servisine `GEMINI_API_KEY` ile yükle.
2. GitHub deponda **Settings -> Secrets and variables -> Actions -> Variables** bölümüne `VITE_API_BASE_URL` değişkeni olarak sunucu adresini (örneğin `https://senin-sunucun.onrender.com`) ekle.

## Yerel Geliştirme ve Derleme

```bash
npm install
npm run dev
```

GitHub Pages için `docs/` klasörünü güncellemek istersen:

```bash
npm run build:docs
```
