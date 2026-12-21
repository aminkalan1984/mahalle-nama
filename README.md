# محله‌نما

نسخهٔ توسعه‌یافتهٔ `akalantar83/40indices` برای بررسی ۴۰ شاخص محله‌ای با React، TypeScript، TanStack Start، Leaflet و Drizzle روی Netlify Database.

برای اجرای محلی بدون Netlify، `pnpm dev:local` را اجرا کنید. این دستور PostgreSQL محلی را در `.local` آماده می‌کند، داده‌ها را از مهاجرت‌ها بار می‌کند و سرور را روی پورت ۳۰۰۰ بالا می‌آورد. با Node 24 و pnpm در پروژهٔ متصل به Netlify، `pnpm install` و سپس `netlify dev --port 8889` را اجرا کنید. برای بارگذاری داده‌های محلی در پایانهٔ دوم `env -u NETLIFY_DB_URL netlify db migrations apply` را اجرا کنید. پژوهش آنلاین به متغیرهای محیطی `TAVILY_API_KEY` و `FIRECRAWL_API_KEY` نیاز دارد. Tavily منابع را پیدا می‌کند و Firecrawl صفحه‌ها را می‌خواند و داده‌ها را استخراج می‌کند.

داده‌ها از OpenStreetMap (Geofabrik، ۱۷ دسامبر ۲۰۲۶، ODbL)، WorldPop 2025 R2025A، FarhadMZ/iran-geo-database (MIT)، sajaddp/list-of-cities-in-Iran (GPLv3) و GeoNames (CC BY 4.0) استخراج شدند. مجوزهای تکمیلی در `public` هستند. فایل‌های خام حجیم در پروژه نیستند. ۱۲٬۰۶۸ رکورد مکانی نشان‌دهندهٔ تعداد محله‌های رسمی یا یکتا نیستند. شعاع تحلیلی ۶۰۰ متری مرز محله نیست و جمعیت مدل‌شده جایگزین سرشماری نیست.
