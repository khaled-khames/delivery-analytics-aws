/* Delivery Apps Analytics — dashboard.
   Reads the JSON files the KPI-builder Lambda publishes (data/*.json) and renders them.
   No build step, no framework: Chart.js (vendored) + plain JS. */
'use strict';

const DATA_DIR = 'data/';
const FILES = ['manifest', 'monthly_overview', 'platform_costs', 'compensations', 'funnel_weekly',
  'customers_monthly', 'pos_reconciliation', 'settlements', 'availability', 'delivery_tiers',
  'daily_trend', 'branch_quality_weekly', 'staff_deductions'];

const PLATFORMS = ['HungerStation', 'Keeta', 'Jahez', 'Ninja', 'The Chefz'];
const PCOLOR = { HungerStation: '#d9822b', Keeta: '#1f8a7c', Jahez: '#c2414b', Ninja: '#5b5bd6', 'The Chefz': '#7d8b98' };
const BRANCH_COLORS = ['#1f6f66', '#d9822b', '#c2414b', '#5b5bd6', '#8a6d3b', '#2f7d4a', '#7d8b98'];

const T = {
  en: {
    eyebrow: 'Portfolio project · synthetic data, real problems',
    title: 'Delivery Apps Analytics on AWS',
    lede: 'A serverless analytics platform for a fictional multi-brand restaurant group selling through Saudi delivery apps. Every number below is computed in Amazon Athena from a Parquet data lake and refreshed daily by AWS Lambda.',
    p_s3: 'Parquet data lake, partitioned by month', p_glue: 'Catalog + partition projection',
    p_athena: '12 SQL models, pay-per-scan', p_lambda: 'Daily KPI builder (EventBridge)', p_cf: 'Static dashboard, private bucket',
    fresh: (m) => `Last refresh ${m.time} · ${m.q} Athena queries · ${m.mb} MB scanned · ${m.sec}s`,
    s_kpi: 'Group overview', month: 'Month',
    dailySales: 'Daily net sales', k_orders: 'Avg daily orders', k_sales: 'Avg daily net sales (SAR)', k_aov: 'Average order value (SAR)', k_cost: 'Platform cost, % of net sales',
    vsPrev: (p) => `vs previous month (${p})`, noPrev: 'first month in data',
    s_sales: 'Sales', n_sales: 'Months are compared on daily averages, so a 30-day month is never “worse” than a 31-day one. Net sales are after all discounts.',
    c_daily: 'Daily net sales (SAR) and 7-day average', c_platform_month: 'Avg daily net sales by app (SAR)',
    ev: ['14 Sep · Narjis branch outage: zero orders', '23 Sep · National Day peak', '27 Oct · POS integration down at Aziziyah', '19–22 Nov · White Friday promo, Smash House on Keeta', '1 Dec · Keeta contract renewed'],
    s_cost: 'What each app really costs', n_cost: 'Commission is only part of the bill. Delivery contribution, subscriber (free-delivery) fees, restaurant-funded discounts and compensations are added, all as a percentage of net sales after discount.',
    capCost: (m) => `Cost breakdown by app, ${m} (% of net sales)`, c_cost_trend: 'Total cost % by month',
    commission: 'Commission', delivery: 'Delivery', subscriber: 'Subscriber fee', discount: 'Restaurant-funded discount', comp: 'Compensations', total: 'Total',
    fKeeta: (a, b) => `<b>Finding:</b> Keeta's renewal on 1 Dec cut commission from 17% to 15%, but added +1 SAR to every delivery tier (+3 SAR in the Eastern region). Total cost moved from ${a}% (Nov) to ${b}% (Dec): the headline cut is mostly given back through delivery fees.`,
    s_sim: 'Simulator: is the drink add-on worth it?', n_sim: 'On tier-based apps the delivery fee the restaurant pays rises with basket value. A cheap drink can push a basket over a threshold (35 / 45 / 60 / 75 SAR) and the whole order moves to a more expensive tier. Only Keeta uses tiers in this dataset.',
    sim_month: 'Month', sim_price: 'Drink price vs current menu', sim_comm: 'Commission rate',
    sim_hint: '0% = drinks given free as a promotion. Assumes the same orders would still cross the threshold.',
    pushed: 'Orders pushed up a tier by the drink', extra: 'Extra delivery fees (SAR)', rev: 'Drink revenue (SAR)',
    cost: 'Drink food cost (SAR)', commAmt: 'Commission on drinks (SAR)', margin: 'Net margin on these orders (SAR)',
    perOrder: 'per order', breakeven: (p) => `Break-even drink price: ${p}% of the current menu price.`,
    okV: (m) => `The drink still pays for its own tier jump: +${m} SAR per pushed order.`,
    badV: (m) => `At this price the drink loses ${m} SAR per pushed order once the higher delivery tier is counted.`,
    s_comp: 'Compensations and appeals', n_comp: 'Who is responsible decides who pays. Branch-caused cases are recharged to staff; platform- and rider-caused cases are appealed. Periods run from the 26th to the 25th, like the apps’ statements.',
    c_comp_party: 'Compensation amount by responsible party (SAR) and recovered by appeals', c_branch_comp: 'Weekly compensation rate by branch (% of orders)',
    Branch: 'Branch', Platform: 'Platform', Rider: 'Rider', recovered: 'Recovered by appeals',
    fRawdah: (w, r) => `<b>Finding:</b> Rawdah's compensation rate jumped to ${r}% in the week of ${w} while ratings fell — a kitchen quality issue that the weekly view catches within days, not at month end.`,
    s_cust: 'Customers and conversion', n_cust: 'Funnel data from the apps’ partner portals: store visits → menu views → add to cart → checkout → order.',
    c_funnel: 'Cart → checkout conversion by app, weekly (%)', c_newcust: 'New-customer share of orders by app (%)',
    s_ops: 'Operations and money checks', n_ops: 'The checks a delivery-ops team runs every week: are stores online, did every app order reach the POS at the right price, and did each app pay what its statement says, on time?',
    c_avail: 'Avg offline minutes per store per day', c_pos: 'POS reconciliation by month', missingVal: 'Orders missing in POS (SAR)', mismatch: 'Price mismatch vs POS (SAR)',
    c_settle: 'Settlements with issues', capStaff: (p) => `Staff deductions by branch, period ${p} (SAR)`,
    th_app: 'App', th_brand: 'Brand', th_period: 'Period', th_expected: 'Expected', th_paid: 'Paid', th_gap: 'Gap', th_late: 'Days late', th_note: 'Note', th_branch: 'Branch',
    s_about: 'About this project',
    about1: 'Built by Khaled Khames from experience running delivery-app sales and operations for a Saudi restaurant group. The data is generated (≈122k orders, Jul–Dec 2026) but each scenario — tier jumps, contract renewals, early closing, POS price drift, late or short settlements, a branch quality dip — comes from real problems.',
    about2: 'Stack: Python data generator → S3 (Parquet, Hive partitions) → Glue Data Catalog with partition projection → Athena workgroup with a scan cap → Lambda KPI builder on a daily EventBridge schedule → this static page on S3 + CloudFront. Everything is one SAM template; the same SQL runs locally on DuckDB.',
    foot: 'All figures are synthetic. Brands, branches and people are fictional.',
    lang: 'العربية'
  },
  ar: {
    eyebrow: 'مشروع للعرض · بيانات مُولَّدة ومشكلات حقيقية',
    title: 'تحليلات تطبيقات التوصيل على AWS',
    lede: 'منصة تحليلات بلا خوادم لمجموعة مطاعم متعددة العلامات (افتراضية) تبيع عبر تطبيقات التوصيل في السعودية. كل رقم في هذه الصفحة يُحسب في Amazon Athena من بحيرة بيانات بصيغة Parquet ويُحدَّث يوميًا عبر AWS Lambda.',
    p_s3: 'بحيرة بيانات Parquet مقسّمة بالشهر', p_glue: 'فهرس الجداول وإسقاط الأقسام',
    p_athena: '12 نموذج SQL، الدفع حسب المسح', p_lambda: 'بناء المؤشرات يوميًا (EventBridge)', p_cf: 'لوحة ثابتة من حاوية خاصة',
    fresh: (m) => `آخر تحديث ${m.time} · ${m.q} استعلامًا في Athena · ${m.mb} ميجابايت ممسوحة · ${m.sec} ث`,
    s_kpi: 'نظرة عامة على المجموعة', month: 'الشهر',
    dailySales: 'صافي المبيعات اليومي', k_orders: 'متوسط الطلبات اليومية', k_sales: 'متوسط صافي المبيعات اليومي (ريال)', k_aov: 'متوسط قيمة الطلب (ريال)', k_cost: 'تكلفة التطبيقات من صافي المبيعات',
    vsPrev: (p) => `مقارنةً بالشهر السابق (${p})`, noPrev: 'أول شهر في البيانات',
    s_sales: 'المبيعات', n_sales: 'تُقارَن الأشهر بالمتوسط اليومي، حتى لا يبدو شهر من 30 يومًا أسوأ من شهر من 31 يومًا. صافي المبيعات بعد جميع الخصومات.',
    c_daily: 'صافي المبيعات اليومي (ريال) ومتوسط 7 أيام', c_platform_month: 'متوسط صافي المبيعات اليومي حسب التطبيق (ريال)',
    ev: ['14 سبتمبر · توقف فرع النرجس: صفر طلبات', '23 سبتمبر · ذروة اليوم الوطني', '27 أكتوبر · تعطل الربط مع نظام الكاشير في العزيزية', '19–22 نوفمبر · عرض الجمعة البيضاء لسماش هاوس على كيتا', '1 ديسمبر · تجديد عقد كيتا'],
    s_cost: 'التكلفة الحقيقية لكل تطبيق', n_cost: 'العمولة جزء من الفاتورة فقط؛ تُضاف مساهمة التوصيل، ورسوم المشتركين (التوصيل المجاني)، والخصومات التي يتحملها المطعم، والتعويضات. وكلها نسبة من صافي المبيعات بعد الخصم.',
    capCost: (m) => `تفصيل التكلفة حسب التطبيق، ${m} (% من صافي المبيعات)`, c_cost_trend: 'إجمالي التكلفة % حسب الشهر',
    commission: 'العمولة', delivery: 'التوصيل', subscriber: 'رسوم المشتركين', discount: 'خصم على المطعم', comp: 'التعويضات', total: 'الإجمالي',
    fKeeta: (a, b) => `<b>الملاحظة:</b> خفّض تجديد عقد كيتا في 1 ديسمبر العمولة من 17% إلى 15%، لكنه أضاف ريالًا لكل شريحة توصيل (و3 ريالات في المنطقة الشرقية). انتقل إجمالي التكلفة من ${a}% (نوفمبر) إلى ${b}% (ديسمبر)؛ أي إن معظم التخفيض استُرِدّ عبر رسوم التوصيل.`,
    s_sim: 'محاكي: هل يستحق المشروب الإضافي؟', n_sim: 'في التطبيقات التي تعتمد شرائح التوصيل، ترتفع رسوم التوصيل على المطعم مع قيمة السلة. قد يدفع مشروب رخيص السلة فوق حدٍّ (35 / 45 / 60 / 75 ريالًا) فينتقل الطلب كله إلى شريحة أغلى. كيتا هو التطبيق الوحيد بالشرائح في هذه البيانات.',
    sim_month: 'الشهر', sim_price: 'سعر المشروب مقارنةً بسعر القائمة', sim_comm: 'نسبة العمولة',
    sim_hint: '0% يعني تقديم المشروب مجانًا ضمن عرض. يفترض المحاكي أن الطلبات نفسها ستتجاوز الحد.',
    pushed: 'طلبات انتقلت لشريحة أعلى بسبب المشروب', extra: 'رسوم توصيل إضافية (ريال)', rev: 'إيراد المشروبات (ريال)',
    cost: 'تكلفة المشروبات (ريال)', commAmt: 'العمولة على المشروبات (ريال)', margin: 'صافي الهامش في هذه الطلبات (ريال)',
    perOrder: 'لكل طلب', breakeven: (p) => `سعر التعادل للمشروب: ${p}% من سعر القائمة الحالي.`,
    okV: (m) => `المشروب يغطي تكلفة انتقال الشريحة: +${m} ريال لكل طلب انتقل.`,
    badV: (m) => `بهذا السعر يخسر المشروب ${m} ريال في كل طلب انتقل بعد احتساب شريحة التوصيل الأعلى.`,
    s_comp: 'التعويضات والاعتراضات', n_comp: 'الجهة المسؤولة تحدد من يدفع: حالات الفرع تُحمَّل على الموظفين، وحالات التطبيق والمندوب يُعترض عليها. تمتد الفترة من يوم 26 إلى يوم 25 مثل كشوف التطبيقات.',
    c_comp_party: 'مبلغ التعويضات حسب الجهة المسؤولة (ريال) والمسترد بالاعتراض', c_branch_comp: 'نسبة التعويضات الأسبوعية حسب الفرع (% من الطلبات)',
    Branch: 'الفرع', Platform: 'التطبيق', Rider: 'المندوب', recovered: 'المسترد بالاعتراض',
    fRawdah: (w, r) => `<b>الملاحظة:</b> قفزت نسبة التعويضات في فرع الروضة إلى ${r}% في أسبوع ${w} مع تراجع التقييم؛ مشكلة جودة في المطبخ يكشفها العرض الأسبوعي خلال أيام لا في نهاية الشهر.`,
    s_cust: 'العملاء والتحويل', n_cust: 'بيانات القمع من بوابات الشركاء في التطبيقات: زيارات المتجر ← مشاهدة القائمة ← الإضافة للسلة ← الدفع ← الطلب.',
    c_funnel: 'التحويل من السلة إلى الدفع حسب التطبيق، أسبوعيًا (%)', c_newcust: 'حصة العملاء الجدد من الطلبات حسب التطبيق (%)',
    s_ops: 'التشغيل ومطابقة الأموال', n_ops: 'الفحوصات التي يجريها فريق تشغيل التوصيل كل أسبوع: هل المتاجر متاحة؟ هل وصل كل طلب إلى نظام الكاشير بالسعر الصحيح؟ وهل دفع كل تطبيق ما في كشفه وفي موعده؟',
    c_avail: 'متوسط دقائق الإغلاق لكل متجر يوميًا', c_pos: 'مطابقة نظام الكاشير حسب الشهر', missingVal: 'طلبات غير موجودة في الكاشير (ريال)', mismatch: 'فرق الأسعار مع الكاشير (ريال)',
    c_settle: 'التسويات التي بها ملاحظات', capStaff: (p) => `خصومات الموظفين حسب الفرع، فترة ${p} (ريال)`,
    th_app: 'التطبيق', th_brand: 'العلامة', th_period: 'الفترة', th_expected: 'المتوقع', th_paid: 'المدفوع', th_gap: 'الفرق', th_late: 'أيام التأخير', th_note: 'ملاحظة', th_branch: 'الفرع',
    s_about: 'عن المشروع',
    about1: 'أعدّه خالد خميس من خبرته في إدارة مبيعات وتشغيل تطبيقات التوصيل لمجموعة مطاعم سعودية. البيانات مُولَّدة (نحو 122 ألف طلب، يوليو–ديسمبر 2026)، لكن كل سيناريو فيها مأخوذ من مشكلات حقيقية: انتقال الشرائح، وتجديد العقود، والإغلاق المبكر، واختلاف الأسعار في الكاشير، وتأخر التسويات أو نقصها، وتراجع جودة فرع.',
    about2: 'التقنيات: مولّد بيانات بلغة Python ← S3 (Parquet بأقسام Hive) ← فهرس Glue مع إسقاط الأقسام ← مجموعة عمل Athena بحد أقصى للمسح ← دالة Lambda تبني المؤشرات يوميًا بجدول EventBridge ← هذه الصفحة الثابتة على S3 وCloudFront. كل ذلك في قالب SAM واحد، ونفس استعلامات SQL تعمل محليًا على DuckDB.',
    foot: 'جميع الأرقام مُولَّدة، والعلامات والفروع والأشخاص افتراضيون.',
    lang: 'English'
  }
};
const AR_NAMES = {
  HungerStation: 'هنقرستيشن', Keeta: 'كيتا', Jahez: 'جاهز', Ninja: 'نينجا', 'The Chefz': 'ذا شفز',
  Olaya: 'العليا', Malqa: 'الملقا', Narjis: 'النرجس', Rawdah: 'الروضة', Aziziyah: 'العزيزية', Khobar: 'الخبر', Sulaimaniyah: 'السليمانية'
};
const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
};

let LANG = 'en';
try { if (localStorage.getItem('daLang') === 'ar') LANG = 'ar'; } catch (e) { /* storage unavailable */ }
const D = {};
const charts = {};

const t = (k) => T[LANG][k];
const nm = (s) => (LANG === 'ar' && AR_NAMES[s]) || s;
const mLabel = (ym) => { const [y, m] = ym.split('-'); return `${MONTHS[LANG][+m - 1]} ${y}`; };
const mShort = (ym) => MONTHS[LANG][+ym.split('-')[1] - 1];
const dLabel = (d) => { const [, m, day] = d.split('-'); return `${+day} ${MONTHS[LANG][+m - 1]}`; };
const fmt = (v, dec = 0) => (v == null || isNaN(v)) ? '–' :
  Number(v).toLocaleString(LANG === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const sum = (arr, f) => arr.reduce((a, r) => a + (+f(r) || 0), 0);
const uniq = (arr) => [...new Set(arr)];
const el = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function load() {
  const res = await Promise.all(FILES.map((f) => fetch(DATA_DIR + f + '.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null)));
  FILES.forEach((f, i) => { D[f] = res[i] || (f === 'manifest' ? null : []); });
}

function chart(id, cfg) {
  if (charts[id]) charts[id].destroy();
  const base = {
    responsive: true, maintainAspectRatio: false, animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { position: 'bottom', rtl: LANG === 'ar', labels: { boxWidth: 10, boxHeight: 10, font: { size: 11 } } },
      tooltip: { rtl: LANG === 'ar' } },
    scales: {}
  };
  cfg.options = Object.assign(base, cfg.options || {});
  cfg.options.plugins = Object.assign(base.plugins, (cfg.options && cfg.options.plugins) || {});
  charts[id] = new Chart(el(id), cfg);
}

function applyText() {
  document.documentElement.lang = LANG;
  document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  document.title = t('title');
  document.querySelectorAll('[data-i]').forEach((n) => { const v = t(n.dataset.i); if (typeof v === 'string') n.textContent = v; });
  el('langBtn').textContent = t('lang');
  const m = D.manifest;
  if (m) {
    const when = new Date(m.generated_at);
    el('fresh').textContent = t('fresh')({
      time: when.toLocaleString(LANG === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' }),
      q: Object.keys(m.queries || {}).length, mb: fmt(m.total_scanned_mb, 1), sec: fmt(m.duration_sec, 1)
    });
  }
  el('events').innerHTML = t('ev').map((e) => `<li>${esc(e)}</li>`).join('');
}

/* ---------- KPIs ---------- */
function months() { return uniq(D.monthly_overview.map((r) => r.month)).sort(); }

function monthTotals(m) {
  const rows = D.monthly_overview.filter((r) => r.month === m);
  if (!rows.length) return null;
  const days = rows[0].days_in_month;
  const orders = sum(rows, (r) => r.delivered_orders), sales = sum(rows, (r) => r.net_sales);
  const pc = D.platform_costs.filter((r) => r.month === m);
  const cost = sum(pc, (r) => r.net_sales * r.total_cost_pct) / (sum(pc, (r) => r.net_sales) || 1);
  return { orders: orders / days, sales: sales / days, aov: sales / orders, cost };
}

function renderKpis() {
  const ms = months(), sel = el('monthSel');
  if (!sel.options.length) { ms.forEach((m) => sel.add(new Option(m, m))); sel.value = ms[ms.length - 1]; }
  [...sel.options].forEach((o) => { o.text = mLabel(o.value); });
  const m = sel.value, i = ms.indexOf(m), cur = monthTotals(m), prev = i > 0 ? monthTotals(ms[i - 1]) : null;
  const cards = [['k_orders', 'orders', 0, false], ['k_sales', 'sales', 0, false], ['k_aov', 'aov', 2, false], ['k_cost', 'cost', 1, true]];
  el('kpis').innerHTML = cards.map(([label, key, dec, lowerIsBetter]) => {
    let delta = `<span class="flat">${t('noPrev')}</span>`;
    if (prev) {
      const isPct = key === 'cost';
      const diff = isPct ? cur[key] - prev[key] : (cur[key] / prev[key] - 1) * 100;
      const good = lowerIsBetter ? diff < 0 : diff > 0;
      const cls = Math.abs(diff) < 0.05 ? 'flat' : good ? 'up' : 'down';
      const txt = (diff > 0 ? '+' : '') + fmt(diff, 1) + (isPct ? ' pp' : '%');
      delta = `<span class="${cls}">${txt}</span> <span class="flat">${t('vsPrev')(mLabel(ms[i - 1]))}</span>`;
    }
    return `<div class="kpi"><div class="l">${t(label)}</div><div class="v">${fmt(cur[key], dec)}${key === 'cost' ? '%' : ''}</div><div class="d">${delta}</div></div>`;
  }).join('');
}

/* ---------- Sales ---------- */
function renderSales() {
  const byDate = {};
  D.daily_trend.forEach((r) => { byDate[r.business_date] = (byDate[r.business_date] || 0) + r.net_sales; });
  const dates = Object.keys(byDate).sort(), vals = dates.map((d) => byDate[d]);
  const ma = vals.map((_, i) => (i < 6 ? null : vals.slice(i - 6, i + 1).reduce((a, b) => a + b, 0) / 7));
  chart('chDaily', {
    type: 'line',
    data: { labels: dates.map(dLabel), datasets: [
      { label: t('dailySales'), data: vals, borderColor: '#b9c7c4', borderWidth: 1, pointRadius: 0 },
      { label: '7d', data: ma, borderColor: '#1f6f66', borderWidth: 2, pointRadius: 0 }] },
    options: { scales: { x: { ticks: { maxTicksLimit: 8 }, grid: { display: false } }, y: { ticks: { callback: (v) => fmt(v / 1000) + 'k' } } } }
  });
  const ms = months();
  chart('chPlatMonth', {
    type: 'bar',
    data: { labels: ms.map(mLabel), datasets: PLATFORMS.map((p) => ({
      label: nm(p), backgroundColor: PCOLOR[p],
      data: ms.map((m) => { const rows = D.monthly_overview.filter((r) => r.month === m && r.platform === p);
        return rows.length ? sum(rows, (r) => r.net_sales) / rows[0].days_in_month : 0; }) })) },
    options: { scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: (v) => fmt(v / 1000) + 'k' } } } }
  });
}

/* ---------- Costs ---------- */
function renderCosts() {
  const m = el('monthSel').value;
  el('capCost').textContent = t('capCost')(mLabel(m));
  const rows = PLATFORMS.map((p) => D.platform_costs.find((r) => r.month === m && r.platform === p)).filter(Boolean);
  const parts = [['commission', 'commission_pct', '#1f6f66'], ['delivery', 'delivery_pct', '#d9822b'], ['subscriber', 'subscriber_fee_pct', '#5b5bd6'],
    ['discount', 'restaurant_discount_pct', '#c2414b'], ['comp', 'net_compensation_pct', '#7d8b98']];
  chart('chCost', {
    type: 'bar',
    data: { labels: rows.map((r) => nm(r.platform)), datasets: parts.map(([k, f, c]) => ({ label: t(k), backgroundColor: c, data: rows.map((r) => r[f]) })) },
    options: { indexAxis: 'y', scales: { x: { stacked: true, ticks: { callback: (v) => v + '%' } }, y: { stacked: true, reverse: false, grid: { display: false } } },
      plugins: { tooltip: { rtl: LANG === 'ar', callbacks: { footer: (items) => `${t('total')}: ${fmt(sum(items, (i) => i.raw), 1)}%` } } } }
  });
  const ms = months();
  chart('chCostTrend', {
    type: 'line',
    data: { labels: ms.map(mLabel), datasets: PLATFORMS.map((p) => ({ label: nm(p), borderColor: PCOLOR[p], backgroundColor: PCOLOR[p], pointRadius: 3,
      data: ms.map((mm) => (D.platform_costs.find((r) => r.month === mm && r.platform === p) || {}).total_cost_pct ?? null) })) },
    options: { scales: { y: { ticks: { callback: (v) => v + '%' } }, x: { grid: { display: false } } } }
  });
  const k = (mm) => (D.platform_costs.find((r) => r.month === mm && r.platform === 'Keeta') || {}).total_cost_pct;
  el('fKeeta').innerHTML = k('2026-11') != null && k('2026-12') != null ? t('fKeeta')(fmt(k('2026-11'), 1), fmt(k('2026-12'), 1)) : '';
}

/* ---------- Simulator ---------- */
function renderSim() {
  const sel = el('simMonth'), ms = uniq(D.delivery_tiers.map((r) => r.month)).sort();
  if (!sel.options.length) { ms.forEach((m) => sel.add(new Option(m, m))); sel.value = ms[ms.length - 1] || ''; }
  [...sel.options].forEach((o) => { o.text = mLabel(o.value); });
  const rows = D.delivery_tiers.filter((r) => r.month === sel.value);
  const pushed = sum(rows, (r) => r.pushed_up_by_drink), extra = sum(rows, (r) => r.extra_delivery_cost);
  const rev0 = sum(rows, (r) => r.pushed_drink_revenue), dcost = sum(rows, (r) => r.pushed_drink_cost);
  const price = +el('simPrice').value / 100, comm = +el('simComm').value / 100;
  el('simPriceOut').textContent = el('simPrice').value + '%';
  el('simCommOut').textContent = fmt(+el('simComm').value, 1) + '%';
  const rev = rev0 * price, commAmt = rev * comm, margin = rev - dcost - commAmt - extra;
  const per = pushed ? margin / pushed : 0;
  const be = rev0 && (1 - comm) > 0 ? Math.round(100 * (dcost + extra) / (rev0 * (1 - comm))) : null;
  const card = (l, v, sub) => `<div class="c"><div class="l">${l}</div><div class="v">${v}</div>${sub ? `<div class="l">${sub}</div>` : ''}</div>`;
  el('simOut').innerHTML =
    card(t('pushed'), fmt(pushed)) + card(t('extra'), fmt(extra)) + card(t('rev'), fmt(rev)) +
    card(t('cost'), fmt(dcost)) + card(t('commAmt'), fmt(commAmt)) +
    card(t('margin'), `<span class="${margin >= 0 ? 'up' : 'down'}">${fmt(margin)}</span>`, `${fmt(per, 2)} ${t('perOrder')}`) +
    `<div class="verdict ${margin >= 0 ? 'ok' : 'bad'}">${margin >= 0 ? t('okV')(fmt(per, 2)) : t('badV')(fmt(-per, 2))} ${be != null ? t('breakeven')(be) : ''}</div>`;
}

/* ---------- Compensations ---------- */
function renderComp() {
  const lastM = months().slice(-1)[0];
  const periods = uniq(D.compensations.map((r) => r.compensation_period)).filter((p) => p <= lastM).sort();
  const parties = [['Branch', '#c2414b'], ['Platform', '#d9822b'], ['Rider', '#5b5bd6']];
  chart('chComp', {
    type: 'bar',
    data: { labels: periods.map(mLabel), datasets: [
      ...parties.map(([p, c]) => ({ label: t(p), backgroundColor: c, stack: 's',
        data: periods.map((m) => sum(D.compensations.filter((r) => r.compensation_period === m && r.responsible_party === p), (r) => r.compensation_amount)) })),
      { type: 'line', label: t('recovered'), borderColor: '#1f6f66', backgroundColor: '#1f6f66', pointRadius: 3,
        data: periods.map((m) => sum(D.compensations.filter((r) => r.compensation_period === m), (r) => r.recovered)) }] },
    options: { scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: (v) => fmt(v / 1000) + 'k' } } } }
  });
  const weeks = uniq(D.branch_quality_weekly.map((r) => r.week_start)).sort();
  const branches = uniq(D.branch_quality_weekly.map((r) => r.branch)).sort();
  chart('chBranchComp', {
    type: 'line',
    data: { labels: weeks.map(dLabel), datasets: branches.map((b, i) => ({
      label: nm(b), borderColor: b === 'Rawdah' ? '#c2414b' : '#c3c9cf', backgroundColor: b === 'Rawdah' ? '#c2414b' : '#c3c9cf',
      borderWidth: b === 'Rawdah' ? 2.5 : 1.1, pointRadius: 0, order: b === 'Rawdah' ? 0 : 1,
      data: weeks.map((w) => (D.branch_quality_weekly.find((r) => r.week_start === w && r.branch === b) || {}).compensation_rate_pct ?? null) })) },
    options: { scales: { x: { ticks: { maxTicksLimit: 8 }, grid: { display: false } }, y: { ticks: { callback: (v) => v + '%' } } } }
  });
  const raw = D.branch_quality_weekly.filter((r) => r.branch === 'Rawdah');
  const peak = raw.reduce((a, r) => (!a || r.compensation_rate_pct > a.compensation_rate_pct ? r : a), null);
  el('fRawdah').innerHTML = peak ? t('fRawdah')(dLabel(peak.week_start), fmt(peak.compensation_rate_pct, 1)) : '';
}

/* ---------- Customers ---------- */
function renderCust() {
  const weeks = uniq(D.funnel_weekly.map((r) => r.week_start)).sort();
  chart('chFunnel', {
    type: 'line',
    data: { labels: weeks.map(dLabel), datasets: PLATFORMS.map((p) => ({ label: nm(p), borderColor: PCOLOR[p], backgroundColor: PCOLOR[p], pointRadius: 0, borderWidth: 1.6,
      data: weeks.map((w) => (D.funnel_weekly.find((r) => r.week_start === w && r.platform === p) || {}).cart_to_checkout_pct ?? null) })) },
    options: { scales: { x: { ticks: { maxTicksLimit: 8 }, grid: { display: false } }, y: { ticks: { callback: (v) => v + '%' } } } }
  });
  const ms = uniq(D.customers_monthly.map((r) => r.month)).sort();
  chart('chNew', {
    type: 'line',
    data: { labels: ms.map(mLabel), datasets: PLATFORMS.map((p) => ({ label: nm(p), borderColor: PCOLOR[p], backgroundColor: PCOLOR[p], pointRadius: 3,
      data: ms.map((m) => (D.customers_monthly.find((r) => r.month === m && r.platform === p) || {}).new_customer_share_pct ?? null) })) },
    options: { scales: { x: { grid: { display: false } }, y: { min: 0, ticks: { callback: (v) => v + '%' } } } }
  });
}

/* ---------- Operations ---------- */
function renderOps() {
  const ms = uniq(D.availability.map((r) => r.month)).sort();
  const branches = uniq(D.availability.map((r) => r.branch)).sort();
  const max = Math.max(...D.availability.map((r) => r.avg_offline_min_per_store_day), 1);
  el('tAvail').innerHTML = `<table><thead><tr><th>${t('th_branch')}</th>${ms.map((m) => `<th>${esc(mShort(m))}</th>`).join('')}</tr></thead><tbody>` +
    branches.map((b) => `<tr><td>${esc(nm(b))}</td>${ms.map((m) => {
      const r = D.availability.find((x) => x.month === m && x.branch === b);
      if (!r) return '<td class="n">–</td>';
      const v = r.avg_offline_min_per_store_day, a = Math.min(0.85, v / max);
      return `<td class="n" style="background:rgba(194,65,75,${a.toFixed(2)});color:${a > 0.45 ? '#fff' : 'inherit'}">${fmt(v, 1)}</td>`;
    }).join('')}</tr>`).join('') + '</tbody></table>';

  const pm = uniq(D.pos_reconciliation.map((r) => r.business_date.slice(0, 7))).sort();
  chart('chPos', {
    type: 'bar',
    data: { labels: pm.map(mLabel), datasets: [
      { label: t('missingVal'), backgroundColor: '#c2414b', data: pm.map((m) => sum(D.pos_reconciliation.filter((r) => r.business_date.startsWith(m)), (r) => r.missing_value)) },
      { label: t('mismatch'), backgroundColor: '#d9822b', data: pm.map((m) => sum(D.pos_reconciliation.filter((r) => r.business_date.startsWith(m)), (r) => r.amount_difference)) }] },
    options: { scales: { x: { grid: { display: false } }, y: { ticks: { callback: (v) => fmt(v / 1000, 1) + 'k' } } } }
  });

  const issues = D.settlements.filter((r) => Math.abs(r.shortfall) > 5 || r.days_late > 0)
    .sort((a, b) => b.period_start.localeCompare(a.period_start));
  el('tSettle').innerHTML = `<table><thead><tr><th>${t('th_app')}</th><th>${t('th_brand')}</th><th>${t('th_period')}</th><th>${t('th_expected')}</th><th>${t('th_paid')}</th><th>${t('th_gap')}</th><th>${t('th_late')}</th><th>${t('th_note')}</th></tr></thead><tbody>` +
    issues.map((r) => `<tr><td>${esc(nm(r.platform))}</td><td>${esc(r.brand)}</td><td>${esc(dLabel(r.period_start))}–${esc(dLabel(r.period_end))}</td>` +
      `<td class="n">${fmt(r.expected_payout)}</td><td class="n">${fmt(r.paid_amount)}</td>` +
      `<td class="n ${r.shortfall > 5 ? 'down' : ''}">${fmt(r.shortfall, 2)}</td><td class="n ${r.days_late > 0 ? 'down' : ''}">${r.days_late}</td><td>${esc(r.note || '')}</td></tr>`).join('') +
    '</tbody></table>';

  const lastM = months().slice(-1)[0];
  const periods = uniq(D.staff_deductions.map((r) => r.compensation_period)).filter((p) => p <= lastM).sort();
  const lastP = periods[periods.length - 1];
  el('capStaff').textContent = lastP ? t('capStaff')(mLabel(lastP)) : '';
  const byB = {};
  D.staff_deductions.filter((r) => r.compensation_period === lastP).forEach((r) => { byB[r.branch] = (byB[r.branch] || 0) + r.amount; });
  const bs = Object.keys(byB).sort((a, b) => byB[b] - byB[a]);
  chart('chStaff', {
    type: 'bar',
    data: { labels: bs.map(nm), datasets: [{ label: t('th_branch'), backgroundColor: '#1f6f66', data: bs.map((b) => byB[b]) }] },
    options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { rtl: LANG === 'ar' } }, scales: { x: { ticks: { callback: (v) => fmt(v) } }, y: { grid: { display: false } } } }
  });
}

function renderAll() {
  applyText();
  renderKpis(); renderSales(); renderCosts(); renderSim(); renderComp(); renderCust(); renderOps();
}

async function main() {
  Chart.defaults.font.family = getComputedStyle(document.documentElement).fontFamily;
  Chart.defaults.color = '#5d6570';
  Chart.defaults.borderColor = '#ecebe6';
  await load();
  el('langBtn').addEventListener('click', () => {
    LANG = LANG === 'en' ? 'ar' : 'en';
    try { localStorage.setItem('daLang', LANG); } catch (e) { /* ignore */ }
    renderAll();
  });
  el('monthSel').addEventListener('change', () => { renderKpis(); renderCosts(); });
  ['simMonth', 'simPrice', 'simComm'].forEach((id) => el(id).addEventListener('input', renderSim));
  renderAll();
}
main();
