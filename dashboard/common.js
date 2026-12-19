/* Shared helpers for all pages: language, navigation, number/date formatting, data loading, chart defaults. */
'use strict';

const SITE = (() => {
  let lang = 'en';
  try {
    const saved = localStorage.getItem('daLang');
    if (saved === 'ar' || saved === 'en') lang = saved;
    else if ((navigator.language || '').toLowerCase().startsWith('ar')) lang = 'ar';
  } catch (e) { /* storage blocked: keep default */ }
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'ar' || q === 'en') lang = q;

  const NAV = {
    en: { mark: 'Delivery Apps <span>Analytics</span>', report: 'The findings', explore: 'Explore the data', built: 'How it’s built', other: 'العربية', gh: 'Code' },
    ar: { mark: 'تحليلات <span>تطبيقات التوصيل</span>', report: 'النتائج', explore: 'استكشف البيانات', built: 'كيف بُني', other: 'English', gh: 'الكود' }
  };
  const FOOT = {
    en: 'All figures are synthetic: the restaurant group, its brands, branches and people are fictional. Built by Khaled Khames.',
    ar: 'جميع الأرقام مُولَّدة: مجموعة المطاعم وعلاماتها وفروعها والأشخاص فيها افتراضيون. من إعداد خالد خميس.'
  };
  const MONTHS = {
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
  };
  const NAMES = {
    HungerStation: 'هنقرستيشن', Keeta: 'كيتا', Jahez: 'جاهز', Ninja: 'نينجا', 'The Chefz': 'ذا شفز',
    Olaya: 'العليا', Malqa: 'الملقا', Narjis: 'النرجس', Rawdah: 'الروضة', Aziziyah: 'العزيزية', Khobar: 'الخبر', Sulaimaniyah: 'السليمانية',
    Branch: 'الفرع', Platform: 'التطبيق', Rider: 'المندوب'
  };
  const listeners = [];

  const locale = () => (lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US');
  const fmt = (v, dec = 0) => (v == null || isNaN(v)) ? '–'
    : Number(v).toLocaleString(locale(), { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const sar = (v, dec = 0) => (lang === 'ar' ? `${fmt(v, dec)} ريال` : `SAR ${fmt(v, dec)}`);
  const k = (v) => (Math.abs(v) >= 1000 ? fmt(v / 1000, Math.abs(v) >= 10000 ? 0 : 1) + (lang === 'ar' ? ' ألف' : 'k') : fmt(v));
  const month = (ym, withYear = true) => { const [y, m] = ym.split('-'); return MONTHS[lang][+m - 1] + (withYear ? ` ${y}` : ''); };
  const day = (d) => { const [, m, dd] = d.split('-'); return `${+dd} ${MONTHS[lang][+m - 1]}`; };
  const name = (s) => (lang === 'ar' && NAMES[s]) || s;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function header(page) {
    const n = NAV[lang];
    const link = (id, href) => `<a href="${href}"${page === id ? ' aria-current="page"' : ''}>${n[id]}</a>`;
    document.getElementById('bar').innerHTML =
      `<div class="wrap bar-in"><a class="mark" href="index.html">${n.mark}</a>
        <nav class="nav" aria-label="Pages">${link('report', 'index.html')}${link('explore', 'explore.html')}${link('built', 'built.html')}</nav>
        <div class="tools"><button class="chip" id="langBtn" type="button" lang="${lang === 'en' ? 'ar' : 'en'}">${n.other}</button>
        <a class="chip" href="https://github.com/khaled-khames/delivery-analytics-aws" target="_blank" rel="noopener">${n.gh}</a></div></div>`;
    document.getElementById('langBtn').addEventListener('click', () => setLang(lang === 'en' ? 'ar' : 'en'));
    const f = document.getElementById('foot');
    if (f) f.innerHTML = `<div class="wrap"><span>${FOOT[lang]}</span><span id="fresh"></span></div>`;
  }

  function setLang(l) {
    lang = l;
    try { localStorage.setItem('daLang', l); } catch (e) { /* ignore */ }
    const u = new URL(location.href); u.searchParams.delete('lang'); history.replaceState(null, '', u);
    apply();
  }

  function apply() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    listeners.forEach((fn) => fn(lang));
  }

  // Fills [data-t] from a {en:{},ar:{}} dictionary. Values may contain simple inline HTML we wrote ourselves.
  function text(dict) {
    document.querySelectorAll('[data-t]').forEach((el) => {
      const v = dict[lang][el.dataset.t];
      if (typeof v === 'string') el.innerHTML = v;
    });
  }

  async function load(files) {
    const out = {};
    await Promise.all(files.map((f) => fetch(`data/${f}.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null).then((v) => { out[f] = v; })));
    return out;
  }

  function freshness(m) {
    const el = document.getElementById('fresh');
    if (!el || !m) return;
    const when = new Date(m.generated_at).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB',
      { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' });
    el.textContent = lang === 'ar' ? `آخر تحديث للبيانات: ${when} (بتوقيت الرياض)` : `Data refreshed ${when} (Riyadh time)`;
  }

  // Chart.js: shared defaults + a plugin that shades x-ranges with a label ("bands" option).
  const charts = {};
  const bandPlugin = {
    id: 'bands',
    beforeDatasetsDraw(chart, _a, opts) {
      const bands = (opts && opts.items) || [];
      if (!bands.length) return;
      const { ctx, chartArea: a, scales: { x } } = chart;
      ctx.save();
      bands.forEach((b) => {
        const half = (x.getPixelForValue(1) - x.getPixelForValue(0)) / 2 || 0;
        const x1 = x.getPixelForValue(b.from) - (b.pad ? half : 0), x2 = x.getPixelForValue(b.to) + (b.pad ? half : 0);
        const L = Math.max(a.left, Math.min(x1, x2)), R = Math.min(a.right, Math.max(x1, x2));
        ctx.fillStyle = b.color || 'rgba(180,35,24,.08)';
        ctx.fillRect(L, a.top, R - L, a.bottom - a.top);
        if (b.label) {
          ctx.fillStyle = b.textColor || '#8a1c13';
          ctx.font = `600 12px ${getComputedStyle(document.body).fontFamily}`;
          ctx.textAlign = 'center';
          ctx.fillText(b.label, (L + R) / 2, b.mid ? (a.top + a.bottom) / 2 : a.top + 14);
        }
      });
      ctx.restore();
    }
  };
  function chart(id, cfg) {
    if (charts[id]) charts[id].destroy();
    const rtl = lang === 'ar';
    const o = cfg.options || {};
    cfg.options = {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      ...o,
      plugins: {
        legend: { position: 'bottom', align: 'start', rtl, labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'rectRounded', font: { size: 12 } } },
        tooltip: { rtl, backgroundColor: '#15201e', padding: 10, cornerRadius: 8, titleFont: { weight: '600' }, boxPadding: 4 },
        ...(o.plugins || {})
      }
    };
    cfg.plugins = [bandPlugin, ...(cfg.plugins || [])];
    charts[id] = new Chart(document.getElementById(id), cfg);
    return charts[id];
  }
  function chartDefaults() {
    if (!window.Chart) return;
    Chart.defaults.font.family = '"Plex Arabic","Segoe UI",system-ui,sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.color = '#6f7875';
    Chart.defaults.borderColor = '#ece9e2';
    Chart.defaults.elements.line.borderWidth = 2;
    Chart.defaults.elements.line.tension = 0;
    Chart.defaults.elements.bar.borderRadius = 4;
    Chart.defaults.elements.bar.borderSkipped = 'start';
  }

  return {
    get lang() { return lang; }, onLang: (fn) => listeners.push(fn), setLang, apply, header, text, load, freshness,
    fmt, sar, k, month, day, name, esc, chart, chartDefaults, MONTHS
  };
})();
