> Current runtime: Supabase PostgreSQL + private Storage, with IndexedDB/PWA offline browsing. See IMPLEMENTATION_REPORT.md and RENDER_FREE.md. SQLite is migration-only; do not use the historical deployment instructions below for this release.

<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/6feb3e75-36b3-4539-a4e0-889ca00d27e7

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## تجهيز نسخة الويب لـ GitHub Pages

1. ثبّت الحزم مرة واحدة باستخدام `npm install`.
2. أنشئ نسخة الويب باستخدام `npm run build:single`.
3. انشر كامل مجلد `docs` من إعدادات GitHub Pages (يشمل `index.html` و`assets` وملفات PWA).

هذا الملف يضم واجهة التطبيق وملفات التنسيق والصور المحلية في صفحة واحدة. فتح `docs/index.html` مباشرة عبر `file://` يعرض الواجهة فقط؛ المتصفح يمنعها من تحميل البيانات. للتطوير شغّل `npm run dev` ثم افتح العنوان المحلي الذي يظهر في الطرفية.

تحميل المنشورات والأقسام والمحافظات والإدارة يتطلب خادم Darajati الخلفي وقاعدة بياناته. GitHub Pages يستضيف ملفات ثابتة فقط ولا يشغّل الخادم أو قاعدة البيانات. لاستضافة الواجهة الثابتة منفصلة عن الخلفية، عيّن `VITE_API_BASE_URL` في بيئة البناء إلى عنوان خادم Darajati، ثم شغّل `npm run build:single` وانشر `docs`. يجب أن يسمح الخادم بطلبات CORS من نطاق الواجهة وأن يدعم بيانات الاعتماد عند الحاجة. اترك المتغير فارغاً إذا كانت الواجهة والخلفية على النطاق نفسه.

تُحفظ بيانات التصفح العامة التي جرى تحميلها سابقاً في التخزين المحلي للمتصفح وتظل متاحة دون اتصال. عند تعذر الخلفية مع بقاء الإنترنت، يوضح التطبيق أن الخادم غير متاح ويتيح إعادة المحاولة؛ لا يعني ذلك أن الإنترنت انقطع.


## Railway

???? ????? ???????? ???? ????????: [RAILWAY_DEPLOY.md](./RAILWAY_DEPLOY.md). ???? ??? ?????? ????? ??????.
