'use strict';
// Base editorial structure (idempotent): sections, regions & cities, static pages, homepage blocks, menus
const { q } = require('./index');

const SECTIONS = [
  ['المغرب', 'morocco', 'السياسة والمؤسسات والسياسات العمومية والعدالة', [['السياسة', 'politics'], ['المؤسسات', 'institutions'], ['السياسات العمومية', 'public-policy'], ['العدالة', 'justice']]],
  ['الجهات', 'regions', 'أخبار جهات المغرب الاثنتي عشرة ومدنها', []],
  ['الاقتصاد', 'economy', 'الأسواق والأسعار والشغل والمقاولات والاستثمار', [['الأسواق', 'markets'], ['الأسعار', 'prices'], ['الشغل', 'jobs'], ['المقاولات', 'business'], ['الاستثمار', 'investment']]],
  ['المجتمع', 'society', 'التعليم والصحة والأسرة والخدمات العمومية', [['التعليم', 'education'], ['الصحة', 'health'], ['الأسرة', 'family'], ['الخدمات العمومية', 'public-services']]],
  ['الرياضة', 'sports', 'كرة القدم والمنتخبات والأندية وسائر الرياضات', [['كرة القدم', 'football'], ['المنتخبات', 'national-teams'], ['الأندية', 'clubs'], ['رياضات أخرى', 'other-sports']]],
  ['الثقافة والفنون', 'culture', 'التراث والأدب والسينما والموسيقى والفعاليات', [['التراث', 'heritage'], ['الأدب', 'literature'], ['السينما', 'cinema'], ['الموسيقى', 'music'], ['الفعاليات', 'events']]],
  ['علوم وتكنولوجيا', 'science-tech', 'العلوم والابتكار والرقمنة', [['العلوم', 'science'], ['الابتكار', 'innovation'], ['الرقمنة', 'digital']]],
  ['البيئة والمناخ', 'environment', 'الماء والطاقة والفلاحة والتغير المناخي', [['الماء', 'water'], ['الطاقة', 'energy'], ['الفلاحة', 'agriculture'], ['التغير المناخي', 'climate-change']]],
  ['العالم', 'world', 'الأخبار الدولية', [['المغرب العربي', 'maghreb'], ['إفريقيا', 'africa'], ['الشرق الأوسط', 'middle-east'], ['باقي العالم', 'rest-of-world']]],
  ['مغاربة العالم', 'diaspora', 'أخبار الجالية وخدماتها ومبادراتها', [['أخبار الجالية', 'diaspora-news'], ['خدمات', 'diaspora-services'], ['مبادرات', 'diaspora-initiatives']]],
  ['الرأي', 'opinion', 'أعمدة ومقالات رأي وافتتاحيات', [['أعمدة', 'columns'], ['مقالات رأي', 'op-eds'], ['افتتاحيات', 'editorials']]],
  ['ميديا', 'media', 'فيديوهات ومعارض صور ومواد صوتية', [['فيديو', 'videos'], ['صور', 'photos'], ['صوت', 'podcasts']]],
];

const REGIONS = [
  ['طنجة-تطوان-الحسيمة', 'tanger-tetouan-al-hoceima', [['طنجة', 'tanger'], ['تطوان', 'tetouan'], ['الحسيمة', 'al-hoceima'], ['العرائش', 'larache'], ['شفشاون', 'chefchaouen'], ['المضيق-الفنيدق', 'mdiq-fnideq'], ['وزان', 'ouezzane']]],
  ['الشرق', 'oriental', [['وجدة', 'oujda'], ['الناظور', 'nador'], ['بركان', 'berkane'], ['تاوريرت', 'taourirt'], ['جرادة', 'jerada'], ['فجيج', 'figuig'], ['الدريوش', 'driouch']]],
  ['فاس-مكناس', 'fes-meknes', [['فاس', 'fes'], ['مكناس', 'meknes'], ['تازة', 'taza'], ['إفران', 'ifrane'], ['صفرو', 'sefrou'], ['الحاجب', 'el-hajeb'], ['مولاي يعقوب', 'moulay-yacoub']]],
  ['الرباط-سلا-القنيطرة', 'rabat-sale-kenitra', [['الرباط', 'rabat'], ['سلا', 'sale'], ['القنيطرة', 'kenitra'], ['تمارة', 'temara'], ['الخميسات', 'khemisset'], ['سيدي قاسم', 'sidi-kacem'], ['سيدي سليمان', 'sidi-slimane']]],
  ['بني ملال-خنيفرة', 'beni-mellal-khenifra', [['بني ملال', 'beni-mellal'], ['خنيفرة', 'khenifra'], ['خريبكة', 'khouribga'], ['الفقيه بن صالح', 'fquih-ben-salah'], ['أزيلال', 'azilal']]],
  ['الدار البيضاء-سطات', 'casablanca-settat', [['الدار البيضاء', 'casablanca'], ['المحمدية', 'mohammedia'], ['سطات', 'settat'], ['الجديدة', 'el-jadida'], ['برشيد', 'berrechid'], ['بنسليمان', 'benslimane'], ['سيدي بنور', 'sidi-bennour'], ['النواصر', 'nouaceur'], ['مديونة', 'mediouna']]],
  ['مراكش-آسفي', 'marrakech-safi', [['مراكش', 'marrakech'], ['آسفي', 'safi'], ['الصويرة', 'essaouira'], ['قلعة السراغنة', 'kelaat-sraghna'], ['شيشاوة', 'chichaoua'], ['الحوز', 'al-haouz'], ['اليوسفية', 'youssoufia'], ['الرحامنة', 'rehamna']]],
  ['درعة-تافيلالت', 'draa-tafilalet', [['الرشيدية', 'errachidia'], ['ورزازات', 'ouarzazate'], ['تنغير', 'tinghir'], ['زاكورة', 'zagora'], ['ميدلت', 'midelt']]],
  ['سوس-ماسة', 'souss-massa', [['أكادير', 'agadir'], ['إنزكان', 'inezgane'], ['تارودانت', 'taroudant'], ['تيزنيت', 'tiznit'], ['طاطا', 'tata'], ['اشتوكة آيت باها', 'chtouka-ait-baha']]],
  ['كلميم-واد نون', 'guelmim-oued-noun', [['كلميم', 'guelmim'], ['طانطان', 'tan-tan'], ['سيدي إفني', 'sidi-ifni'], ['أسا الزاك', 'assa-zag']]],
  ['العيون-الساقية الحمراء', 'laayoune-sakia-el-hamra', [['العيون', 'laayoune'], ['بوجدور', 'boujdour'], ['طرفاية', 'tarfaya'], ['السمارة', 'smara']]],
  ['الداخلة-وادي الذهب', 'dakhla-oued-ed-dahab', [['الداخلة', 'dakhla'], ['أوسرد', 'aousserd']]],
];

const PAGES = [
  ['about', 'من نحن', `<p>MBNNEWS جريدة إلكترونية مغربية عامة، تُعنى بأخبار المغرب وجهاته، وتغطي الأخبار الدولية ومختلف المجالات: السياسة والاقتصاد والمجتمع والرياضة والثقافة والعلوم والبيئة.</p><p>نلتزم بالدقة والتوازن والاستقلالية، ونفصل بوضوح بين الخبر والرأي، ونصحّح أخطاءنا بشفافية.</p>`],
  ['editorial-team', 'هيئة التحرير', '<p>تتكون هيئة تحرير MBNNEWS من صحفيين ومحررين متخصصين يعملون تحت إشراف رئيس التحرير.</p>'],
  ['editorial-policy', 'سياسة التحرير', '<h2>مبادئنا</h2><ul><li>الدقة: نتحقق من المعلومات من مصدرين مستقلين على الأقل كلما أمكن.</li><li>التوازن: نمنح الأطراف المعنية فرصة الرد.</li><li>الاستقلالية: لا يؤثر المعلنون أو الشركاء على قراراتنا التحريرية.</li><li>الفصل بين الخبر والرأي: نميّز مقالات الرأي والافتتاحيات بوضوح.</li><li>حماية المصادر: نحافظ على سرية مصادرنا وفق القانون.</li></ul>'],
  ['corrections-policy', 'سياسة التصحيح', '<p>عندما نرتكب خطأً جوهريًا نصححه في أسرع وقت ممكن، ونضيف ملاحظة تصحيح ظاهرة أسفل عنوان المادة توضح طبيعة التصحيح وتاريخه.</p><p>لطلب تصحيح أو ممارسة حق الرد استعمل <a href="/correction">نموذج طلب التصحيح</a> أو <a href="/right-of-reply">نموذج حق الرد</a>.</p>'],
  ['privacy', 'سياسة الخصوصية', '<p>نجمع الحد الأدنى من البيانات الشخصية اللازمة لتقديم خدماتنا (النشرة البريدية ونماذج التواصل)، ولا نبيعها لأي طرف. تُعالَج البيانات وفق القانون 09.08 المتعلق بحماية الأشخاص الذاتيين تجاه معالجة المعطيات ذات الطابع الشخصي.</p><p>يمكنك طلب الولوج إلى بياناتك أو تصحيحها أو حذفها عبر <a href="/contact">صفحة الاتصال</a>.</p>'],
  ['terms', 'شروط الاستخدام', '<p>جميع المواد المنشورة على MBNNEWS محمية بحقوق المؤلف. يُسمح بالاقتباس القصير مع ذكر المصدر ورابط المادة. يُمنع إعادة النشر الكامل دون إذن مكتوب.</p>'],
  ['cookies', 'سياسة ملفات تعريف الارتباط', '<p>لا يضع موقع MBNNEWS ملفات تعريف ارتباط على أجهزة القراء، ولا يستعمل ملفات تتبّع إعلانية.</p><p>تُحفظ بعض التفضيلات على جهازك فقط (مثل الوضع الليلي وإخفاء إشعار التثبيت) ويمكنك حذفها من إعدادات المتصفح. يُستعمل ملف ارتباط واحد لتسجيل دخول فريق التحرير إلى لوحة الإدارة.</p>'],
];

async function seedBase() {
  if (await q.val('SELECT COUNT(*) FROM sections') > 0) return false;
  await q.tx(async () => {
    for (const [i, [name, slug, desc, children]] of SECTIONS.entries()) {
      const id = (await q.run('INSERT INTO sections(name, slug, description, position) VALUES (?,?,?,?)', name, slug, desc, i + 1)).lastInsertRowid;
      for (const [j, [cn, cs]] of children.entries()) await q.run('INSERT INTO sections(name, slug, parent_id, position, in_menu) VALUES (?,?,?,?,1)', cn, cs, id, j + 1);
    }
    for (const [i, [name, slug, cities]] of REGIONS.entries()) {
      const id = (await q.run('INSERT INTO regions(name, slug, position) VALUES (?,?,?)', name, slug, i + 1)).lastInsertRowid;
      for (const [j, [cn, cs]] of cities.entries()) await q.run('INSERT INTO cities(region_id, name, slug, position) VALUES (?,?,?,?)', id, cn, cs, j + 1);
    }
    for (const [i, [slug, title, body]] of PAGES.entries()) await q.run('INSERT OR IGNORE INTO pages(slug, title, body, position) VALUES (?,?,?,?)', slug, title, body, i + 1);
    const ids = Object.fromEntries((await q.all('SELECT slug, id FROM sections')).map((r) => [r.slug, r.id]));
    const sid = (slug) => ids[slug];
    const blocks = [
      ['hero', 'الخبر الرئيسي', null, null, 5], ['latest', 'آخر الأخبار', null, null, 10], ['minute', 'المغرب فدقيقة', null, null, 6],
      ['section', 'المغرب', sid('morocco'), null, 4], ['explain', 'شنو كيعني ليك؟', null, null, 4], ['regions', 'اختار جهتك', null, null, 6],
      ['section', 'الاقتصاد', sid('economy'), null, 4], ['dossiers', 'الملفات المفتوحة', null, null, 4], ['section', 'المجتمع', sid('society'), null, 4],
      ['section', 'الرياضة', sid('sports'), null, 4], ['section', 'العالم', sid('world'), null, 4], ['type', 'الرأي', null, 'opinion,column,editorial', 4],
      ['section', 'الثقافة والفنون', sid('culture'), null, 4], ['section', 'علوم وتكنولوجيا', sid('science-tech'), null, 4],
      ['section', 'البيئة والمناخ', sid('environment'), null, 4], ['section', 'مغاربة العالم', sid('diaspora'), null, 4], ['media', 'ميديا', null, null, 4],
    ];
    for (const [i, [kind, title, s, ct, n]] of blocks.entries()) await q.run('INSERT INTO home_blocks(kind, title, section_id, content_type, item_limit, position) VALUES (?,?,?,?,?,?)', kind, title, s, ct, n, i + 1);
    await q.run("INSERT INTO menu_items(menu, label, url, position) VALUES ('header','الملفات المفتوحة','/dossiers',1), ('header','تحقّق','/type/fact-check',2), ('header','آخر الأخبار','/latest',0)");
    await q.run("INSERT INTO menu_items(menu, label, url, position) VALUES ('footer','التحقيقات','/type/investigations',1), ('footer','الحوارات','/type/interviews',2), ('footer','الأرشيف','/archive',3), ('footer','RSS','/rss.xml',4)");
  });
  return true;
}

module.exports = { seedBase };
