# SonikStüdyo

Müzik kataloğu, kişisel çalma listesi stüdyosu, canlı yeni çıkanlar akışı ve Google ile giriş / bulut senkronizasyonu sunan müzik uygulaması.

## GitHub Pages ile Siteyi Yayınlama

Bu proje doğrudan **GitHub Pages** üzerinden otomatik yayınlanacak şekilde hazırlanmıştır:

1. Bu projeyi GitHub'daki kendi depona (`main` veya `master` dalına) yükle.
2. GitHub deponda **Settings -> Pages** bölümüne gir ve **Source** olarak **GitHub Actions** seçeneğini seç.
3. Her push işleminde `.github/workflows/deploy.yml` dosyası uygulamayı depo adına uygun alt yol (`VITE_BASE_PATH`) ile otomatik derleyip yayınlayacaktır.

### Google ile Giriş Yap (Firebase) Ayarı

GitHub Pages adresinde **Google ile Giriş Yap** özelliğinin çalışması için Firebase Console'da alan adını yetkilendirmen gerekir:

1. [Firebase Console](https://console.firebase.google.com/) üzerinden projene gir.
2. **Authentication -> Settings -> Authorized domains** bölümüne kendi GitHub Pages alan adını ekle (örneğin: `kullanici-adin.github.io`).

### İsteğe Bağlı: Arka Plan Sunucusu (`server.ts`) Bağlama

GitHub Pages statik barındırma sunduğu için müzik arama, yeni çıkanlar, sanatçı diskografisi, şarkı sözleri, ruh haline göre liste kurma ve Google ile giriş doğrudan tarayıcıda çalışır. Canlı **AI sohbet** özelliğini de GitHub Pages sitende kullanmak istersen:

1. `server.ts` sunucusunu Render, Railway veya Fly.io gibi bir Node.js servisine `GEMINI_API_KEY` ile yükle.
2. GitHub deponda **Settings -> Secrets and variables -> Actions -> Variables** bölümüne `VITE_API_BASE_URL` değişkeni olarak sunucu adresini (örneğin `https://senin-sunucun.onrender.com`) ekle.

## Yerel Geliştirme

```bash
npm install
npm run dev
```

GitHub Pages uyumlu göreli derleme için:

```bash
npm run build:gh
```
