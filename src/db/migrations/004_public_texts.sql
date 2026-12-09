-- Remove setup/placeholder wording from public pages. Only the untouched seeded texts are changed;
-- pages already edited by the newsroom keep their content.
UPDATE pages SET body = replace(body, ' يمكن تعديل هذا النص من لوحة الإدارة.', ''),
  updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  WHERE slug = 'editorial-team' AND body LIKE '%يمكن تعديل هذا النص من لوحة الإدارة.%';

UPDATE pages SET body = '<p>لا يضع موقع MBNNEWS ملفات تعريف ارتباط على أجهزة القراء، ولا يستعمل ملفات تتبّع إعلانية.</p><p>تُحفظ بعض التفضيلات على جهازك فقط (مثل الوضع الليلي وإخفاء إشعار التثبيت) ويمكنك حذفها من إعدادات المتصفح. يُستعمل ملف ارتباط واحد لتسجيل دخول فريق التحرير إلى لوحة الإدارة.</p>',
  updated_at = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  WHERE slug = 'cookies' AND body = '<p>يستعمل الموقع ملفات تعريف ارتباط ضرورية فقط لحماية النماذج من الإساءة ولتسجيل دخول الطاقم. لا نستعمل ملفات تتبّع إعلانية.</p>';
