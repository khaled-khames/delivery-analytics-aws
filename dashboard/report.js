/* The findings page: one story per problem, each with its cost, what happened, what to do, and one focused chart. */
'use strict';

const FILES = ['manifest', 'findings', 'monthly_overview', 'funnel_weekly', 'availability', 'compensations',
  'settlements', 'branch_quality_weekly', 'customers_monthly', 'pos_reconciliation', 'delivery_tiers', 'platform_costs'];
let D = {};
const S = SITE;
const LOSS = '#b42318', MUTED = '#cdd2cf', INK = '#15201e', ACCENT = '#0f6b5f', AMBER = '#c77700';

const F = (f, m) => { const r = (D.findings || []).find((x) => x.finding === f && x.metric === m); return r ? r.value : null; };
const uniq = (a) => [...new Set(a)];
const sum = (a, f) => a.reduce((s, r) => s + (+f(r) || 0), 0);
const pct = (v) => `${S.fmt(v, 1)}%`;
const LAST = () => uniq((D.platform_costs || []).map((r) => r.month)).sort().pop();
const PC = (p) => (D.platform_costs || []).find((r) => r.month === LAST() && r.platform === p) || {};
const COST_APPS = ['HungerStation', 'Keeta', 'Jahez', 'Ninja', 'The Chefz'];
const doubled = () => COST_APPS.filter((p) => PC(p).app_cost_pct > 2 * PC(p).commission_pct).length;
const costRange = (k) => { const v = COST_APPS.map((p) => PC(p)[k]).filter((x) => x != null); return [Math.min(...v), Math.max(...v)]; };

const T = {
  en: {
    title: (v) => `${v} slipped through in six months. The monthly sales report never showed it.`,
    sub: 'A fictional restaurant group, built from real delivery-app operations: 4 brands, 7 branches, 5 apps and about 122,000 orders from June to November 2026. Sales looked steady every month, while money leaked out in places a monthly total cannot show.',
    capTopline: 'What management saw: average daily net sales, by month (SAR)',
    capLeak: 'What the weekly checks found',
    total: 'Total',
    closeTitle: 'None of this needs a bigger team. It needs the right checks, every week.',
    close1: 'Every problem above was visible in data the restaurant already had: app order exports, partner-portal funnels, store availability, settlement statements and the POS. Nobody was looking at them together, at the right level of detail, often enough.',
    close2: 'Here those checks are 13 SQL models that run every morning on AWS and refresh this page. They cost less than five US cents a month. The same approach works on any group’s real exports.',
    toExplore: 'Explore all the data →', toBuilt: 'See how it’s built →',
    happened: 'What happened', todo: 'What to do',
    src: 'Source: SQL model',
  },
  ar: {
    title: (v) => `${v} تسرّبت خلال ستة أشهر، ولم يظهر منها شيء في تقرير المبيعات الشهري.`,
    sub: 'مجموعة مطاعم افتراضية مبنية على تشغيل حقيقي لتطبيقات التوصيل: 4 علامات و7 فروع و5 تطبيقات ونحو 122 ألف طلب من يونيو إلى نوفمبر 2026. بدت المبيعات مستقرة كل شهر، في حين كانت الأموال تتسرّب من مواضع لا يكشفها الإجمالي الشهري.',
    capTopline: 'ما رأته الإدارة: متوسط صافي المبيعات اليومي حسب الشهر (ريال)',
    capLeak: 'ما كشفته الفحوصات الأسبوعية',
    total: 'الإجمالي',
    closeTitle: 'لا يحتاج أيٌّ من ذلك إلى فريق أكبر، بل إلى الفحوصات الصحيحة كل أسبوع.',
    close1: 'كل مشكلة في هذه الصفحة كانت ظاهرة في بيانات يملكها المطعم أصلًا: تصدير الطلبات من التطبيقات، وبيانات المسار الشرائي في بوابات الشركاء، وأوقات إتاحة المتاجر، وكشوف التسويات، ونظام الكاشير. لكن أحدًا لم يكن يربطها معًا، بالتفصيل الكافي، وبالتكرار المطلوب.',
    close2: 'هذه الفحوصات هنا 13 نموذج SQL تعمل كل صباح على AWS وتحدّث هذه الصفحة، بتكلفة أقل من خمسة سنتات أمريكية شهريًا. والطريقة نفسها تصلح لبيانات أي مجموعة مطاعم حقيقية.',
    toExplore: 'استكشف جميع البيانات ←', toBuilt: 'تعرّف على طريقة البناء ←',
    happened: 'ما الذي حدث', todo: 'ما الإجراء المطلوب',
    src: 'المصدر: نموذج SQL',
  }
};
const t = (key) => T[S.lang][key];

/* ---------- the stories ---------- */
const STORIES = [
  {
    id: 'cost', leak: null, model: '02_platform_costs · 13_findings',
    en: () => {
      const [c0, c1] = costRange('commission_pct'), [t0, t1] = costRange('app_cost_pct'), [k0] = costRange('kept_of_gross_pct');
      return {
        tag: `Cost of each app · ${S.month(LAST())}`,
        h: `On ${['no', 'one', 'two', 'three', 'four', 'all five'][doubled()]} of the five apps, the real cost was more than twice the commission.`,
        cost: `Commission was ${S.fmt(c0, 0)}–${S.fmt(c1, 0)}% of net sales. Everything the apps charged came to ${S.fmt(t0, 0)}–${S.fmt(t1, 0)}%, before any discount the restaurant funded. On the most expensive app the restaurant kept ${S.fmt(k0, 0)}% of the menu value of its orders.`,
        neutral: true,
        what: `Each app bills differently: commission on the price with or without VAT, delivery tiers by basket value, a fixed amount for subscribers' free delivery, a fixed fee per order, payment and bank fees, ads, and VAT on the fees. Even one app can have two prices. On Jahez the pizza brand pays an all-in 27% that covers delivery, ${S.fmt(F('jahez_deals', 'allin_pct'), 1)}% with payment fees; the other brands pay 17% plus 12 riyals per order, which comes to ${S.fmt(F('jahez_deals', 'split_pct'), 1)}% at their ${S.sar(F('jahez_deals', 'split_aov'))} average order.`,
        todo: 'Compare apps on everything they deduct, as a percentage of sales after discount, from the statement, not from the contract headline. Do it per brand: the cheapest deal for a large basket is not the cheapest for a small one.',
        cap: `What each app charged in ${S.month(LAST())}, % of net sales (before restaurant-funded discounts)`
      };
    },
    ar: () => {
      const [c0, c1] = costRange('commission_pct'), [t0, t1] = costRange('app_cost_pct'), [k0] = costRange('kept_of_gross_pct');
      return {
        tag: `تكلفة كل تطبيق · ${S.month(LAST())}`,
        h: `في ${['لا شيء', 'تطبيق واحد', 'تطبيقين', 'ثلاثة', 'أربعة', 'جميع'][doubled()]} من التطبيقات الخمسة تجاوزت التكلفة الحقيقية ضعف العمولة.`,
        cost: `بلغت العمولة ${S.fmt(c0, 0)}–${S.fmt(c1, 0)}% من صافي المبيعات، وبلغ مجموع ما خصمته التطبيقات ${S.fmt(t0, 0)}–${S.fmt(t1, 0)}% قبل أي خصم يموّله المطعم. وفي أغلى التطبيقات لم يبقَ للمطعم إلا ${S.fmt(k0, 0)}% من قيمة طلباته بأسعار القائمة.`,
        neutral: true,
        what: `يحاسب كل تطبيق بطريقة مختلفة: عمولة على السعر قبل الضريبة أو بعدها، وشرائح توصيل حسب قيمة السلة، ومبلغ ثابت عن التوصيل المجاني للمشتركين، ورسوم ثابتة لكل طلب، ورسوم دفع وبنك، وإعلانات، وضريبة على الرسوم. بل قد يكون للتطبيق الواحد سعران: في جاهز تدفع علامة البيتزا 27% شاملة التوصيل، أي ${S.fmt(F('jahez_deals', 'allin_pct'), 1)}% مع رسوم الدفع، وتدفع العلامات الأخرى 17% و12 ريالًا لكل طلب، أي ${S.fmt(F('jahez_deals', 'split_pct'), 1)}% عند متوسط طلبها البالغ ${S.sar(F('jahez_deals', 'split_aov'))}.`,
        todo: 'قارن التطبيقات بكل ما تخصمه، كنسبة من المبيعات بعد الخصم، من كشف الحساب لا من العمولة المعلنة في العقد. وافعل ذلك لكل علامة على حدة: الاتفاقية الأرخص للسلة الكبيرة ليست الأرخص للسلة الصغيرة.',
        cap: `ما خصمه كل تطبيق في ${S.month(LAST())}، % من صافي المبيعات (قبل الخصومات التي يموّلها المطعم)`
      };
    },
    chart: (id) => {
      const ar = S.lang === 'ar';
      const parts = [
        ['commission_pct', ar ? 'العمولة' : 'Commission', '#15201e'],
        ['delivery_pct', ar ? 'التوصيل' : 'Delivery', '#b42318'],
        ['subscriber_fee_pct', ar ? 'توصيل المشتركين' : 'Subscribers\' delivery', '#e0706a'],
        ['fixed_fee_pct', ar ? 'رسوم ثابتة لكل طلب' : 'Fixed fee per order', '#c77700'],
        ['payment_other_pct', ar ? 'رسوم الدفع والتشغيل' : 'Payment & other fees', '#0f6b5f'],
        ['marketing_pct', ar ? 'إعلانات' : 'Ads', '#5b8f86'],
        ['vat_on_fees_pct', ar ? 'ضريبة على الرسوم' : 'VAT on fees', '#9fb3ad'],
        ['net_compensation_pct', ar ? 'تعويضات' : 'Compensations', '#cdd2cf'],
      ];
      const apps = COST_APPS.slice().sort((a, b) => (PC(b).app_cost_pct || 0) - (PC(a).app_cost_pct || 0));
      S.chart(id, {
        type: 'bar',
        data: { labels: apps.map((p) => S.name(p)), datasets: parts.map(([k, l, c]) => ({ label: l, data: apps.map((p) => PC(p)[k] || 0), backgroundColor: c, stack: 's', barThickness: 22 })) },
        options: { indexAxis: 'y', scales: { x: { stacked: true, ticks: { callback: (v) => v + '%' } }, y: { stacked: true, grid: { display: false } } },
          plugins: { legend: { display: true, position: 'bottom', labels: { boxWidth: 10 } },
            tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${S.fmt(c.raw, 1)}%`,
              footer: (items) => `${ar ? 'الإجمالي' : 'Total'}: ${S.fmt(PC(apps[items[0].dataIndex]).app_cost_pct, 1)}%` } } } }
      });
    }
  },
  {
    id: 'checkout', leak: () => F('checkout_drop', 'lost_sales'), model: '04_funnel_weekly · 13_findings',
    en: () => ({
      tag: 'HungerStation · 2–15 Nov', leakName: 'HungerStation checkout drop',
      h: 'For two weeks, almost a quarter of HungerStation customers stopped at checkout.',
      cost: `${S.sar(F('checkout_drop', 'lost_sales'))} in lost sales, about ${S.fmt(F('checkout_drop', 'lost_orders'))} orders`,
      what: `Visits, menu views and add-to-cart stayed normal. Only the last step broke: cart-to-checkout fell from ${pct(F('checkout_drop', 'conv_base'))} to ${pct(F('checkout_drop', 'conv_drop'))}. Orders fell, but total sales hid it because the other apps kept going.`,
      todo: 'Watch funnel conversion step by step every week, by app. A drop at one step, on one app, points to something on that app: a delivery fee change, a minimum order, or a payment problem. Raise it with the account manager the same week.',
      cap: 'Cart → checkout conversion by week (%). HungerStation in red, other apps in grey.'
    }),
    ar: () => ({
      tag: 'هنقرستيشن · 2–15 نوفمبر', leakName: 'انخفاض إتمام الطلب في هنقرستيشن',
      h: 'لمدة أسبوعين، توقّف نحو ربع عملاء هنقرستيشن عند خطوة الدفع.',
      cost: `${S.sar(F('checkout_drop', 'lost_sales'))} مبيعات ضائعة، أي نحو ${S.fmt(F('checkout_drop', 'lost_orders'))} طلب`,
      what: `بقيت الزيارات ومشاهدة القائمة والإضافة إلى السلة طبيعية، وتعطلت الخطوة الأخيرة وحدها: انخفض التحويل من السلة إلى الدفع من ${pct(F('checkout_drop', 'conv_base'))} إلى ${pct(F('checkout_drop', 'conv_drop'))}. قلّت الطلبات، لكن إجمالي المبيعات أخفى ذلك لأن بقية التطبيقات استمرت.`,
      todo: 'راقب التحويل في كل خطوة من المسار الشرائي أسبوعيًا ولكل تطبيق على حدة. الانخفاض في خطوة واحدة وتطبيق واحد يدل على أمر في ذلك التطبيق: تغيير في رسوم التوصيل، أو حد أدنى للطلب، أو مشكلة في الدفع. ارفعه إلى مدير الحساب في الأسبوع نفسه.',
      cap: 'التحويل من السلة إلى الدفع أسبوعيًا (%). هنقرستيشن بالأحمر وبقية التطبيقات بالرمادي.'
    }),
    chart: (id) => {
      const rows = D.funnel_weekly || [];
      const weeks = uniq(rows.map((r) => r.week_start)).sort().slice(0, -1);
      const plats = ['Keeta', 'Jahez', 'Ninja', 'The Chefz', 'HungerStation'];
      const iFrom = weeks.indexOf('2026-11-02'), iTo = weeks.indexOf('2026-11-09');
      S.chart(id, {
        type: 'line',
        data: { labels: weeks.map(S.day), datasets: plats.map((p) => ({
          label: S.name(p), data: weeks.map((w) => (rows.find((r) => r.week_start === w && r.platform === p) || {}).cart_to_checkout_pct ?? null),
          borderColor: p === 'HungerStation' ? LOSS : MUTED, backgroundColor: p === 'HungerStation' ? LOSS : MUTED,
          borderWidth: p === 'HungerStation' ? 2.5 : 1.5, pointRadius: 0, order: p === 'HungerStation' ? 0 : 1 })) },
        options: { scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 7 } }, y: { min: 40, max: 65, ticks: { callback: (v) => v + '%' } } },
          plugins: { legend: { display: false }, bands: { items: iFrom >= 0 ? [{ from: iFrom, to: iTo, pad: true, label: S.lang === 'ar' ? 'أسبوعا الانخفاض' : 'the drop' }] : [] } } }
      });
    }
  },
  {
    id: 'closing', leak: () => F('early_closing', 'lost_sales'), model: '08_availability · 13_findings',
    en: () => ({
      tag: 'Malqa branch · since 1 Oct', leakName: 'Malqa closing early',
      h: 'Malqa started closing an hour early. Nobody decided that.',
      cost: `${S.sar(F('early_closing', 'lost_sales'))} in late-night sales lost in ${S.fmt(F('early_closing', 'days'))} days`,
      what: `From 1 October the branch went offline on the apps about an hour before its published hours, every night. Its share of orders after 11 pm fell from ${pct(F('early_closing', 'share_before'))} to ${pct(F('early_closing', 'share_after'))}, while every other branch held steady. Daily sales barely moved, so nobody noticed.`,
      todo: 'Compare each store’s offline minutes with its declared hours every day, for every app. An alert after two late-night closures turns a two-month leak into a two-day one. Then ask why: staffing, a shift change or stock.',
      cap: 'Average offline minutes per store per day. Malqa in red, other branches in grey.'
    }),
    ar: () => ({
      tag: 'فرع الملقا · منذ 1 أكتوبر', leakName: 'إغلاق الملقا المبكر',
      h: 'بدأ فرع الملقا يغلق قبل موعده بساعة، دون أن يقرر أحد ذلك.',
      cost: `${S.sar(F('early_closing', 'lost_sales'))} من مبيعات آخر الليل ضاعت خلال ${S.fmt(F('early_closing', 'days'))} يومًا`,
      what: `منذ 1 أكتوبر صار الفرع يغلق على التطبيقات قبل مواعيده المعلنة بنحو ساعة كل ليلة. انخفضت حصة طلباته بعد الحادية عشرة ليلًا من ${pct(F('early_closing', 'share_before'))} إلى ${pct(F('early_closing', 'share_after'))}، في حين بقيت بقية الفروع ثابتة. لم تتغير المبيعات اليومية كثيرًا، فلم ينتبه أحد.`,
      todo: 'قارن دقائق إغلاق كل متجر بمواعيده المعلنة يوميًا ولكل تطبيق. تنبيهٌ بعد إغلاقين مبكرين يحوّل تسربًا مدته شهران إلى يومين. ثم ابحث عن السبب: نقص في الموظفين، أو تغيير في الورديات، أو نفاد مخزون.',
      cap: 'متوسط دقائق الإغلاق لكل متجر يوميًا. الملقا بالأحمر وبقية الفروع بالرمادي.'
    }),
    chart: (id) => {
      const rows = D.availability || [];
      const ms = uniq(rows.map((r) => r.month)).sort();
      const brs = uniq(rows.map((r) => r.branch)).filter((b) => b !== 'Malqa').concat('Malqa');
      S.chart(id, {
        type: 'line',
        data: { labels: ms.map((m) => S.month(m, false)), datasets: brs.map((b) => ({
          label: S.name(b), data: ms.map((m) => (rows.find((r) => r.month === m && r.branch === b) || {}).avg_offline_min_per_store_day ?? null),
          borderColor: b === 'Malqa' ? LOSS : MUTED, backgroundColor: b === 'Malqa' ? LOSS : MUTED,
          borderWidth: b === 'Malqa' ? 2.5 : 1.5, pointRadius: b === 'Malqa' ? 3 : 0, tension: 0 })) },
        options: { scales: { x: { grid: { display: false } }, y: { min: 0, ticks: { callback: (v) => S.fmt(v) } } },
          plugins: { legend: { display: false }, bands: { items: [{ from: 4, to: 5, pad: true, label: S.lang === 'ar' ? 'بعد 1 أكتوبر' : 'after 1 Oct', mid: true }] } } }
      });
    }
  },
  {
    id: 'appeals', leak: () => F('appeals', 'unappealed_amount'), model: '03_compensations · 13_findings',
    en: () => ({
      tag: 'All apps · Jun–Nov', leakName: 'Compensations never appealed',
      h: 'Riders and the apps caused the problem. The restaurant paid, and never appealed.',
      cost: `${S.sar(F('appeals', 'unappealed_amount'))} in ${S.fmt(F('appeals', 'unappealed_cases'))} cases nobody disputed`,
      what: `When an order is late or spilled, the app refunds the customer and deducts it from the restaurant, whoever was at fault. Appeals on rider- and app-caused cases won ${pct(F('appeals', 'win_rate'))} of the time and returned most of the money. These cases were never sent.`,
      todo: 'Tag every compensation with who was responsible, and appeal every case that wasn’t the branch, inside each app’s appeal window. Charge branch-caused cases back to the shift, so the kitchen sees the cost too.',
      cap: 'Compensation cases where the branch was not at fault, by result of the appeal'
    }),
    ar: () => ({
      tag: 'جميع التطبيقات · يونيو–نوفمبر', leakName: 'تعويضات لم يُعترض عليها',
      h: 'تسبب المندوب أو التطبيق في المشكلة، فدفع المطعم ولم يعترض.',
      cost: `${S.sar(F('appeals', 'unappealed_amount'))} في ${S.fmt(F('appeals', 'unappealed_cases'))} حالة لم يعترض عليها أحد`,
      what: `حين يتأخر الطلب أو ينسكب، يعوّض التطبيق العميل ويخصم المبلغ من المطعم أيًّا كان المتسبب. نجحت الاعتراضات على حالات المندوب والتطبيق في ${pct(F('appeals', 'win_rate'))} من المرات واستُرد معظم المبلغ، لكن هذه الحالات لم تُرسل أصلًا.`,
      todo: 'صنّف كل تعويض بحسب الجهة المسؤولة، واعترض على كل حالة لم يتسبب فيها الفرع ضمن المهلة التي يحددها كل تطبيق. وحمّل حالات الفرع على الوردية المسؤولة حتى يرى المطبخ التكلفة أيضًا.',
      cap: 'حالات التعويض التي لم يتسبب فيها الفرع، حسب نتيجة الاعتراض'
    }),
    chart: (id) => {
      const rows = (D.compensations || []).filter((r) => r.responsible_party !== 'Branch');
      const parties = ['Rider', 'Platform'];
      const agg = (p, f) => sum(rows.filter((r) => r.responsible_party === p), f);
      const L = S.lang === 'ar' ? { a: 'قُبل الاعتراض', r: 'رُفض الاعتراض', n: 'لم يُعترض عليها' } : { a: 'Appeal won', r: 'Appeal lost', n: 'Never appealed' };
      S.chart(id, {
        type: 'bar',
        data: { labels: parties.map(S.name), datasets: [
          { label: L.a, backgroundColor: ACCENT, data: parties.map((p) => agg(p, (r) => r.approved)) },
          { label: L.r, backgroundColor: '#9aa4a1', data: parties.map((p) => agg(p, (r) => r.appealed - r.approved)) },
          { label: L.n, backgroundColor: LOSS, data: parties.map((p) => agg(p, (r) => r.cases - r.appealed)) }] },
        options: { indexAxis: 'y', interaction: { mode: 'nearest', intersect: true },
          scales: { x: { stacked: true, ticks: { callback: (v) => S.fmt(v) } }, y: { stacked: true, grid: { display: false } } },
          plugins: { legend: { display: true } } }
      });
    }
  },
  {
    id: 'settle', leak: () => F('settlements', 'short_paid'), model: '07_settlements',
    en: () => ({
      tag: 'The Chefz & Jahez · Oct–Nov', leakName: 'Short settlement (The Chefz)',
      h: 'One app paid less than its own statement. Another paid twelve days late.',
      cost: `${S.sar(F('settlements', 'short_paid'), 2)} short, and ${S.sar(F('settlements', 'paid_late_amount'))} paid ${S.fmt(F('settlements', 'max_days_late'))} days late`,
      what: 'The Chefz transferred less than its October statement with no explanation. Jahez paid two settlement cycles twelve days after the due date. Neither is visible unless every transfer is matched to the order data it should pay for.',
      todo: 'Rebuild the expected payout of each cycle from your own order data, match it to the bank transfer, and flag any gap above a few riyals and any payment more than two days late. Claim gaps in writing with the order list attached.',
      cap: 'Settlement cycles with a problem'
    }),
    ar: () => ({
      tag: 'ذا شفز وجاهز · أكتوبر–نوفمبر', leakName: 'نقص في تسوية ذا شفز',
      h: 'دفع أحد التطبيقات أقل مما في كشفه، ودفع آخر متأخرًا اثني عشر يومًا.',
      cost: `نقص ${S.sar(F('settlements', 'short_paid'), 2)}، و${S.sar(F('settlements', 'paid_late_amount'))} دُفعت متأخرة ${S.fmt(F('settlements', 'max_days_late'))} يومًا`,
      what: 'حوّل ذا شفز مبلغًا أقل من كشف شهر أكتوبر دون توضيح، ودفع جاهز دورتين من التسويات بعد موعد الاستحقاق باثني عشر يومًا. لا يظهر أيٌّ من ذلك ما لم تُطابَق كل حوالة ببيانات الطلبات التي يُفترض أن تغطيها.',
      todo: 'احسب المبلغ المستحق لكل دورة من بيانات طلباتك، وطابقه بالحوالة البنكية، ونبّه على أي فرق يتجاوز بضعة ريالات وأي دفعة تتأخر أكثر من يومين. وطالب بالفروقات كتابيًا مع إرفاق قائمة الطلبات.',
      cap: 'دورات التسوية التي بها مشكلة'
    }),
    table: (box) => {
      const rows = (D.settlements || []).filter((r) => Math.abs(r.shortfall) > 5 || r.days_late > 0)
        .sort((a, b) => a.period_start.localeCompare(b.period_start));
      const H = S.lang === 'ar' ? ['التطبيق', 'العلامة', 'الفترة', 'المستحق', 'الفرق', 'التأخير'] : ['App', 'Brand', 'Period', 'Due', 'Gap', 'Late'];
      const days = S.lang === 'ar' ? 'يوم' : 'd';
      box.innerHTML = `<div class="tablebox"><table><thead><tr><th>${H[0]}</th><th>${H[1]}</th><th>${H[2]}</th><th class="n">${H[3]}</th><th class="n">${H[4]}</th><th class="n">${H[5]}</th></tr></thead><tbody>` +
        rows.map((r) => `<tr><td>${S.esc(S.name(r.platform))}</td><td>${S.esc(r.brand)}</td><td>${S.esc(S.day(r.period_start))} – ${S.esc(S.day(r.period_end))}</td>` +
          `<td class="n">${S.fmt(r.expected_payout)}</td><td class="n${r.shortfall > 5 ? ' money' : ''}">${r.shortfall > 5 ? S.fmt(r.shortfall, 2) : '–'}</td>` +
          `<td class="n${r.days_late > 0 ? ' money' : ''}">${r.days_late > 0 ? `${r.days_late} ${days}` : '–'}</td></tr>`).join('') + '</tbody></table></div>';
    }
  },
  {
    id: 'quality', leak: () => F('quality_dip', 'excess_comp'), model: '11_branch_quality_weekly · 13_findings',
    en: () => ({
      tag: 'Rawdah branch · 5–19 Oct', leakName: 'Rawdah quality dip',
      h: 'Rawdah’s kitchen slipped for two weeks, and its ratings went with it.',
      cost: `${S.sar(F('quality_dip', 'excess_comp'))} in extra compensations. Rating fell from ${S.fmt(F('quality_dip', 'rating_base'), 2)} to ${S.fmt(F('quality_dip', 'rating_incident'), 2)}`,
      what: `Missing items, wrong orders and slow prep pushed compensations from ${pct(F('quality_dip', 'rate_base'))} of orders to ${pct(F('quality_dip', 'rate_incident'))}. In a monthly report this is one slightly worse month. Weekly, by branch, it is impossible to miss.`,
      todo: 'Track the compensation rate and rating weekly, per branch, against that branch’s own normal level. When a branch doubles its normal rate, visit within days and check staffing, prep times and packing. A low rating stays on the app long after the kitchen is fixed.',
      cap: 'Compensation rate by week (% of orders). Rawdah in red, other branches in grey.'
    }),
    ar: () => ({
      tag: 'فرع الروضة · 5–19 أكتوبر', leakName: 'تراجع جودة الروضة',
      h: 'تراجع أداء مطبخ الروضة أسبوعين، وتراجع معه تقييمه.',
      cost: `${S.sar(F('quality_dip', 'excess_comp'))} تعويضات إضافية، وانخفض التقييم من ${S.fmt(F('quality_dip', 'rating_base'), 2)} إلى ${S.fmt(F('quality_dip', 'rating_incident'), 2)}`,
      what: `رفعت الأصناف الناقصة والطلبات الخاطئة وبطء التحضير نسبة التعويضات من ${pct(F('quality_dip', 'rate_base'))} من الطلبات إلى ${pct(F('quality_dip', 'rate_incident'))}. في التقرير الشهري يبدو ذلك شهرًا أسوأ قليلًا، أما في العرض الأسبوعي لكل فرع فلا يمكن تجاهله.`,
      todo: 'تابع نسبة التعويضات والتقييم أسبوعيًا لكل فرع مقارنةً بمستواه المعتاد. إذا تضاعفت النسبة في فرع، فزره خلال أيام وراجع عدد الموظفين وأوقات التحضير والتغليف؛ فالتقييم المنخفض يبقى على التطبيق طويلًا بعد إصلاح المطبخ.',
      cap: 'نسبة التعويضات أسبوعيًا (% من الطلبات). الروضة بالأحمر وبقية الفروع بالرمادي.'
    }),
    chart: (id) => {
      const rows = D.branch_quality_weekly || [];
      const weeks = uniq(rows.map((r) => r.week_start)).sort().slice(0, -1);
      const brs = uniq(rows.map((r) => r.branch)).filter((b) => b !== 'Rawdah').concat('Rawdah');
      const i1 = weeks.indexOf('2026-10-05'), i2 = weeks.indexOf('2026-10-12');
      S.chart(id, {
        type: 'line',
        data: { labels: weeks.map(S.day), datasets: brs.map((b) => ({
          label: S.name(b), data: weeks.map((w) => (rows.find((r) => r.week_start === w && r.branch === b) || {}).compensation_rate_pct ?? null),
          borderColor: b === 'Rawdah' ? LOSS : MUTED, backgroundColor: b === 'Rawdah' ? LOSS : MUTED,
          borderWidth: b === 'Rawdah' ? 2.5 : 1.3, pointRadius: 0 })) },
        options: { scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 7 } }, y: { min: 0, ticks: { callback: (v) => v + '%' } } },
          plugins: { legend: { display: false }, bands: { items: i1 >= 0 ? [{ from: i1, to: i2, pad: true }] : [] } } }
      });
    }
  },
  {
    id: 'keeta', leak: null, model: '02_platform_costs · 13_findings',
    en: () => ({
      tag: 'Keeta contract · from 1 Nov',
      h: 'The renewal cut commission by two points. The new contract costs more than the old one.',
      cost: `Commission fell by ${S.sar(F('keeta_renewal', 'commission_saved'))} in November. Delivery fees rose by ${S.sar(F('keeta_renewal', 'extra_delivery'))}. Net, the new contract cost ${S.sar(-F('keeta_renewal', 'net_saving'))} more in its first month.`,
      neutral: true,
      what: 'Commission went from 21% to 19%, but the 5-riyal minimum per order stayed, and every delivery tier rose by 1 riyal, 3 riyals in the Eastern region. On small orders the minimum means the lower rate saves nothing, while the extra riyal is paid on every order. In Khobar alone the change costs ' + S.sar(-F('keeta_renewal', 'eastern_net')) + ' a month.',
      todo: 'Price every contract change on your own last month of orders before signing: commission, delivery tiers, subscriber fees and who pays for discounts. Negotiate the delivery tiers, not only the headline commission, and region by region.',
      cap: 'Effect of the new Keeta contract on November’s orders (SAR)'
    }),
    ar: () => ({
      tag: 'عقد كيتا · من 1 نوفمبر',
      h: 'خفّض التجديد العمولة نقطتين، لكن العقد الجديد أغلى من القديم.',
      cost: `انخفضت العمولة ${S.sar(F('keeta_renewal', 'commission_saved'))} في نوفمبر، وارتفعت رسوم التوصيل ${S.sar(F('keeta_renewal', 'extra_delivery'))}، فكلّف العقد الجديد ${S.sar(-F('keeta_renewal', 'net_saving'))} زيادة في شهره الأول.`,
      neutral: true,
      what: 'انخفضت العمولة من 21% إلى 19%، لكن الحد الأدنى البالغ 5 ريالات للطلب بقي، وارتفعت كل شريحة توصيل ريالًا واحدًا، و3 ريالات في المنطقة الشرقية. في الطلبات الصغيرة يلغي الحد الأدنى أثر النسبة الأقل، بينما يُدفع الريال الإضافي على كل طلب. وفي الخبر وحدها يكلّف التعديل ' + S.sar(-F('keeta_renewal', 'eastern_net')) + ' شهريًا.',
      todo: 'سعّر أي تعديل في العقد على طلبات الشهر الماضي قبل التوقيع: العمولة، وشرائح التوصيل، ورسوم المشتركين، ومن يتحمل الخصومات. وفاوض على شرائح التوصيل لا على العمولة المعلنة وحدها، ولكل منطقة على حدة.',
      cap: 'أثر عقد كيتا الجديد على طلبات نوفمبر (ريال)'
    }),
    chart: (id) => {
      const L = S.lang === 'ar' ? ['العمولة الموفَّرة', 'رسوم توصيل إضافية', 'الصافي'] : ['Commission saved', 'Extra delivery fees', 'Net'];
      const v = [F('keeta_renewal', 'commission_saved'), -F('keeta_renewal', 'extra_delivery'), F('keeta_renewal', 'net_saving')];
      S.chart(id, {
        type: 'bar',
        data: { labels: L, datasets: [{ data: v, backgroundColor: [ACCENT, LOSS, F('keeta_renewal', 'net_saving') < 0 ? LOSS : INK], barThickness: 26 }] },
        options: { indexAxis: 'y', interaction: { mode: 'nearest', intersect: true },
          scales: { x: { ticks: { callback: (x) => S.fmt(x) } }, y: { grid: { display: false } } },
          plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => S.sar(c.raw) } } } }
      });
    }
  },
  {
    id: 'newcust', leak: null, model: '05_customers_monthly',
    en: () => ({
      tag: 'Jahez · Aug–Nov',
      h: 'Jahez still sells, but it has almost stopped bringing new customers.',
      cost: `New customers fell from ${pct(F('new_customers', 'share_first'))} of Jahez orders to ${pct(F('new_customers', 'share_last'))}.`,
      neutral: true,
      what: 'Orders held up because existing customers kept ordering, so sales did not warn anyone. But a channel that stops recruiting slowly shrinks as regulars drift away. The other apps stayed near 24%.',
      todo: 'Track new-customer share per app every month. When one app falls, ask the account manager about visibility, ranking and search placement, and test a new-customer-only offer on that app before raising general discounts.',
      cap: 'New-customer share of orders by month (%). Jahez in red, other apps in grey.'
    }),
    ar: () => ({
      tag: 'جاهز · أغسطس–نوفمبر',
      h: 'ما زال جاهز يبيع، لكنه كاد يتوقف عن جلب عملاء جدد.',
      cost: `انخفضت حصة العملاء الجدد من ${pct(F('new_customers', 'share_first'))} من طلبات جاهز إلى ${pct(F('new_customers', 'share_last'))}.`,
      neutral: true,
      what: 'صمدت الطلبات لأن العملاء الحاليين استمروا في الطلب، فلم تُنذر المبيعات أحدًا. لكن القناة التي تتوقف عن جذب عملاء جدد تنكمش تدريجيًا مع ابتعاد العملاء المعتادين. وبقيت التطبيقات الأخرى قرب 24%.',
      todo: 'تابع حصة العملاء الجدد لكل تطبيق شهريًا. وإذا انخفضت في تطبيق، فاسأل مدير الحساب عن الظهور والترتيب ونتائج البحث، وجرّب عرضًا للعملاء الجدد فقط في ذلك التطبيق قبل رفع الخصومات العامة.',
      cap: 'حصة العملاء الجدد من الطلبات شهريًا (%). جاهز بالأحمر وبقية التطبيقات بالرمادي.'
    }),
    chart: (id) => {
      const rows = D.customers_monthly || [];
      const ms = uniq(rows.map((r) => r.month)).sort();
      const plats = ['HungerStation', 'Keeta', 'Ninja', 'The Chefz', 'Jahez'];
      S.chart(id, {
        type: 'line',
        data: { labels: ms.map((m) => S.month(m, false)), datasets: plats.map((p) => ({
          label: S.name(p), data: ms.map((m) => (rows.find((r) => r.month === m && r.platform === p) || {}).new_customer_share_pct ?? null),
          borderColor: p === 'Jahez' ? LOSS : MUTED, backgroundColor: p === 'Jahez' ? LOSS : MUTED,
          borderWidth: p === 'Jahez' ? 2.5 : 1.5, pointRadius: p === 'Jahez' ? 3 : 0, tension: 0 })) },
        options: { scales: { x: { grid: { display: false } }, y: { min: 0, max: 30, ticks: { callback: (v) => v + '%' } } }, plugins: { legend: { display: false } } }
      });
    }
  },
  {
    id: 'pos', leak: null, model: '06_pos_reconciliation · 13_findings',
    en: () => ({
      tag: 'POS reconciliation · Aug–Nov',
      h: `The POS and the apps disagreed on ${S.fmt(F('pos', 'missing_orders') + F('pos', 'mismatched_orders'))} orders.`,
      cost: `${S.fmt(F('pos', 'missing_orders'))} orders (${S.sar(F('pos', 'missing_value'))}) never reached the POS, and ${S.fmt(F('pos', 'mismatched_orders'))} orders were recorded at the wrong price (${S.sar(F('pos', 'price_gap'))}).`,
      neutral: true,
      what: 'An integration outage at Aziziyah on 27 October lost an evening of orders between the apps and the POS. Separately, a price change on HungerStation in August was never made in the POS, so every order of that item has been recorded at the old price since. The customer paid the right amount, but stock, food cost and sales reports have been wrong for months.',
      todo: 'Match every app order to the POS by order number, daily. Investigate missing orders the next morning, and treat repeated price gaps on one item as a menu-sync problem, not noise. Change prices in one place and push them to every app and the POS together.',
      cap: 'Orders missing in the POS vs. price gaps, by month (SAR)'
    }),
    ar: () => ({
      tag: 'مطابقة الكاشير · أغسطس–نوفمبر',
      h: `اختلف نظام الكاشير والتطبيقات في ${S.fmt(F('pos', 'missing_orders') + F('pos', 'mismatched_orders'))} طلبًا.`,
      cost: `${S.fmt(F('pos', 'missing_orders'))} طلبًا (${S.sar(F('pos', 'missing_value'))}) لم تصل إلى الكاشير، و${S.fmt(F('pos', 'mismatched_orders'))} طلبًا سُجلت بسعر خاطئ (${S.sar(F('pos', 'price_gap'))}).`,
      neutral: true,
      what: 'تسبب انقطاع الربط في فرع العزيزية يوم 27 أكتوبر في ضياع طلبات مساء كامل بين التطبيقات والكاشير. ومن جهة أخرى، عُدِّل سعر صنف في هنقرستيشن في أغسطس ولم يُعدَّل في الكاشير، فسُجل كل طلب منه بالسعر القديم منذ ذلك الحين. دفع العميل المبلغ الصحيح، لكن المخزون وتكلفة الطعام وتقارير المبيعات بقيت خاطئة لأشهر.',
      todo: 'طابق كل طلب من التطبيقات مع الكاشير برقم الطلب يوميًا، وراجع الطلبات المفقودة صباح اليوم التالي. وتعامل مع تكرار فرق السعر في صنف واحد على أنه خلل في مزامنة القائمة لا تفاوتًا عابرًا. وعدّل الأسعار من مكان واحد يرسلها إلى جميع التطبيقات والكاشير معًا.',
      cap: 'الطلبات المفقودة في الكاشير مقابل فروقات الأسعار حسب الشهر (ريال)'
    }),
    chart: (id) => {
      const rows = D.pos_reconciliation || [];
      const ms = uniq(rows.map((r) => r.business_date.slice(0, 7))).sort();
      const L = S.lang === 'ar' ? ['طلبات لم تصل إلى الكاشير', 'فرق الأسعار'] : ['Orders missing in POS', 'Price gap'];
      S.chart(id, {
        type: 'bar',
        data: { labels: ms.map((m) => S.month(m, false)), datasets: [
          { label: L[0], backgroundColor: LOSS, data: ms.map((m) => sum(rows.filter((r) => r.business_date.startsWith(m)), (r) => r.missing_value)) },
          { label: L[1], backgroundColor: AMBER, data: ms.map((m) => sum(rows.filter((r) => r.business_date.startsWith(m)), (r) => r.amount_difference)) }] },
        options: { scales: { x: { grid: { display: false } }, y: { min: 0, ticks: { callback: (v) => S.k(v) } } } }
      });
    }
  }
];

/* ---------- drink simulator (its own story) ---------- */
const SIM = {
  en: {
    tag: 'Keeta delivery tiers · simulator',
    h: 'Keep the drink on the menu. Never give it away free.',
    lead: 'On Keeta, the delivery fee the restaurant pays rises with the basket: 30, 45, 60 and 75 riyals are thresholds. About a quarter of orders with a drink cross one only because of the drink, and the whole order moves to a more expensive tier. Is the drink still worth selling?',
    price: 'Drink price compared with today’s menu', comm: 'Commission',
    presets: ['Free (promo)', 'Half price', 'Today', '+20%'],
    month: 'Based on', pushed: 'orders where the drink moved the basket up a tier',
    lines: ['Drink sales', 'Drink cost', 'Commission on the drink', 'Extra delivery fee', 'What the drink earns you'],
    ok: (v) => `Worth selling: +${v} per order`, bad: (v) => `Losing money: −${v} per order`,
    be: (p) => `It breaks even at ${p}% of today’s price. Below that, every drink that tips the basket costs more than it brings in.`,
  },
  ar: {
    tag: 'شرائح التوصيل في كيتا · محاكي',
    h: 'أبقِ المشروب في القائمة، ولا تقدّمه مجانًا.',
    lead: 'في كيتا ترتفع رسوم التوصيل على المطعم مع قيمة السلة، وحدود الشرائح هي 30 و45 و60 و75 ريالًا. نحو ربع الطلبات التي تحتوي على مشروب تتجاوز حدًّا بسبب المشروب وحده، فينتقل الطلب كله إلى شريحة أغلى. فهل ما زال بيع المشروب مجديًا؟',
    price: 'سعر المشروب مقارنةً بسعر القائمة الحالي', comm: 'العمولة',
    presets: ['مجانًا (عرض)', 'نصف السعر', 'السعر الحالي', '+20%'],
    month: 'بناءً على', pushed: 'طلبًا نقلها المشروب إلى شريحة أعلى',
    lines: ['مبيعات المشروب', 'تكلفة المشروب', 'العمولة على المشروب', 'رسوم التوصيل الإضافية', 'ما يربحه المطعم من المشروب'],
    ok: (v) => `مجدٍ: +${v} لكل طلب`, bad: (v) => `خاسر: −${v} لكل طلب`,
    be: (p) => `نقطة التعادل عند ${p}% من السعر الحالي. وتحتها يكلّف كل مشروب ينقل السلة إلى شريحة أعلى أكثر مما يجلبه.`,
  }
};

function simHTML() {
  const s = SIM[S.lang];
  const ms = uniq((D.delivery_tiers || []).map((r) => r.month)).sort();
  return `<section class="finding" id="f-sim"><div class="wrap finding-in">
    <div><span class="tag">${s.tag}</span><h2>${s.h}</h2><p>${s.lead}</p></div>
    <div class="fig sim">
      <label><span class="row"><span>${s.month}</span></span><select id="simMonth" class="chip">${ms.map((m) => `<option value="${m}">${S.month(m)}</option>`).join('')}</select></label>
      <label><span class="row"><span>${s.price}</span><output id="simPriceOut"></output></span>
        <input type="range" id="simPrice" min="0" max="150" step="5" value="100"></label>
      <div class="presets" role="group">${[0, 50, 100, 120].map((v, i) => `<button type="button" data-v="${v}">${s.presets[i]}</button>`).join('')}</div>
      <label><span class="row"><span>${s.comm}</span><output id="simCommOut"></output></span>
        <input type="range" id="simComm" min="0" max="30" step="0.5" value="19"></label>
      <div id="simResult"></div>
    </div></div></section>`;
}

function simRender() {
  const s = SIM[S.lang];
  const sel = document.getElementById('simMonth');
  if (!sel) return;
  if (!sel.dataset.init) { sel.value = sel.options[sel.options.length - 1].value; sel.dataset.init = '1'; }
  const rows = (D.delivery_tiers || []).filter((r) => r.month === sel.value && r.platform === 'Keeta');
  const pushed = sum(rows, (r) => r.pushed_up_by_drink), extra = sum(rows, (r) => r.extra_delivery_cost);
  const rev0 = sum(rows, (r) => r.pushed_drink_revenue), cost = sum(rows, (r) => r.pushed_drink_cost);
  const p = +document.getElementById('simPrice').value / 100, c = +document.getElementById('simComm').value / 100;
  document.getElementById('simPriceOut').textContent = `${Math.round(p * 100)}%`;
  document.getElementById('simCommOut').textContent = `${S.fmt(c * 100, 1)}%`;
  document.querySelectorAll('.presets button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.v === Math.round(p * 100))));
  const rev = rev0 * p, comm = rev * c, net = rev - cost - comm - extra;
  const per = pushed ? net / pushed : 0;
  const be = rev0 && c < 1 ? Math.round(100 * (cost + extra) / (rev0 * (1 - c))) : null;
  const ok = net >= 0;
  document.getElementById('simResult').innerHTML =
    `<div class="sim-result ${ok ? 'ok' : 'bad'}"><strong>${ok ? s.ok(S.sar(per, 2)) : s.bad(S.sar(-per, 2))}</strong>${be != null ? s.be(be) : ''}</div>
     <table class="sim-lines"><tbody>
       <tr><td>${S.fmt(pushed)} ${s.pushed}</td><td class="n"></td></tr>
       <tr><td>${s.lines[0]}</td><td class="n">${S.sar(rev)}</td></tr>
       <tr><td>${s.lines[1]}</td><td class="n">−${S.sar(cost)}</td></tr>
       <tr><td>${s.lines[2]}</td><td class="n">−${S.sar(comm)}</td></tr>
       <tr><td>${s.lines[3]}</td><td class="n">−${S.sar(extra)}</td></tr>
       <tr><td>${s.lines[4]}</td><td class="n ${ok ? 'money gain' : 'money'}">${S.sar(net)}</td></tr>
     </tbody></table>`;
}

/* ---------- page ---------- */
function renderHero() {
  const leaks = STORIES.filter((s) => s.leak).map((s) => ({ s, v: s.leak() || 0 })).sort((a, b) => b.v - a.v);
  const total = sum(leaks, (x) => x.v);
  const totalTxt = S.lang === 'ar' ? `${S.k(total)} ريال` : `SAR ${S.k(total)}`;
  document.getElementById('heroTitle').innerHTML = t('title')(`<span class="money">${S.esc(totalTxt)}</span>`);
  document.title = S.lang === 'ar' ? `${totalTxt} تسرّبت: تحليلات تطبيقات التوصيل` : `${totalTxt} slipped through: delivery-app analytics`;
  document.getElementById('heroSub').textContent = t('sub');
  document.getElementById('capTopline').textContent = t('capTopline');
  document.getElementById('capLeak').textContent = t('capLeak');
  const max = leaks[0] ? leaks[0].v : 1;
  document.getElementById('leaks').innerHTML = leaks.map(({ s, v }) =>
    `<li><a href="#f-${s.id}">${S.esc(s[S.lang]().leakName)}</a><span class="money">${S.esc(S.sar(v))}</span>
      <span class="bar-track" aria-hidden="true"><span class="bar-fill" style="width:${(100 * v / max).toFixed(1)}%;display:block"></span></span></li>`).join('') +
    `<li class="total"><span>${t('total')}</span><span class="money">${S.esc(S.sar(total))}</span></li>`;

  const mo = D.monthly_overview || [];
  const ms = uniq(mo.map((r) => r.month)).sort();
  const vals = ms.map((m) => { const r = mo.filter((x) => x.month === m); return r.length ? sum(r, (x) => x.net_sales) / r[0].days_in_month : null; });
  S.chart('chTopline', {
    type: 'bar',
    data: { labels: ms.map((m) => S.month(m, false)), datasets: [{ label: t('capTopline'), data: vals, backgroundColor: '#9fb3ad', barThickness: 28 }] },
    options: { interaction: { mode: 'nearest', intersect: false }, scales: { x: { grid: { display: false } }, y: { min: 0, ticks: { callback: (v) => S.k(v) } } },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => S.sar(c.raw) } } } }
  });
}

function renderStories() {
  const host = document.getElementById('findings');
  host.innerHTML = STORIES.map((s) => {
    const x = s[S.lang]();
    const fig = s.table ? `<div id="fig-${s.id}"></div>` : `<div class="chart"><canvas id="ch-${s.id}" role="img" aria-label="${S.esc(x.cap)}"></canvas></div>`;
    return `<section class="finding" id="f-${s.id}"><div class="wrap finding-in">
      <div><span class="tag">${S.esc(x.tag)}</span><h2>${S.esc(x.h)}</h2>
        <p class="cost${x.neutral ? ' neutral' : ''}">${S.esc(x.cost)}</p>
        <h3>${t('happened')}</h3><p>${S.esc(x.what)}</p>
        <h3>${t('todo')}</h3><p class="do">${S.esc(x.todo)}</p></div>
      <figure class="fig"><figcaption>${S.esc(x.cap)}</figcaption>${fig}<p class="src">${t('src')} ${S.esc(s.model)}</p></figure>
    </div></section>`;
  }).join('') + simHTML();
  STORIES.forEach((s) => { if (s.chart) s.chart(`ch-${s.id}`); if (s.table) s.table(document.getElementById(`fig-${s.id}`)); });
  ['simMonth', 'simPrice', 'simComm'].forEach((id) => document.getElementById(id).addEventListener('input', simRender));
  document.querySelectorAll('.presets button').forEach((b) => b.addEventListener('click', () => {
    document.getElementById('simPrice').value = b.dataset.v; simRender();
  }));
  simRender();
}

function render() {
  S.header('report');
  S.text(T);
  renderHero();
  renderStories();
  S.freshness(D.manifest);
}

(async () => {
  S.chartDefaults();
  S.onLang(render);
  D = await S.load(FILES);
  S.apply();
})();
