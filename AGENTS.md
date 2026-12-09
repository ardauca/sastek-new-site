# SASTEK Platformu — Agent Rehberi

## Teknoloji Yığını
- **Frontend:** Astro 7 (statik SSG), Tailwind CSS 4 (`@tailwindcss/vite`), TypeScript (Node `>=22.12`, `npm`).
- **Backend:** Cloudflare Workers + Hono 4 (`backend/`), Cloudflare Pages Functions (`functions/`).
- **Veri ve Depolama:** Cloudflare D1 (`sastek-db`, SQLite) ve Cloudflare R2 (`sastek-media`).
- **Diğer:** Mapbox GL JS (anlaşmalı noktalar haritası), `qrcode` + `pngjs` (canvas'sız QR üretimi).

## Klasör Mimarisi
- `src/pages/`: Astro dosya tabanlı rotalar (Türkçe kök `/` ve İngilizce `/en/`, ayrıca `/cekilis`).
- `src/components/`: Sayfa görünümleri (`pages/`), düzen (`layout/`), kartlar (`cards/`) ve HUD UI (`ui/`).
- `src/data/` ve `src/lib/`: Build-time statik fallback verileri, içerik yardımcıları ve URL güvenliği.
- `functions/`: Cloudflare Pages middleware (`cekilis.sastek.org`) ve `/q/[slug]` kenar QR yönlendirmesi.
- `backend/src/`: Hono REST API (`routes/`), JWT/PBKDF2 kimlik doğrulama (`middleware/`), admin paneli (`admin/`).
- `backend/*.sql` ve `backend/tests/`: D1 şema/migrasyon dosyaları ve çekiliş (draw) birim testleri.

## Temel Komutlar
- **Frontend Geliştirme:** `npm run dev` (localhost:4321)
- **Frontend Kontrol / Build:** `npm run check` ve `npm run build` (`npm run preview` ile önizleme)
- **Backend Geliştirme:** `cd backend` ardından `npm run dev` (Wrangler, localhost:8787)
- **Backend Kontrol / Test:** `cd backend` ardından `npm run type-check` ve `npm test`
- **Backend Deploy:** `cd backend` ardından `npm run deploy` (yalnızca açık kullanıcı onayıyla)

## Kurallar ve "Asla Yapma" Listesi
- `.env`, `backend/.dev.vars`, `JWT_SECRET` veya herhangi bir gizli anahtara dokunma, loglama, commit etme.
- `npm run check` / `npm run build` (frontend) veya `npm run type-check` / `npm test` (backend) doğrulaması olmadan işi bitti sayma.
- Fiziksel kartlara basılı kilitli QR kodlarını (`is_locked = 1`) ve `/q/:slug` yönlendirme akışını (`302`, `no-store`) bozma.
- Tüm D1 sorgularında yalnızca parametreli prepared statement (`prepare(...).bind(...)`) kullan; ham SQL birleştirme yapma.
- Frontend iki dillidir (`/` TR ve `/en/` EN): kullanıcıya dönük metin ve rota değişikliklerini her iki dilde eşgüdümlü tut.
- `/cekilis` sayfası sitemap dışı ve `cekilis.sastek.org` subdomain middleware'ine bağlıdır; `functions/_middleware.ts` yönlendirmesini koru.
- Üretim D1/R2 veritabanına veya Worker'a (`wrangler deploy` / remote D1) açık onay olmadan yazma/deploy yapma.
