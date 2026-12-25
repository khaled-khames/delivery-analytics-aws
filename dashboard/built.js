/* "How it's built" page: architecture, decisions, cost, quality checks, scaling plan. */
'use strict';
const S = SITE;
let D = {};

const T = {
  en: {
    h1: 'One command builds it. It refreshes itself every morning. It costs less than five cents a month.',
    sub: 'A serverless analytics platform on AWS: a Parquet data lake on S3, a Glue catalog, Athena SQL, a scheduled Lambda and a static site on CloudFront. Everything is one SAM template. This page explains what was built, why, and what it costs.',
    st: ['delivered orders in the lake', 'SQL models', 'scanned per refresh', 'full refresh time', 'AWS resources, one template', 'command to deploy'],
    archTitle: 'Architecture',
    archLead: 'Storage, compute and presentation are separate and serverless. Nothing runs between refreshes, so nothing costs money between refreshes.',
    n_src: 'Data generator', n_src_d: 'Python. 121k orders with real operating problems built in. Replaceable by real app exports.',
    private: '(private)', n_s3: 'Data lake. Parquet, partitioned by year and month, encrypted, never public.',
    n_glue: 'Table definitions with partition projection: no crawlers, new months are queryable at once.',
    n_athena: 'Serverless SQL. A workgroup that refuses any query scanning more than 1 GB.',
    n_eb: 'Daily schedule, 06:00 Riyadh time.',
    n_lambda: 'Runs all 13 SQL models in parallel and writes small JSON files.',
    n_site: 'Dashboard files and the JSON. Readable only by CloudFront.',
    n_cf: 'HTTPS, compression, security headers. Static files cached, data never cached.',
    archCap: 'Top: the data path. Bottom: the daily refresh. The browser only ever downloads static files and a few kilobytes of JSON; it never talks to Athena.',
    decTitle: 'Decisions and why',
    decLead: 'Each choice optimises for the same three things: near-zero running cost, nothing to maintain, and numbers a restaurant manager can trust.',
    dec: [
      ['Parquet, partitioned by month', 'Athena charges by data scanned. Columnar files and month partitions mean a query reads only the columns and months it needs: the full refresh of all 13 models reads about 26 MB, not the whole lake again and again.', 'Schema changes need the Glue tables updated.', 'The SAM template is generated from the Parquet files themselves, so the catalog cannot drift from the data.'],
      ['Partition projection, not crawlers', 'Glue computes partitions from a rule (year 2026–2030, month 01–12) instead of scanning S3. No crawler to schedule or pay for, and a new month is queryable the moment its file lands.', 'The partition layout is fixed.', 'It is the same layout every daily export would use anyway.'],
      ['Athena, not a database', 'There is no server and no idle cost. SQL runs only when the Lambda asks, and the bill follows the bytes read.', 'Each query takes seconds, too slow for a page to call live.', 'Results are computed once a day and published as JSON.'],
      ['Precomputed JSON + a static site', 'The page loads instantly, needs no login or credentials in the browser, and costs nothing per visitor. Delivery decisions are weekly, so daily freshness is enough.', 'Numbers are up to a day old.', 'Running the Lambda by hand refreshes everything in about 10 seconds.'],
      ['Guard rails on cost', 'The Athena workgroup refuses any query scanning more than 1 GB, query results expire after 7 days, and an AWS Budget alert sits on the account.', 'A legitimately huge query would need the limit raised.', 'That is a deliberate decision, not an accident on the bill.'],
      ['Private bucket behind CloudFront', 'The site bucket blocks all public access. CloudFront reads it through Origin Access Control and adds HTTPS and security headers. KPI files bypass the cache so a refresh shows at once.', 'One more service to configure.', 'It is in the same template, so it is still one command.'],
      ['The same SQL runs locally', 'Every model is plain SQL that runs unchanged on Athena and on DuckDB. Queries are developed and tested on a laptop in seconds, with no AWS account.', 'Only functions that exist in both engines can be used.', 'Dates are compared as text, and hours are read from the timestamp string.'],
      ['Synthetic data with known answers', 'The generator injects 17 real-world scenarios on purpose: an early-closing branch, a price that never reached the POS, a late settlement. A validation script proves each one is visible in the data. It is the analytics equivalent of a test suite.', 'Synthetic data is cleaner than real exports.', 'Real exports add a collection and cleaning layer before the same models (see below).'],
    ],
    trade: 'Trade-off', answer: 'Answer',
    costTitle: 'What it costs to run',
    costLead: 'Estimated from this deployment’s real usage, at AWS list prices in eu-north-1.',
    costRows: [['Athena', (v) => `${v} MB × 30 refreshes at USD 5 per TB`], ['S3 storage', () => 'About 60 MB: lake, site and query results'], ['Lambda', () => '30 runs × ~6 s at 256 MB, inside the free tier'], ['CloudFront', () => 'Inside the always-free 1 TB / 10M requests'], ['Total', () => 'per month']],
    qTitle: 'How the numbers are kept honest',
    qLead: 'Rules every model follows, taken from how delivery operations really reconcile.',
    checks: [
      ['Months are compared on daily averages,', ' never raw totals, so a 30-day month is not “worse” than a 31-day one.'],
      ['Platform cost is a share of net sales after discounts,', ' because that is the money the restaurant actually received.'],
      ['Compensation periods run from the 26th to the 25th,', ' the way the apps issue their statements.'],
      ['Orders after midnight belong to the previous business day,', ' as they do on the restaurant’s shift.'],
      ['Every scenario has a check that must show it,', ' and the check runs before anything is published.'],
    ],
    realTitle: 'With a real restaurant’s data',
    realLead: 'The SQL models, the pages and the AWS stack stay the same. The generator is replaced by a layer that collects, cleans and checks real data every day, and in practice that layer is most of the work.',
    real: [
      ['Collect from every source', 'The POS through its API with a read-only token. The delivery apps through scheduled reports, an aggregator such as Deliverect, or a headless browser (Playwright) that downloads the order, invoice and settlement reports from each partner portal, with a manual upload as a fallback. Bank statements to confirm what was actually paid.'],
      ['Keep the contracts as data', 'A dated table of every app’s terms per brand: commission and whether it is charged before or after VAT, minimums, delivery tiers, fixed and payment fees. Every order is priced against the contract in force that day, so any overcharge shows up line by line.'],
      ['One shape for every app', 'Each app names the same thing differently. A small adapter per source maps its report to the columns used here, maps branch and brand names to the POS, and links each app order to its POS order by order number. Raw files are kept untouched, so a fixed adapter can rebuild history.'],
      ['Check the data before any number', 'Did every report arrive and cover every day? Do order counts match between the app and the POS? Did a portal change its report layout? If a check fails, the run stops and says why, instead of publishing wrong numbers.'],
      ['Alerts, not dashboards', 'Every morning the checks run and only problems are sent, by email or Telegram: fees above the contract, a late or short settlement, a branch closing early, a jump in compensations at one kitchen.'],
      ['Security and privacy', 'Credentials in AWS Secrets Manager. Customer names and phone numbers are dropped or hashed before storage, in line with the PDPL, because the analysis never needs them. A login in front of the dashboard, with each role seeing only its own data.'],
      ['What it costs', 'For a group of a dozen branches, roughly USD 10–20 a month, mostly the small server that runs the browser jobs. Athena, Lambda and S3 stay at a few cents.'],
    ],
    scaleTitle: 'What changes at 100× the size',
    scaleLead: 'The design holds. These are the steps that would come next with real data and a real group of 100+ branches.',
    scale: [
      ['A cleaning layer', 'A Glue job or Athena CTAS step that de-duplicates, standardises branch and item names, and writes compacted Parquet.'],
      ['Incremental refresh', 'Recompute only the months that changed, and store results with Apache Iceberg tables for safe updates.'],
      ['Orchestration and alerts', 'Step Functions to run ingest → clean → models in order, and an alert (email, Slack or WhatsApp) the moment a check finds a problem.'],
      ['Self-service', 'Amazon QuickSight on top of the same Athena views for managers who want to slice the data themselves.'],
      ['AI summaries', 'Amazon Bedrock writing a plain-language weekly brief from the findings, in Arabic and English.'],
    ],
    runTitle: 'Run it yourself',
    runLead: 'From AWS CloudShell, in any account. The script generates the data, builds the template, deploys, runs the first refresh and prints the URL.',
    runLocal: 'Or locally, without AWS:',
    repoTitle: 'The code',
    repoLink: 'View the repository on GitHub →',
  },
  ar: {
    h1: 'يُبنى بأمر واحد، ويحدّث نفسه كل صباح، وتكلفته أقل من خمسة سنتات شهريًا.',
    sub: 'منصة تحليلات بلا خوادم على AWS: بحيرة بيانات بصيغة Parquet على S3، وفهرس جداول في Glue، واستعلامات SQL في Athena، ودالة Lambda مجدولة، وموقع ثابت عبر CloudFront. وكل ذلك في قالب SAM واحد. توضح هذه الصفحة ما الذي بُني، ولماذا، وكم يكلّف.',
    st: ['طلب مُسلَّم في بحيرة البيانات', 'نموذج SQL', 'بيانات ممسوحة في كل تحديث', 'مدة التحديث الكامل', 'مورد في AWS بقالب واحد', 'أمر للنشر'],
    archTitle: 'المعمارية',
    archLead: 'التخزين والمعالجة والعرض منفصلة وكلها بلا خوادم. لا يعمل شيء بين تحديث وآخر، فلا تُدفع تكلفة بين تحديث وآخر.',
    n_src: 'مولّد البيانات', n_src_d: 'بلغة Python. نحو 121 ألف طلب تتضمن مشكلات تشغيل حقيقية. يمكن استبداله بتصدير فعلي من التطبيقات.',
    private: '(خاصة)', n_s3: 'بحيرة البيانات بصيغة Parquet، مقسّمة بالسنة والشهر، ومشفّرة، وغير متاحة للعامة.',
    n_glue: 'تعريفات الجداول مع إسقاط الأقسام: لا حاجة إلى زواحف، ويصبح كل شهر جديد قابلًا للاستعلام فورًا.',
    n_athena: 'استعلامات SQL بلا خوادم، ضمن مجموعة عمل ترفض أي استعلام يمسح أكثر من 1 جيجابايت.',
    n_eb: 'جدولة يومية في السادسة صباحًا بتوقيت الرياض.',
    n_lambda: 'تشغّل نماذج SQL الثلاثة عشر بالتوازي وتكتب ملفات JSON صغيرة.',
    n_site: 'ملفات اللوحة وملفات JSON، ولا يقرؤها إلا CloudFront.',
    n_cf: 'اتصال HTTPS وضغط وترويسات أمان. تُخزَّن الملفات الثابتة مؤقتًا، أما البيانات فلا.',
    archCap: 'في الأعلى مسار البيانات، وفي الأسفل التحديث اليومي. لا يحمّل المتصفح إلا ملفات ثابتة وبضعة كيلوبايتات من JSON، ولا يتصل بـ Athena إطلاقًا.',
    decTitle: 'القرارات وأسبابها',
    decLead: 'كل اختيار يخدم الأهداف الثلاثة نفسها: تكلفة تشغيل تقارب الصفر، ولا شيء يحتاج إلى صيانة، وأرقام يثق بها مدير المطعم.',
    dec: [
      ['ملفات Parquet مقسّمة بالشهر', 'يحاسب Athena على حجم البيانات الممسوحة. الملفات العمودية والتقسيم الشهري يجعلان الاستعلام يقرأ الأعمدة والأشهر التي يحتاجها فقط، فيقرأ التحديث الكامل للنماذج الثلاثة عشر نحو 26 ميجابايت فقط.', 'أي تغيير في البنية يتطلب تحديث جداول Glue.', 'يُولَّد قالب SAM من ملفات Parquet نفسها، فلا يمكن أن يختلف الفهرس عن البيانات.'],
      ['إسقاط الأقسام بدل الزواحف', 'يحسب Glue الأقسام من قاعدة محددة (السنوات 2026–2030 والأشهر 01–12) بدل مسح S3، فلا زاحف يحتاج إلى جدولة أو دفع، ويصبح الشهر الجديد قابلًا للاستعلام لحظة وصول ملفه.', 'ترتيب الأقسام ثابت.', 'وهو الترتيب نفسه الذي سيتبعه أي تصدير يومي.'],
      ['Athena بدل قاعدة بيانات', 'لا خادم ولا تكلفة في وقت الخمول. تعمل الاستعلامات فقط حين تطلبها Lambda، وتتبع الفاتورة حجم البيانات المقروءة.', 'يستغرق كل استعلام ثواني، وهذا بطيء على صفحة تستدعيه مباشرة.', 'تُحسب النتائج مرة يوميًا وتُنشر ملفات JSON.'],
      ['ملفات JSON محسوبة مسبقًا وموقع ثابت', 'تُحمَّل الصفحة فورًا، ولا تحتاج إلى تسجيل دخول أو مفاتيح في المتصفح، ولا تكلّف شيئًا لكل زائر. وقرارات التوصيل أسبوعية، فالتحديث اليومي يكفي.', 'قد يكون عمر الأرقام يومًا.', 'تشغيل Lambda يدويًا يحدّث كل شيء في نحو 10 ثوانٍ.'],
      ['ضوابط على التكلفة', 'ترفض مجموعة عمل Athena أي استعلام يمسح أكثر من 1 جيجابايت، وتُحذف نتائج الاستعلامات بعد 7 أيام، وعلى الحساب تنبيه ميزانية من AWS.', 'الاستعلام الضخم المشروع سيحتاج إلى رفع الحد.', 'وهذا قرار مقصود لا مفاجأة في الفاتورة.'],
      ['حاوية خاصة خلف CloudFront', 'تحجب حاوية الموقع أي وصول عام، ويقرؤها CloudFront عبر Origin Access Control ويضيف HTTPS وترويسات الأمان. ولا تُخزَّن ملفات المؤشرات مؤقتًا حتى يظهر التحديث فورًا.', 'خدمة إضافية تحتاج إلى إعداد.', 'وهي في القالب نفسه، فيبقى النشر بأمر واحد.'],
      ['استعلامات SQL نفسها تعمل محليًا', 'كل نموذج مكتوب بلغة SQL قياسية تعمل دون تعديل على Athena وعلى DuckDB، فتُطوَّر الاستعلامات وتُختبر على الجهاز الشخصي في ثوانٍ ودون حساب AWS.', 'لا يُستخدم إلا ما يدعمه المحرّكان من دوال.', 'تُقارن التواريخ نصيًا، وتُقرأ الساعة من نص الطابع الزمني.'],
      ['بيانات مُولَّدة بإجابات معروفة', 'يضيف المولّد عمدًا 17 سيناريو من الواقع: فرع يغلق مبكرًا، وسعر لم يصل إلى الكاشير، وتسوية متأخرة. ويثبت سكربت التحقق أن كل سيناريو ظاهر في البيانات، وهو في التحليلات ما تمثله الاختبارات في البرمجيات.', 'البيانات المولَّدة أنظف من التصدير الحقيقي.', 'مع البيانات الحقيقية تُضاف طبقة تنظيف قبل النماذج نفسها.'],
    ],
    trade: 'المقابل', answer: 'المعالجة',
    costTitle: 'تكلفة التشغيل',
    costLead: 'تقدير مبني على الاستخدام الفعلي لهذا النشر، بأسعار AWS المعلنة في منطقة eu-north-1.',
    costRows: [['Athena', (v) => `${v} ميجابايت × 30 تحديثًا بسعر 5 دولارات لكل تيرابايت`], ['تخزين S3', () => 'نحو 60 ميجابايت: البحيرة والموقع ونتائج الاستعلامات'], ['Lambda', () => '30 تشغيلًا × نحو 6 ثوانٍ بذاكرة 256 ميجابايت، ضمن الطبقة المجانية'], ['CloudFront', () => 'ضمن الحصة المجانية الدائمة: 1 تيرابايت و10 ملايين طلب'], ['الإجمالي', () => 'شهريًا']],
    qTitle: 'كيف تبقى الأرقام صادقة',
    qLead: 'قواعد يلتزم بها كل نموذج، مأخوذة من طريقة مطابقة الحسابات فعلًا في تشغيل التوصيل.',
    checks: [
      ['تُقارَن الأشهر بالمتوسط اليومي', ' لا بالإجمالي، حتى لا يبدو شهر من 30 يومًا أسوأ من شهر من 31 يومًا.'],
      ['تُحسب تكلفة التطبيق نسبةً من صافي المبيعات بعد الخصم،', ' لأنه المبلغ الذي يحصل عليه المطعم فعلًا.'],
      ['تمتد فترات التعويضات من يوم 26 إلى يوم 25،', ' كما تصدر التطبيقات كشوفها.'],
      ['الطلبات بعد منتصف الليل تتبع يوم العمل السابق،', ' كما في ورديات المطعم.'],
      ['لكل سيناريو فحص يجب أن يُظهره،', ' ويعمل الفحص قبل نشر أي شيء.'],
    ],
    realTitle: 'لو كانت البيانات لمطعم حقيقي',
    realLead: 'تبقى نماذج SQL والصفحات وبنية AWS كما هي، ويحل محل المولّد طبقة تجمع البيانات الحقيقية وتوحّدها وتفحصها كل يوم. وهذه الطبقة في الواقع هي معظم العمل.',
    real: [
      ['الجمع من كل المصادر', 'نظام الكاشير عبر واجهته البرمجية بمفتاح للقراءة فقط. وتطبيقات التوصيل عبر التقارير المجدولة، أو منصة تجميع مثل Deliverect، أو متصفح آلي (Playwright) ينزّل تقارير الطلبات والفواتير والتسويات من بوابة كل شريك، مع الرفع اليدوي حلًّا احتياطيًا. وكشف الحساب البنكي للتأكد مما دُفع فعلًا.'],
      ['العقود بيانات لا ملفات', 'جدول مؤرَّخ بشروط كل تطبيق لكل علامة: العمولة وهل تُحسب قبل الضريبة أو بعدها، والحد الأدنى، وشرائح التوصيل، والرسوم الثابتة ورسوم الدفع. ويُحسب كل طلب على العقد الساري يومها، فيظهر أي خصم زائد طلبًا طلبًا.'],
      ['شكل واحد لكل التطبيقات', 'يسمّي كل تطبيق الشيء نفسه باسم مختلف. لذلك يحوّل محوّل صغير لكل مصدر تقريره إلى الأعمدة المستخدمة هنا، ويربط أسماء الفروع والعلامات بأسمائها في الكاشير، ويربط كل طلب في التطبيق بطلبه في الكاشير برقم الطلب. وتُحفظ الملفات الخام كما هي، فإذا صُحِّح محوّل أُعيد بناء التاريخ كله.'],
      ['فحص البيانات قبل أي رقم', 'هل وصل كل تقرير وغطّى كل الأيام؟ هل يتطابق عدد الطلبات بين التطبيق والكاشير؟ هل غيّرت بوابة شكل تقريرها؟ إذا فشل فحص توقف التشغيل وذكر السبب، بدل نشر أرقام خاطئة.'],
      ['تنبيهات لا لوحات فقط', 'تعمل الفحوصات كل صباح ولا يُرسل إلا ما فيه مشكلة، بالبريد أو تيليجرام: رسوم أعلى من العقد، وتسوية متأخرة أو ناقصة، وفرع يغلق مبكرًا، وقفزة في تعويضات مطبخ معيّن.'],
      ['الأمان والخصوصية', 'كلمات المرور والمفاتيح في AWS Secrets Manager. وتُحذف أسماء العملاء وأرقامهم أو تُشفَّر قبل التخزين التزامًا بنظام حماية البيانات الشخصية، لأن التحليل لا يحتاجها أصلًا. وتسجيل دخول أمام اللوحة، يرى فيه كل دور بياناته فقط.'],
      ['التكلفة', 'لمجموعة من نحو عشرة فروع، قرابة 10 إلى 20 دولارًا شهريًا، معظمها للخادم الصغير الذي يشغّل مهام المتصفح. أما Athena وLambda وS3 فتبقى ببضعة سنتات.'],
    ],
    scaleTitle: 'ما الذي يتغير عند حجم أكبر بمئة مرة',
    scaleLead: 'يبقى التصميم صالحًا، وهذه هي الخطوات التالية مع بيانات حقيقية ومجموعة تضم أكثر من 100 فرع.',
    scale: [
      ['طبقة تنظيف', 'مهمة Glue أو خطوة CTAS في Athena تزيل التكرار، وتوحّد أسماء الفروع والأصناف، وتكتب ملفات Parquet مضغوطة.'],
      ['تحديث تدريجي', 'إعادة حساب الأشهر التي تغيّرت فقط، وحفظ النتائج في جداول Apache Iceberg لتحديثها بأمان.'],
      ['تنسيق التشغيل والتنبيهات', 'استخدام Step Functions لتشغيل الاستقبال ثم التنظيف ثم النماذج بالترتيب، وإرسال تنبيه (بريد أو Slack أو واتساب) فور اكتشاف أي فحص لمشكلة.'],
      ['خدمة ذاتية', 'Amazon QuickSight فوق عروض Athena نفسها للمديرين الذين يريدون تحليل البيانات بأنفسهم.'],
      ['ملخصات بالذكاء الاصطناعي', 'Amazon Bedrock يكتب موجزًا أسبوعيًا بلغة واضحة من النتائج، بالعربية والإنجليزية.'],
    ],
    runTitle: 'شغّله بنفسك',
    runLead: 'من AWS CloudShell في أي حساب. يولّد السكربت البيانات، ويبني القالب، وينشره، ويشغّل التحديث الأول، ثم يعرض الرابط.',
    runLocal: 'أو محليًا دون AWS:',
    repoTitle: 'الكود',
    repoLink: 'اعرض المستودع على GitHub ←',
  }
};

function render() {
  const L = T[S.lang];
  S.header('built');
  S.text(T);
  const m = D.manifest || {};
  const mo = D.monthly_overview || [];
  const orders = mo.reduce((s, r) => s + (r.delivered_orders || 0), 0);
  const mb = m.total_scanned_mb || 9;
  const vals = [S.k(orders), S.fmt(Object.keys(m.queries || {}).length || 13), `${S.fmt(mb, 1)} MB`, `${S.fmt(m.duration_sec || 5, 1)} ${S.lang === 'ar' ? 'ث' : 's'}`, '22', '1'];
  if (S.lang === 'ar') vals[2] = `${S.fmt(mb, 1)} ميجابايت`;
  document.getElementById('stats').innerHTML = vals.map((v, i) => `<div><dt>${S.esc(L.st[i])}</dt><dd>${S.esc(v)}</dd></div>`).join('');

  document.getElementById('decisions').innerHTML = L.dec.map(([h, why, trade, ans]) =>
    `<article class="dec"><h3>${S.esc(h)}</h3><p>${S.esc(why)}</p><p class="trade"><b>${L.trade}:</b> ${S.esc(trade)} <b>${L.answer}:</b> ${S.esc(ans)}</p></article>`).join('');

  const athena = mb * 30 / 1e6 * 5, s3 = 0.06 * 0.023, total = athena + s3;
  const usd = (v) => `$${v.toFixed(4)}`;
  const amounts = [usd(athena), usd(s3), '$0.0000', '$0.0000', usd(total)];
  document.getElementById('costTable').innerHTML = '<tbody>' + L.costRows.map(([n, f], i) =>
    `<tr${i === L.costRows.length - 1 ? ' class="total"' : ''}><td>${S.esc(n)}</td><td class="muted" style="white-space:normal">${S.esc(f(S.fmt(mb, 1)))}</td><td class="n" dir="ltr">${amounts[i]}</td></tr>`).join('') + '</tbody>';

  document.getElementById('checks').innerHTML = L.checks.map(([b, r]) => `<li><b>${S.esc(b)}</b>${S.esc(r)}</li>`).join('');
  document.getElementById('real').innerHTML = L.real.map(([b, r]) => `<li><b>${S.esc(b)}</b>${S.esc(r)}</li>`).join('');
  document.getElementById('scale').innerHTML = L.scale.map(([b, r]) => `<li><b>${S.esc(b)}</b>${S.esc(r)}</li>`).join('');
  document.title = S.lang === 'ar' ? 'كيف بُني: تحليلات تطبيقات التوصيل على AWS' : 'How it’s built: serverless delivery-app analytics on AWS';
  S.freshness(D.manifest);
}

(async () => {
  S.onLang(render);
  D = await S.load(['manifest', 'monthly_overview']);
  S.apply();
})();
