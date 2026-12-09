# MBNNEWS — جريدة إلكترونية مغربية

موقع جريدة إلكترونية عامة يركّز على أخبار المغرب وجهاته ويغطي الأخبار الدولية، مع لوحة إدارة تحرير كاملة.

- **الخادم:** Node.js 22 + Express 5، قوالب EJS تُعرض من الخادم (مناسبة للفهرسة).
- **قاعدة البيانات:** PostgreSQL (في الإنتاج: Neon عبر `DATABASE_URL`؛ محليًا وفي الاختبارات: PostgreSQL مدمج PGlite دون خادم) مع ترحيلات، وبحث نصي كامل (tsvector) مع تطبيع عربي (الهمزات، التاء المربوطة، «ال» التعريف…).
- **الملفات والصور:** تُخزَّن داخل قاعدة البيانات نفسها (جدول `media_files`) وتُقدَّم من `/uploads/…` مع تخزين مؤقت طويل.
- **تطبيق على الهاتف (PWA):** قابل للتثبيت على الشاشة الرئيسية، يعمل بملء الشاشة، شريط تنقل سفلي على الهاتف، وقراءة الصفحات التي فُتحت سابقًا دون اتصال.
- **الوسائط:** رفع عبر Multer، وتوليد أحجام متعددة WebP بـ Sharp (`srcset`) مع تحميل مؤجل.
- **الخطوط:** Noto Kufi Arabic وNoto Naskh Arabic مستضافة محليًا (لا اتصال خارجي).

## المحتويات

| المكوّن | الموقع |
|---|---|
| الواجهة العامة (المسارات) | `src/routes/public.js`، `src/routes/forms.js`، `src/routes/feeds.js` |
| لوحة الإدارة | `src/routes/admin/*` |
| منطق المقالات ومسار التحرير والجدولة والبحث | `src/services/articles.js` |
| الرئيسية والإعدادات والعاجل | `src/services/site.js` |
| المصادقة والأدوار وCSRF | `src/lib/auth.js` |
| قاعدة البيانات والترحيلات | `src/db/`، `src/db/migrations/*.sql` |
| القوالب | `src/views/` (العامة) و`src/views/admin/` |
| الأنماط والسكربتات | `public/css`، `public/js` |
| أوامر الإدارة | `scripts/` |
| الاختبارات | `test/app.test.js` |

## التشغيل محليًا

المتطلبات: **Node.js 22.13 أو أحدث** (لا حاجة لخادم قاعدة بيانات محليًا: يُستعمل PGlite في `./data/pgdata`؛ أو ضع `DATABASE_URL` لاستعمال PostgreSQL حقيقي).

```bash
npm install
cp .env.example .env          # ثم عدّل القيم (SESSION_SECRET على الأقل)
npm run migrate               # إنشاء الجداول + الأقسام والجهات الـ12 والمدن والصفحات وترتيب الرئيسية
npm run create-admin -- --email you@example.com --name "اسمك" --password "كلمة-مرور-قوية-123"
npm run seed:demo             # اختياري: بيانات تجريبية مميّزة بـ [تجريبي]
npm run dev                   # http://localhost:3000  — لوحة الإدارة: /admin
```

- `create-admin` بدون معاملات يطرح الأسئلة تفاعليًا، ويمكن تمرير `--role chief|editor|journalist`. تشغيله على بريد موجود يعيد تعيين كلمة المرور.
- البيانات التجريبية تنشئ حسابات: `demo-chief@mbnnews.test` و`demo-editor@…` و`demo-journalist@…` بكلمة المرور `Demo-Pass-2026` (قابلة للتغيير عبر `DEMO_PASSWORD`).
- **قبل الإطلاق:** `npm run demo:remove` يحذف كل المواد والوسائط والحسابات والملفات والوسوم والطلبات التجريبية (المعلَّمة `is_demo`) دون المساس بالبنية الأساسية أو المحتوى الحقيقي.

### الاختبارات

```bash
npm test
```
تغطي: إنشاء مسودة ← إرسال للمراجعة ← إعادتها بملاحظات ← تعديلها ← اعتمادها ← جدولتها بتوقيت المغرب ← نشرها تلقائيًا ← ظهورها في القسم والقسم الأب والجهة والمدينة والبحث وRSS وخريطة الموقع ← تصحيحها بملاحظة ظاهرة وتغيير الرابط (تحويل 301) ← إلغاء نشرها واختفاؤها. وكذلك صلاحيات الأدوار، وCSRF، ونماذج التواصل وصندوق الطلبات، واشتراك النشرة وتأكيده وإلغاؤه، وقيود رفع الملفات، والأخبار العاجلة، وصفحات الخطأ والحالات الفارغة.
تعمل الاختبارات على قاعدة بيانات مؤقتة ولا تلمس بياناتك.

## الأدوار والصلاحيات (تُفحص على الخادم في كل عملية)

| الدور | الصلاحيات |
|---|---|
| صحفي | إنشاء مسوداته وتعديلها (في حالتي «مسودة» و«بحاجة إلى تعديلات») وإرسالها للمراجعة، رفع الوسائط، معاينة مواده |
| محرر | + مراجعة كل المواد، إعادتها بملاحظات، اعتمادها، إدارة الوسوم والملفات المفتوحة وصندوق الطلبات وحذف الوسائط |
| رئيس التحرير | + النشر والجدولة وإلغاء النشر والأرشفة، تعديل المواد المنشورة وتصحيحها، استعادة النسخ، الأقسام والجهات والمدن والكتّاب، ترتيب الرئيسية، العاجل، الصفحات، النشرة، سجل الإجراءات |
| مدير النظام | + المستخدمون، القوائم، الإعدادات، إعادة التوجيه |

مسار العمل: `مسودة → قيد المراجعة → (بحاجة إلى تعديلات ↔) → معتمدة → مجدولة/منشورة → مؤرشفة`.
المواد المجدولة تُنشر تلقائيًا (فحص كل `SCHEDULER_INTERVAL_SEC` ثانية)؛ يُدخل وقت الجدولة بتوقيت المغرب (`Africa/Casablanca` مع مراعاة تغيير الساعة) ويُخزَّن بالتوقيت العالمي.

## ما تتضمنه الجريدة

- **الأقسام** الاثنا عشر بأقسامها الفرعية، قابلة للإضافة والتعديل وإعادة الترتيب (`/admin/m/sections`). كل مادة: قسم رئيسي + أقسام إضافية + وسوم + جهات + مدن، برابط أساسي واحد `/news/{id}-{slug}`.
- **الرئيسية:** مساحات يتحكم المحرر في ترتيبها وتفعيلها ومحتواها (`/admin/home`): الخبر الرئيسي، آخر الأخبار، المغرب فدقيقة، شنو كيعني ليك؟، اختار جهتك، الملفات المفتوحة، أقسام، أنواع محتوى، ميديا.
- **الصفحات:** آخر الأخبار (تصفية بالقسم والتاريخ)، القسم والقسم الفرعي، الجهة والمدينة، المقال، الملف المفتوح بتسلسل زمني، أنواع المحتوى `/type/...`، ميديا `/media`، الكاتب، الوسم، البحث المتقدم، الأرشيف بالسنة/الشهر/اليوم، الصفحات الثابتة، نماذج التواصل الخمسة، النشرة، صفحات الخطأ.
- **SEO:** روابط ثابتة وأساسية، تحويل 301 تلقائي عند تغيير الرابط، Open Graph وTwitter Cards، بيانات `NewsArticle`/`OpinionNewsArticle`، `/sitemap.xml`، `/robots.txt`، `/rss.xml` و`/section/{slug}/rss.xml`.
- **الأمان:** كلمات مرور scrypt، جلسات في قاعدة البيانات بملفات تعريف HttpOnly، CSRF لكل النماذج، تنظيف HTML الغني (sanitize-html) مع قائمة بيضاء للتضمين، CSP عبر Helmet، تقييد أنواع وأحجام الملفات وفحص محتواها، الحد من محاولات الدخول وإرسال النماذج، فخ للبوتات، منع الزوار من المسودات والمجدولة والمعاينات (المعاينة تتطلب حساب طاقم وتحمل `noindex`).

## إعداد البريد

في `.env`:
```
MAIL_TRANSPORT=smtp
MAIL_FROM="MBNNEWS <no-reply@your-domain.ma>"
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=0
SMTP_USER=...
SMTP_PASS=...
NOTIFY_EMAIL=redaction@your-domain.ma   # اختياري: إشعار بكل طلب تواصل
```
مع `MAIL_TRANSPORT=log` تُطبع الرسائل في سجل الخادم (مناسب للتطوير). زر «إرسال رسالة اختبار» في `/admin/settings` يتحقق من الإعداد.

## إعداد الوسائط

- تُحفظ الملفات (الأصل والنسخ المصغّرة) داخل قاعدة البيانات في جدول `media_files`، وتُقدَّم من `/uploads/` (مع دعم Range للفيديو والصوت).
- الأنواع المسموحة: JPG/PNG/WebP/GIF، MP4/WebM، MP3/M4A/OGG/WAV، PDF، VTT (ترجمات). SVG والملفات التنفيذية مرفوضة.
- الحدود: `MAX_UPLOAD_MB` (عام) و`MAX_IMAGE_MB` (الصور). تُحوَّل الصور إلى WebP بعرض أقصى 2400px مع نسخ 320/640/1024/1600 وتُزال بيانات EXIF.
- انتبه لحجم قاعدة البيانات (خطة Neon المجانية محدودة الحجم): للفيديوهات الطويلة يُفضَّل التضمين من YouTube/Vimeo.
- على Vercel: الحد الأقصى لحجم الطلب 4.5 ميغابايت، لذا اضبط `MAX_UPLOAD_MB=4`.

## النشر

### على Vercel + Neon (المعتمد حاليًا)

- نقطة الدخول: `api/index.js` (تطبيق Express كامل كدالة واحدة)، والإعداد في `vercel.json` (المنطقة `fra1` قرب Neon فرانكفورت).
- متغيرات البيئة على Vercel: `DATABASE_URL` (سلسلة اتصال Neon)، `SESSION_SECRET` (32 حرفًا+)، `SITE_URL`، `NODE_ENV=production`، `TRUST_PROXY=1`، `MAX_UPLOAD_MB=4`، `CRON_SECRET`، وإعدادات `SMTP_*` عند الحاجة.
- الترحيلات وبنية الأقسام تُطبَّق تلقائيًا عند أول تشغيل (مع قفل يمنع التكرار). يمكن تشغيلها يدويًا: `DATABASE_URL=... npm run migrate`.
- إنشاء مدير: `DATABASE_URL=... npm run create-admin -- --email ... --name ... --password ...`.
- النشر المجدول: يُفحص تلقائيًا مع الطلبات الواردة (كل 30 ثانية على الأكثر)، إضافة إلى Vercel Cron على `/cron/publish` (مرة يوميًا في الخطة المجانية).

### على خادم Linux (systemd + Nginx)

```bash
git clone <repo> /srv/mbnnews && cd /srv/mbnnews
npm ci --omit=dev
cp .env.example .env   # NODE_ENV=production، SITE_URL=https://your-domain.ma، SESSION_SECRET طويل، TRUST_PROXY=1، SMTP_*
npm run migrate
npm run create-admin
```

`/etc/systemd/system/mbnnews.service`:
```ini
[Unit]
Description=MBNNEWS
After=network.target
[Service]
WorkingDirectory=/srv/mbnnews
ExecStart=/usr/bin/npm start
Restart=always
User=www-data
Environment=NODE_ENV=production
[Install]
WantedBy=multi-user.target
```

Nginx (مع شهادة TLS من Let's Encrypt):
```nginx
server {
  server_name your-domain.ma;
  client_max_body_size 60m;
  location / { proxy_pass http://127.0.0.1:3000; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
}
```

### عبر Docker

```bash
docker build -t mbnnews .
docker run -d --name mbnnews -p 3000:3000 --env-file .env \
  -e NODE_ENV=production -e DATABASE_URL=postgres://... mbnnews
docker exec -it mbnnews npm run create-admin
```

### النسخ الاحتياطي

```bash
pg_dump "$DATABASE_URL" -Fc -f backup-$(date +%F).dump   # يشمل المقالات والصور والملفات
```

> في Neon يمكن أيضًا الاعتماد على الاستعادة الزمنية (Point-in-time restore) والفروع (branches).

## ميزات الترقية (الأداء، السيو، تجربة القارئ)

- **تخزين مؤقت على الـCDN:** الصفحات العامة للزوار تُرسل `s-maxage=60, stale-while-revalidate=600` ولا تضع أي كوكي للزائر؛ صفحات الطاقم والأخطاء `no-store`. بيانات القالب (الإعدادات، القوائم، العاجل) في ذاكرة مؤقتة قصيرة تُمسح عند أي تعديل في لوحة التحرير.
- **حماية CSRF:** الطاقم برمز الجلسة داخل `/admin`، والزوار بفحص `Origin/Referer` من نفس الموقع.
- **تحديد معدل الطلبات** (الدخول والنماذج) محفوظ في جدول `rate_limits` فيعمل عبر كل نسخ الخادم.
- **السيو:** خريطة أخبار Google في `/news-sitemap.xml` (آخر 48 ساعة)، و`BreadcrumbList` للمقالات، و`WebSite/SearchAction` للرئيسية.
- **للقارئ:** وضع ليلي (تلقائي أو بالزر)، شريط تقدّم القراءة، مدة القراءة، عدّاد قراءات وقائمة «الأكثر قراءة»، زر واتساب.
- **تنبيهات العاجل (Web Push):** عيّن `VAPID_PUBLIC_KEY` و`VAPID_PRIVATE_KEY` (`npx web-push generate-vapid-keys`) و`VAPID_SUBJECT`. يظهر زر الجرس للزوار، وعند إنشاء خبر عاجل فعّل خيار «إرسال تنبيه فوري».

## قائمة التحقق قبل الإطلاق

1. `npm run demo:remove`
2. `NODE_ENV=production` و`SESSION_SECRET` (32 حرفًا على الأقل) و`SITE_URL` الصحيح و`TRUST_PROXY=1` خلف Nginx.
3. ضبط SMTP واختبار الإرسال من الإعدادات.
4. تعديل نصوص الصفحات الثابتة (من نحن، هيئة التحرير، السياسات) ومعلومات التواصل والشبكات الاجتماعية.
5. إنشاء حسابات الطاقم وربطها بالكتّاب.
6. تسجيل `https://your-domain.ma/sitemap.xml` في أدوات مشرفي المواقع.
