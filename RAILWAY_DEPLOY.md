# نشر دراجتي على Railway

مصدر النشر هو فرع `main` في مستودع `alimohzk31-cyber/Darajati`. استخدم جذر المستودع والخدمة الحالية `Darajati` في مشروع `responsible-fulfillment`.

يبني Dockerfile الواجهة والخادم باستخدام Node 22. يشغّل `npm start` خادم Express الذي يقدّم الواجهة من `dist` ويخدم `/api` و`/uploads` من النطاق نفسه. يعرّف `railway.json` فحص الجاهزية في `/api/health`. يستمع الخادم إلى المنفذ الذي يحدده Railway عبر `PORT`.

## إعدادات الخدمة الحالية

| المتغير | القيمة أو المصدر |
| --- | --- |
| `DATABASE_URL` | رابط PostgreSQL الخاص بالمشروع الأصلي، من أسرار الخدمة الحالية |
| `SUPABASE_URL` | `https://wzvjblnejhmhuwrjbgug.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | مفتاح Storage الخاص بالخادم، من أسرار الخدمة الحالية |
| `SUPABASE_MEDIA_BUCKET` | `darajati-media` |
| `APP_URL` | `https://darajati.up.railway.app` |
| `SUPABASE_CA_PATH` | المسار الافتراضي `supabase-root.crt` المرفق بالصورة |
| `NODE_ENV` | `production` في صورة التشغيل |

اترك `VITE_API_BASE_URL` فارغاً لبناء Railway الموحّد. التطبيق يستخدم صلاحيات الإدارة الحالية، ويفحص إذن عرض الملف قبل قراءته من Storage. النشر المعتاد لا يحتاج إلى ترحيل البيانات أو استعادتها أو تعيين رمز إدارة جديد.

## النشر اليدوي

من الخدمة الحالية اختر نشر أحدث تثبيت من `main` عند جاهزيتك. بعد نجاح فحص الجاهزية افتح [دراجتي](https://darajati.up.railway.app/) وتحقق من ظهور الإعلانات والصور. تحتفظ Railway بالقيم السرية في متغيرات الخدمة. ملف `.env.example` مرجع لأسماء المتغيرات.
