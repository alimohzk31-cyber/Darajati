# نشر دراجتي على GitHub وRailway

هذه النسخة تشغّل واجهة React وواجهات API ورفع الوسائط من خادم Express واحد. SQLite تبقى كما هي لتجنّب تغيير بياناتك، ويحفظ Railway Volume قاعدة البيانات والصور والفيديو والجلسات والإعدادات. لا يتطلب التطبيق الحالي Supabase أو Gemini أو DATABASE_URL. مجلد supabase القديم محفوظ للتوثيق ولم يُحذف.

## 1. الملفات التي ترفعها

شغّل `npm run prepare:upload` ثم ارفع **محتويات** المجلد الناتج تحت `release/` إلى جذر مستودع GitHub. يحتوي على نسخة المصدر اللازمة فقط، وقائمة `UPLOAD_FILES.txt`. لا ترفع المجلد الأب نفسه. لا ترفع ملف ZIP وحده لأن Railway يحتاج ملفات المصدر المفكوكة.

القائمة: `src/`، `server/`، `scripts/`، `public/`، `supabase/`، `server.ts`، `package.json`، `package-lock.json`، `index.html`، `tsconfig.json`، `vite.config.ts`، `metadata.json`، `README.md`، `RAILWAY_DEPLOY.md`، `Dockerfile`، `railway.json`، `.gitignore`، `.dockerignore`، `.env.example`.

استبعد `.env` وجميع ملفات البيئة الخاصة، `node_modules/`، `data/`، `uploads/`، `private-backups/`، `.test-production/`، `release/`، `dist/`، `build/`، `dev-dist/`، `docs/`، `github-pages/`، السجلات، ملفات SQLite ومفاتيح وشهادات خاصة. الملفات القديمة بقيت محلياً. استخدم npm وpackage-lock.json؛ ملف bun.lock القديم لم يعد مطلوباً للنشر.

**الرفع اليدوي عبر موقع GitHub لا يطبّق .gitignore تلقائياً**، لذلك ارفع محتويات نسخة release فقط، بما فيها الملفات التي تبدأ بنقطة. راجع عدم وجود .env أو قاعدة بيانات قبل جعل المستودع عاماً.

## 2. اختبار محلي

استخدم Node 22.12 أو أحدث ضمن الإصدار 22:

```powershell
npm.cmd ci
npm.cmd run lint
npm.cmd run build
npm.cmd run test:production
npm.cmd start
```

افتح http://localhost:3000. يقرأ الخادم .env محلياً، فاحتفظ به على جهازك. لتجربة منفذ آخر اضبط `$env:PORT="3100"`. نسخة الإنتاج المبنية تشغّل `build/server.mjs` ولا تحتاج tsx عند التشغيل. Dockerfile يبني الواجهة والخادم باستخدام Node 22 ثم يستبعد أدوات التطوير. البناء داخل Docker يعمل تلقائياً في Railway؛ لا تضف أمر بناء مخصصاً فوق Dockerfile.

## 3. إعداد Railway قبل استقبال مستخدمين

1. أنشئ مستودع GitHub وارفع الملفات السابقة.
2. أنشئ مشروع Railway وخدمة فارغة، ثم اربط GitHub من Source / Connect Repo. يمكنك أيضاً استخدام Deploy from GitHub Repo؛ إن بدأ نشر أولي قبل إضافة Volume فسيفشل عمداً لحماية البيانات.
3. أضف Volume إلى **خدمة التطبيق نفسها** واجعل Mount Path يساوي `/data`.
4. أضف المتغيرات الآتية في Variables. لا ترفعها إلى GitHub.

| المتغير | القيمة |
|---|---|
| NODE_ENV | production |
| DATABASE_PATH | /data/darajati.db |
| UPLOADS_DIR | /data/uploads |
| ADMIN_PIN | عبارة سرية خاصة بك، 6–128 محرفاً، ويفضل طويلة وعشوائية |
| APP_URL | رابط HTTPS العام بعد توليده |

Railway يحقن PORT وRAILWAY_VOLUME_MOUNT_PATH تلقائياً؛ لا تضبطهما يدوياً. اترك VITE_API_BASE_URL فارغاً لأن الواجهة وAPI على نفس النطاق. لا تضع أسراراً في أي متغير VITE_*.

**تنبيه لسلوك موجود مسبقاً:** ADMIN_PIN يعيد ضبط رمز الإدارة المخزن عند كل تشغيل. إذا غيّرت الرمز من لوحة الإدارة، حدّث ADMIN_PIN في Railway بالقيمة نفسها كي لا يعود الرمز السابق بعد إعادة التشغيل. اختيار قيمة جديدة في Railway يغيّر رمز الإدارة فقط ولا يحذف المنشورات.

## 4. نقل بياناتك الحالية بصورة خاصة

قاعدة البيانات والصور **لا تنتقل عبر GitHub**. انقلها إلى Volume قبل أول تشغيل ناجح وقبل فتح الموقع للناس:

1. أوقف الكتابة إلى التطبيق المحلي أثناء أخذ النسخة (أوقف خادم التطوير).
2. شغّل `npm.cmd run backup`. ستظهر وجهة جديدة تحت `private-backups/` تحتوي `darajati.db` و`uploads/`. استخدم نسخة اكتملت بنجاح؛ لا تستخدم أي مجلد ناتج عن محاولة فاشلة.
3. ثبّت Railway CLI الحالي، ثم نفّذ `railway login` و`railway link` لاختيار المشروع والبيئة والخدمة الصحيحة.
4. قبل تشغيل التطبيق البعيد، نفّذ الأوامر التالية، مع استبدال BACKUP بالمسار الفعلي للنسخة الناجحة:

```powershell
railway volume files upload "BACKUP/darajati.db" /darajati.db
railway volume files upload "BACKUP/uploads" /uploads
railway volume files list /
```

مسارات CLI نسبية إلى جذر Volume؛ `/darajati.db` هنا يصبح `/data/darajati.db` داخل الخادم. لا تستخدم `--overwrite`. إذا وجدت قاعدة بيانات بعيدة موجودة فتوقف عن الاستيراد؛ لا تستبدلها لأن فيها بيانات محتملة. احتفظ بنسخة بعيدة ثم خطط للدمج قبل أي استبدال. لا تنسخ ملف SQLite المفتوح منفرداً من data/، فقد تكون أحدث البيانات في WAL؛ أمر backup يستخدم SQLite backup API.

بديل تفاعلي: `railway volume browse /` لرفع الملفات بشكل خاص. لا تشارك رابطاً عاماً للنسخ الاحتياطية. بعد النقل تأكد من وجود الصور داخل `/uploads/images/` والفيديو داخل `/uploads/videos/` بالنسبة لجذر Volume.

## 5. التشغيل والرابط العام

1. انشر الخدمة. `railway.json` يستخدم Dockerfile و`npm start` وفحص `/api/health`. الخادم يستمع على `0.0.0.0` وعلى PORT الممنوح تلقائياً.
2. اضبط نسخة تشغيل واحدة لهذه البنية، وتأكد من تعطيل Serverless / App Sleeping ليبقى الخادم مشغلاً باستمرار. اختر خطة وموارد تكفي الاستخدام والتخزين.
3. بعد نجاح النشر افتح Settings → Networking → Public Networking → Generate Domain. استخدم المنفذ الذي اكتشفه Railway من PORT.
4. ضع الرابط الناتج `https://...up.railway.app` في APP_URL وأعد النشر. افحص `/api/health` ثم جرّب الدخول إلى الإدارة ورفع إعلان وصورة والموافقة عليه من هاتف آخر.
5. أعد تشغيل الخدمة وتأكد من بقاء الإعلان والصورة. فعّل النسخ الاحتياطية للـVolume واحتفظ بنسخ خاصة خارج Railway أيضاً، واختبر الاستعادة دورياً. التخزين الدائم لا يحل محل النسخ الاحتياطي.

قد توجد فترة انقطاع قصيرة عند إعادة نشر خدمة لها Volume. النمو مستقبلاً إلى عدة نسخ خادم يحتاج انتقالاً مخططاً إلى قاعدة مشتركة وتخزين وسائط مشترك؛ لا تضف نسخاً متعددة لهذه النسخة من SQLite.

## البيانات والحسابات

الموجود حالياً: حساب/جلسات إدارة ورمز إدارة، ورمز ملكية لكل إعلان. لا يوجد تسجيل حسابات عامة بالبريد وكلمة المرور في التطبيق الحالي. هذه التجهيزات تحفظ النظام الموجود ولم تضف أو تستبدل نظام الحسابات. المفضلة والمسودات ورموز الملكية محفوظة محلياً في المتصفح؛ الانتقال من localhost إلى النطاق العام لا ينقل تخزين المتصفح تلقائياً. احتفظ برموز إدارة المنشورات الحالية لاستعادة ملكيتها. البيانات الموجودة في قاعدة SQLite تنتقل بالنسخة الخاصة السابقة.

## المراجع الرسمية

- [التخزين الدائم ووقت تركيب Volume](https://docs.railway.com/volumes)
- [رفع ملفات Volume باستخدام CLI](https://docs.railway.com/cli/volume)
- [إنشاء نطاق عام](https://docs.railway.com/networking/domains/working-with-domains)
- [فحص صحة النشر وPORT](https://docs.railway.com/deployments/healthchecks)
- [إعداد Serverless](https://docs.railway.com/pricing/cost-control)
