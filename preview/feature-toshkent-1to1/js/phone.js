// UZDRIVE in-game smartphone (P key or the phone button): bank card, fines, jobs, car dealer, garage, homes,
// fuel, navigation, statistics, weather and settings. All money is fictional so'm in the local profile
// (profile.js); every purchase / payment is a profile transaction. Mouse and touch both work; while the
// phone is open the driving keys are held back so tapping the phone never steers or brakes the car.
import { profile, money, exportSaveCode, peekSaveCode, importSaveCode } from './profile.js?v=c063d10e';
import { UZ_CARS } from './uzplayer.js?v=c063d10e';
import { t, getLang } from './i18n.js?v=c063d10e';

// simulated prices (game values, not market prices)
export const CAR_PRICES = { spark: 95e6, nexia: 120e6, damas: 110e6, cobalt: 150e6, gentra: 175e6, malibu: 390e6 };
export const STARTER_CAR = 'cobalt';
export const FUEL = { pricePerL: 9500, tankL: 45, perKmL: { spark: 0.065, nexia: 0.075, damas: 0.07, cobalt: 0.075, gentra: 0.08, malibu: 0.09 } };
const COLORS = [['Oq', 0xf4f4f6], ['Kumush', 0xc3c7ce], ['Qora', 0x0b0c0e], ['Ko\'k', 0x2e6bd6], ['Qizil', 0xb52121], ['Kulrang', 0x6c737b]];
// homes for sale: fictional listings (price, size) at real mahallas of Tashkent (position = the mahalla's
// point from the map search data); no real addresses or residents
const HOMES = [
  { id: 'h1', type: 'Kichik kvartira', rooms: 1, parking: 1, price: 280e6, q: 'Chilonzor' },
  { id: 'h2', type: 'Standart kvartira', rooms: 2, parking: 1, price: 420e6, q: 'Yunusobod' },
  { id: 'h3', type: 'Zamonaviy kvartira', rooms: 3, parking: 2, price: 760e6, q: 'Mirobod' },
  { id: 'h4', type: "Mahalla hovli-joyi", rooms: 4, parking: 2, price: 650e6, q: 'Chorsu' },
  { id: 'h5', type: 'Katta uy', rooms: 6, parking: 3, price: 1.4e9, q: "Mirzo Ulug'bek" },
  { id: 'h6', type: 'Hashamatli uy', rooms: 8, parking: 4, price: 3.2e9, q: 'Yakkasaroy' },
  { id: 'h7', type: 'Garaj', rooms: 0, parking: 2, price: 90e6, q: 'Sergeli' },
];

const CSS = `
#phone{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:flex-end;padding:2vh 3vw;background:rgba(5,7,12,.42);backdrop-filter:blur(3px)}
#phone.open{display:flex}
#phone .dev{--acc:#3b82f6;width:min(370px,92vw);height:min(740px,96vh);border-radius:40px;padding:8px;background:#05070a;box-shadow:0 0 0 1.5px #2b313b,0 28px 70px rgba(0,0,0,.6);display:flex}
#phone .scr{flex:1;border-radius:33px;overflow:hidden;display:flex;flex-direction:column;color:#eef1f6;font:14px/1.38 Inter,system-ui,sans-serif;background:#0c0f14}
#phone.home .scr{background:radial-gradient(120% 70% at 20% 0%,#1f3a7a 0%,rgba(31,58,122,0) 60%),radial-gradient(90% 60% at 100% 100%,#123c3a 0%,rgba(18,60,58,0) 60%),#0b0e13}
#phone .bar{display:flex;justify-content:space-between;align-items:center;padding:12px 24px 4px;font:600 12px Inter,system-ui,sans-serif;color:#dfe4ec}
#phone .bar .ind{display:flex;gap:6px;align-items:center;opacity:.85}
#phone .bar .bat{width:22px;height:11px;border:1.5px solid #dfe4ec;border-radius:3px;position:relative}
#phone .bar .bat::after{content:'';position:absolute;inset:1.5px;right:5px;background:#dfe4ec;border-radius:1px}
#phone .top{display:flex;align-items:center;gap:10px;padding:8px 16px 10px}
#phone .top b{font-size:20px;font-weight:700;flex:1;letter-spacing:-.01em}
#phone.home .top b{font-size:13px;font-weight:600;letter-spacing:.14em;color:#9fb0cc}
#phone .back,#phone .x{width:36px;height:36px;display:grid;place-items:center;background:rgba(255,255,255,.07);border:0;color:#e6eaf0;border-radius:12px;font:600 17px Inter,system-ui,sans-serif;cursor:pointer}
#phone .back:hover,#phone .x:hover{background:rgba(255,255,255,.13)}
#phone .body{flex:1;overflow:auto;padding:2px 14px 20px;scrollbar-width:none}
#phone .body::-webkit-scrollbar{display:none}
#phone .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px 8px;padding:14px 2px 4px}
#phone .app{display:flex;flex-direction:column;align-items:center;gap:6px;background:none;border:0;color:#e9edf3;font:500 11px Inter,system-ui,sans-serif;cursor:pointer;text-align:center}
#phone .app i{width:56px;height:56px;border-radius:17px;display:grid;place-items:center;font-style:normal;font-size:25px;background:linear-gradient(160deg,var(--a),var(--b));box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 6px 14px rgba(0,0,0,.35);transition:transform .12s}
#phone .app:active i{transform:scale(.92)}
#phone .app .badge{position:relative}
#phone .app em{position:absolute;margin:-6px 0 0 40px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#ef4444;color:#fff;font:700 11px/18px Inter,system-ui,sans-serif;font-style:normal}
#phone .pcard{background:#151a22;border:1px solid rgba(255,255,255,.06);border-radius:18px;padding:13px 14px;margin:10px 0}
#phone .glass{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1);backdrop-filter:blur(10px)}
#phone .sec{margin:16px 4px 4px;font:600 11px Inter,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#7f8a9c}
#phone .row{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:4px 0}
#phone .item{display:flex;gap:12px;align-items:center}
#phone .item .ic{flex:none;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-size:19px;background:rgba(255,255,255,.06)}
#phone .item .mid{flex:1;min-width:0}
#phone .item .mid b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#phone .muted{color:#8d97a8;font-size:12px}
#phone .big{font-size:28px;font-weight:750;letter-spacing:-.02em}
#phone .pill{display:inline-block;padding:3px 9px;border-radius:999px;font:600 11px Inter,system-ui,sans-serif;background:rgba(255,255,255,.08);color:#cfd6e0}
#phone .pill.ok{background:rgba(34,197,94,.16);color:#6ee7a0}#phone .pill.bad{background:rgba(239,68,68,.16);color:#ff8f8f}#phone .pill.acc{background:rgba(59,130,246,.18);color:#93c0ff}
#phone .btn2{background:var(--acc);color:#fff;border:0;border-radius:12px;padding:9px 13px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer}
#phone .btn2:hover{filter:brightness(1.1)}
#phone .btn2.alt{background:rgba(255,255,255,.08);color:#e3e8ef}
#phone .btn2.full{width:100%;padding:12px;margin-top:10px}
#phone .btn2:disabled{opacity:.4;cursor:default;filter:none}
#phone .pos{color:#5ee0a0}#phone .neg{color:#ff8080}
#phone .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
#phone .chip{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.15);cursor:pointer;display:inline-block}
#phone .chip.on{border-color:#fff;box-shadow:0 0 0 2px var(--acc)}
#phone .note{font-size:11px;color:#7f8a9c;margin-top:8px;line-height:1.45}
#phone .bcard{position:relative;height:190px;border-radius:20px;padding:18px 20px;margin:8px 0 6px;overflow:hidden;background:linear-gradient(135deg,#1e40af 0%,#2563eb 45%,#0ea5e9 100%);box-shadow:0 14px 30px rgba(37,99,235,.35);color:#fff}
#phone .bcard::before{content:'';position:absolute;width:260px;height:260px;border-radius:50%;right:-90px;top:-120px;background:rgba(255,255,255,.12)}
#phone .bcard::after{content:'';position:absolute;width:200px;height:200px;border-radius:50%;left:-60px;bottom:-130px;background:rgba(255,255,255,.08)}
#phone .bcard .brand{font:800 15px Inter,system-ui,sans-serif;letter-spacing:.14em}
#phone .bcard .chipc{width:38px;height:28px;border-radius:6px;margin:16px 0 10px;background:linear-gradient(135deg,#f5d37a,#c9a23f);box-shadow:inset 0 0 0 1px rgba(0,0,0,.15)}
#phone .bcard .num{font:600 17px ui-monospace,Menlo,monospace;letter-spacing:.14em}
#phone .bcard .foot{position:absolute;left:20px;right:20px;bottom:16px;display:flex;justify-content:space-between;font:600 11px Inter,system-ui,sans-serif;letter-spacing:.1em;opacity:.9}
#phone .bcard .bal{position:absolute;right:20px;top:16px;font:750 20px Inter,system-ui,sans-serif}
#phone .acts{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}
#phone .acts button{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 4px;border-radius:14px;border:0;background:#151a22;color:#e3e8ef;font:600 11px Inter,system-ui,sans-serif;cursor:pointer}
#phone .acts button i{font-style:normal;font-size:18px}
#phone .kpi{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
#phone .kpi div{background:#151a22;border:1px solid rgba(255,255,255,.06);border-radius:16px;padding:12px}
#phone .kpi b{display:block;font-size:18px;font-weight:700;margin-top:2px}
#phone .prog{height:8px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:8px}
#phone .prog i{display:block;height:100%;background:linear-gradient(90deg,#3b82f6,#22d3ee);border-radius:4px}
#phone .carv{height:58px;border-radius:14px;margin-bottom:10px;display:flex;align-items:flex-end;justify-content:center;background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.01))}
#phone .carv svg{width:150px;height:54px}
#phone .tag{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
#hudMoney{position:fixed;top:calc(10px + env(safe-area-inset-top));left:calc(12px + env(safe-area-inset-left));z-index:25;display:none;gap:4px;align-items:stretch;padding:5px;border-radius:16px;background:rgba(10,13,18,.74);border:1px solid rgba(255,255,255,.08);backdrop-filter:blur(8px);color:#eef1f6;font:600 12px Inter,system-ui,sans-serif;white-space:nowrap}
#hudMoney span{display:flex;align-items:center;gap:6px;padding:5px 10px;border-radius:11px;background:rgba(255,255,255,.05)}
#hudMoney span.f{background:rgba(239,68,68,.2);color:#ffb4b4}
#hudMoney span.clk{background:none;color:#aab4c4;font-weight:500}
body.osm-map #hudMoney{display:flex}
body.hud-off #hudMoney{display:none}
body:has(.screen.active) #hudMoney,body:has(.screen.active) #phoneBtn,body:has(.screen.active) #hudFuel{display:none!important}
#hudFuel{position:absolute;left:-16px;top:26px;width:12px;height:80px;display:none;flex-direction:column;align-items:center;gap:4px;font:600 10px Inter,system-ui,sans-serif;color:#aab4c4}
#hudFuel i{flex:1;width:6px;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden;display:flex;flex-direction:column-reverse}
#hudFuel i b{display:block;width:100%;background:#22c55e;border-radius:3px}
#hudFuel.low i b{background:#ef4444}
body.uz-drive.osm-map #hudFuel{display:flex}
#phoneBtn{position:fixed;right:calc(14px + env(safe-area-inset-right));top:110px;z-index:26;width:48px;height:48px;border-radius:15px;border:1px solid rgba(255,255,255,.12);background:rgba(10,13,18,.74);backdrop-filter:blur(8px);color:#fff;font-size:22px;display:none;cursor:pointer}
body.osm-map #phoneBtn{display:block}
body.hud-off #phoneBtn{display:none}
@media (max-width:700px){#hudMoney{font-size:11px}#hudMoney span.clk{display:none}}
`;

export class Phone {
  constructor(deps) {
    this.d = deps;             // { city(), taxi, openSettings(), openFind(), startTaxi(), startDelivery(), setPlayerCarById(id, color), weather() }
    this.stack = [];
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    this.el = document.createElement('div'); this.el.id = 'phone';
    this.el.innerHTML = '<div class="dev"><div class="scr"><div class="bar"><span class="clock"></span><span class="ind">5G <span class="bat"></span></span></div><div class="top"><button class="back" aria-label="Back">‹</button><b class="title"></b><button class="x" aria-label="Close">✕</button></div><div class="body"></div></div></div>';
    document.body.appendChild(this.el);
    this.body = this.el.querySelector('.body');
    this.el.querySelector('.x').addEventListener('click', () => this.close());
    this.el.querySelector('.back').addEventListener('click', () => this.back());
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) this.close(); });
    // the HUD money strip and the phone button
    this.hud = document.createElement('div'); this.hud.id = 'hudMoney'; document.body.appendChild(this.hud);
    const b = document.createElement('button'); b.id = 'phoneBtn'; b.textContent = '📱'; b.title = 'Telefon (T)'; b.addEventListener('click', () => this.toggle()); document.body.appendChild(b);
    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.code === 'KeyT' && !e.repeat && document.body.classList.contains('osm-map')) { this.toggle(); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (this.isOpen) {
        if (e.code === 'Escape') this.close();
        e.stopImmediatePropagation();          // no driving keys reach the game while the phone is open
      }
    }, true);
    profile.onChange(() => { this.renderHud(); if (this.isOpen) this.render(); });
    setInterval(() => this.renderHud(), 1000);
    const pd = profile.get();
    if (!pd.vehicles.length) { pd.vehicles.push({ id: 'v-' + STARTER_CAR, model: STARTER_CAR, color: 0xf4f4f6, condition: 100, fuel: FUEL.tankL, starter: true }); pd.current = 'v-' + STARTER_CAR; profile.save('starter-car'); }
    this.renderHud();
  }

  get isOpen() { return this.el.classList.contains('open'); }
  toggle() { if (this.isOpen) this.close(); else this.open('home'); }
  open(screen = 'home') { this.stack = [screen]; this.el.classList.add('open'); this.d.releaseInput && this.d.releaseInput(); this.render(); }
  close() { this.el.classList.remove('open'); }
  go(screen) { this.stack.push(screen); this.render(); }
  back() { if (this.stack.length > 1) { this.stack.pop(); this.render(); } else this.close(); }

  renderHud() {
    const pd = profile.get(), env = this.d.env ? this.d.env() : null, out = profile.outstanding();
    const clk = env && env.clock ? env.clock : '';
    this.hud.innerHTML = `<span title="${t('Naqd')}">💵 ${money(pd.cash)}</span><span title="${t('Karta')}">💳 ${money(pd.bank)}</span>${out ? `<span class="f">⚠ ${t('Jarima')} ${money(out)}</span>` : ''}${clk ? `<span class="clk">${esc(clk)}</span>` : ''}`;
    const c = this.el.querySelector('.clock'); if (c) c.textContent = clk.split(' · ')[0] || '';
    // fuel gauge under the speedometer (the current car's tank)
    let f = document.getElementById('hudFuel');
    const sp = document.querySelector('.speedo');
    if (!f && sp) { f = document.createElement('div'); f.id = 'hudFuel'; f.innerHTML = '<span>⛽</span><i><b></b></i>'; sp.appendChild(f); }
    const v = pd.vehicles.find((x) => x.id === pd.current);
    if (f && v) { const k = Math.max(0, Math.min(1, v.fuel / FUEL.tankL)); f.querySelector('b').style.height = `${k * 100}%`; f.classList.toggle('low', k < 0.15); f.title = `${Math.round(v.fuel)} / ${FUEL.tankL} l`; }
  }

  render() {
    const scr = this.stack[this.stack.length - 1], pd = profile.get();
    const T = { home: 'UZDRIVE', bank: 'Bank', fines: 'Jarimalar', jobs: 'Ishlar', dealer: 'Avtosalon', garage: 'Garaj', homes: 'Uy-joy', fuel: "Yoqilg'i", stats: 'Statistika', weather: 'Ob-havo', tx: 'Tranzaksiyalar' };
    this.el.classList.toggle('home', scr === 'home');
    this.el.querySelector('.title').textContent = t(T[scr] || '');
    this.el.querySelector('.back').style.visibility = this.stack.length > 1 ? 'visible' : 'hidden';
    const h = [];
    const card = (inner, cls = '') => `<div class="pcard ${cls}">${inner}</div>`;
    const sec = (x) => `<div class="sec">${t(x)}</div>`;
    const item = (ic, title, sub, right = '') => `<div class="item"><span class="ic">${ic}</span><div class="mid"><b>${title}</b><div class="muted">${sub}</div></div>${right}</div>`;
    const dt = (ms) => new Date(ms).toLocaleString(LOCALE(), { timeZone: 'Asia/Tashkent', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const openF = pd.fines.filter((f) => !f.paid);
    if (scr === 'home') {
      const apps = [['bank', '💳', 'Bank', '#2563eb', '#1e3a8a'], ['fines', '📷', 'Jarimalar', '#ef4444', '#7f1d1d'], ['jobs', '💼', 'Ishlar', '#f59e0b', '#92400e'], ['dealer', '🚗', 'Avtosalon', '#06b6d4', '#155e75'],
        ['garage', '🔧', 'Garaj', '#64748b', '#1e293b'], ['homes', '🏠', 'Uy-joy', '#22c55e', '#14532d'], ['fuel', '⛽', "Yoqilg'i", '#f97316', '#7c2d12'], ['nav', '🧭', 'Navigatsiya', '#8b5cf6', '#4c1d95'],
        ['stats', '📊', 'Statistika', '#0ea5e9', '#0c4a6e'], ['weather', '⛅', 'Ob-havo', '#38bdf8', '#1e40af'], ['settings', '⚙', 'Sozlamalar', '#6b7280', '#27272a'], ['recover', '📍', 'Chorsuga', '#e11d48', '#881337']];
      h.push(card(`<div class="muted">${t('Hisobingiz')}</div><div class="big">${money(pd.bank + pd.cash)}</div><div class="tag"><span class="pill">💳 ${money(pd.bank)}</span><span class="pill">💵 ${money(pd.cash)}</span>${openF.length ? `<span class="pill bad">⚠ ${money(profile.outstanding())}</span>` : ''}</div>`, 'glass'));
      h.push(`<div class="grid">${apps.map(([id, ic, n, a1, a2]) => `<button class="app" data-go="${id}"><i style="--a:${a1};--b:${a2}">${ic}</i>${id === 'fines' && openF.length ? `<em>${openF.length}</em>` : ''}${t(n)}</button>`).join('')}</div>`);
    } else if (scr === 'bank') {
      const num = String(pd.card.number || '').replace(/\s/g, ''), masked = num ? `•••• •••• •••• ${num.slice(-4)}` : '•••• •••• •••• ••••';
      h.push(`<div class="bcard"><div class="brand">UZDRIVE BANK</div><div class="chipc"></div><div class="num">${masked}</div><div class="foot"><span>${t("O'YINCHI")}</span><span>${t("O'YIN KARTASI")}</span></div></div>`);
      h.push(`<div class="row" style="padding:6px 4px 0"><span class="muted">${t('Kartada')}</span><span class="big">${money(pd.bank)}</span></div>`);
      h.push(`<div class="note">${t("Bu o'yindagi xayoliy karta. Hech qachon haqiqiy karta raqami, PIN yoki parol so'ralmaydi.")}</div>`);
      h.push(sec('Naqd pul') + card(`<div class="row"><span>💵 ${t('Naqd')}</span><b>${money(pd.cash)}</b></div><div class="chips">${[50e3, 100e3, 500e3].map((v) => `<button class="btn2 alt" data-dep="${v}">+${money(v)} → 💳</button>`).join('')}<button class="btn2 alt" data-dep="all">${t('Hammasini kartaga')}</button></div><div class="chips">${[50e3, 100e3, 500e3].map((v) => `<button class="btn2 alt" data-wd="${v}">💳 → ${money(v)}</button>`).join('')}</div>`));
      h.push(`<div class="kpi"><div><span class="muted">${t('Jami ishlangan')}</span><b class="pos">${money(pd.earned)}</b></div><div><span class="muted">${t('Jami sarflangan')}</span><b class="neg">${money(pd.spent)}</b></div></div>`);
      h.push(`<button class="btn2 alt full" data-go="tx">${t('Tranzaksiyalar tarixi')} ›</button>`);
    } else if (scr === 'tx') {
      const list = pd.tx.slice(-60).reverse();
      const ICON = { taxi: '🚕', delivery: '📦', fuel: '⛽', fine: '📷', car: '🚗', 'car-sale': '🚗', home: '🏠', repair: '🔧', transfer: '↔', migration: '⤓' };
      h.push(list.length ? card(list.map((x) => item(ICON[x.kind] || '•', esc(x.desc || x.kind), `${dt(x.t)} · ${t(x.acct === 'bank' ? 'Karta' : 'Naqd')}`, `<b class="${x.amount > 0 ? 'pos' : 'neg'}">${x.amount > 0 ? '+' : ''}${money(x.amount)}</b>`)).join('<div style="height:10px"></div>')) : card(`<span class="muted">${t("Hali tranzaksiya yo'q")}</span>`));
    } else if (scr === 'fines') {
      h.push(card(`<div class="row"><span class="muted">${t("To'lanmagan")}</span><span class="pill ${openF.length ? 'bad' : 'ok'}">${openF.length}</span></div><div class="big ${openF.length ? 'neg' : 'pos'}">${money(profile.outstanding())}</div><div class="note">${t("Summalar rasmiy: MJtK 128-3-modda (1, 5, 9, 15 BHM; o'lchangan tezlikdan 5 km/soat chegiriladi) × BHM 440 000 so'm (PF-115, 01.09.2026 dan), lex.uz'da 03.12.2026 tekshirilgan. O'yinda bu xayoliy yozuv va o'yin puli. Faqat tezlikni o'lchaydigan rasmiy radarlar (IIV 1-008-0027) jarima yozadi.")}</div>`));
      if (!pd.fines.length) h.push(card(`<span class="muted">${t("Jarimalar yo'q")}</span>`));
      for (const f of openF.concat(pd.fines.filter((x) => x.paid)).slice(0, 40)) {
        h.push(card(item('📷', esc(f.typeName || f.type), `${dt(f.t)}${f.kmh ? ` · ${f.kmh} km/h (${t('ruxsat')} ${f.limit})` : ''}`, `<b class="${f.paid ? 'pos' : 'neg'}">${money(f.amount)}</b>`) + `<div class="muted" style="margin-top:6px">${esc(f.where || '')}${f.device ? ' · ' + esc(f.device) : ''}${f.article ? ' · MJtK ' + esc(f.article) : ''}</div><div class="row" style="margin-top:6px"><span class="pill ${f.paid ? 'ok' : 'bad'}">${t(f.paid ? "To'langan" : "To'lanmagan")}</span>${f.paid ? '' : `<button class="btn2" data-pay="${f.id}" ${pd.bank < f.amount ? 'disabled' : ''}>${t("Kartadan to'lash")}</button>`}</div>`));
      }
    } else if (scr === 'jobs') {
      h.push(`<div class="kpi"><div><span class="muted">${t('Bajarilgan ishlar')}</span><b>${pd.jobs.done}</b></div><div><span class="muted">${t('Daraja')}</span><b>${pd.level}</b></div></div>`);
      h.push(sec('Mavjud ishlar'));
      h.push(card(item('🚕', t('Taksi'), t("Buyurtma qabul qiling, yo'lovchini oling va manzilga yetkazing. To'lov kartaga tushadi.")) + `<button class="btn2 full" data-job="taxi">${t('Boshlash')}</button>`));
      h.push(card(item('📦', t('Yetkazib berish'), t("Do'kon va kafedan buyurtmani olib, mijozga eltib bering. Masofaga qarab to'lanadi.")) + `<button class="btn2 full" data-job="delivery">${t('Boshlash')}</button>`));
      h.push(sec('Tez orada'));
      for (const [ic, n, why] of [['🚚', 'Yuk tashish (Labo)', "Labo modeli hali yo'q"], ['🚐', "Damas yo'nalishi", 'tayyorlanmoqda'], ['🚌', 'Avtobus haydovchisi', "avtobus modeli hali yo'q"], ['✈', 'Aeroport transferi', 'tayyorlanmoqda']]) h.push(card(item(ic, t(n), t(why), '<span class="pill">🔒</span>'), '" style="opacity:.6'));
    } else if (scr === 'dealer') {
      h.push(card(`<div class="row"><span class="muted">${t('Kartada')}</span><b>${money(pd.bank)}</b></div><div class="note">${t("Narxlar o'yin qiymatlari.")}</div>`));
      for (const c of UZ_CARS) {
        const owned = pd.vehicles.some((v) => v.model === c.id), price = CAR_PRICES[c.id] || 200e6, sel = (this.pick && this.pick[c.id]) ?? (c.color ?? 0xf4f4f6);
        h.push(card(`<div class="carv">${carSvg(sel, c.id)}</div><div class="row"><b style="font-size:16px">${esc(c.name)}</b><b>${money(price)}</b></div><div class="tag"><span class="pill acc">${esc(t(c.cls))}</span><span class="pill">${t('Maks.')} ${c.maxSpeed || 200} km/h</span>${owned ? `<span class="pill ok">${t('Sizda bor')}</span>` : ''}</div><div class="muted" style="margin-top:6px">${esc(t(c.tagline || ''))}</div><div class="chips">${COLORS.map(([n, col]) => `<span class="chip ${col === sel ? 'on' : ''}" title="${n}" data-col="${c.id}:${col}" style="background:#${col.toString(16).padStart(6, '0')}"></span>`).join('')}</div><button class="btn2 full" data-buy="${c.id}" ${owned || pd.bank < price ? 'disabled' : ''}>${t(owned ? 'Sotib olingan' : 'Sotib olish')}</button>`));
      }
    } else if (scr === 'garage') {
      for (const v of pd.vehicles) {
        const c = UZ_CARS.find((x) => x.id === v.model) || { name: v.model }, price = CAR_PRICES[v.model] || 0;
        const repair = Math.round((100 - v.condition) * 60000), cur = pd.current === v.id;
        h.push(card(`<div class="carv">${carSvg(v.color || 0, v.model)}</div><div class="row"><b style="font-size:16px">${esc(c.name)}</b>${cur ? `<span class="pill acc">${t('tanlangan')}</span>` : ''}</div><div class="kpi"><div><span class="muted">${t('Holati')}</span><b>${Math.round(v.condition)}%</b><div class="prog"><i style="width:${v.condition}%"></i></div></div><div><span class="muted">${t("Yoqilg'i")}</span><b>${Math.round(v.fuel)} / ${FUEL.tankL} l</b><div class="prog"><i style="width:${v.fuel / FUEL.tankL * 100}%"></i></div></div></div><div class="chips"><button class="btn2" data-use="${v.id}">${t('Haydash')}</button>${repair > 0 ? `<button class="btn2 alt" data-fix="${v.id}" ${pd.bank < repair ? 'disabled' : ''}>${t("Ta'mir")} ${money(repair)}</button>` : ''}${v.starter ? '' : `<button class="btn2 alt" data-sell="${v.id}">${t('Sotish')} ${money(price * 0.6 * v.condition / 100)}</button>`}</div>`));
      }
    } else if (scr === 'homes') {
      h.push(`<div class="note" style="margin:4px 4px 0">${t("E'lonlar o'yin uchun o'ylab topilgan (narx, xonalar). Joylashuvi — Toshkentdagi haqiqiy mahalla nuqtasi; aniq manzil yoki odamlar haqida ma'lumot yo'q.")}</div>`);
      for (const L of this.listings()) {
        const own = pd.homes.find((x) => x.id === L.id);
        h.push(card(item(L.rooms ? '🏠' : '🅿', esc(t(L.type)), esc(L.where), `<b>${money(L.price)}</b>`) + `<div class="tag">${L.rooms ? `<span class="pill">${L.rooms} ${t('xona')}</span>` : ''}<span class="pill">🚗 ${L.parking}</span>${own ? `<span class="pill ok">${t('Sizniki')}</span>` : ''}${own && pd.homeSpawn === L.id ? `<span class="pill acc">📍 ${t('Boshlanish nuqtasi')}</span>` : ''}</div><div class="chips">${own ? `<button class="btn2 alt" data-home="${L.id}">${t(pd.homeSpawn === L.id ? 'Boshlanish nuqtasi ✓' : 'Boshlanish nuqtasi qilish')}</button>` : `<button class="btn2" data-buyhome="${L.id}" ${pd.bank < L.price ? 'disabled' : ''}>${t('Sotib olish')}</button>`}<button class="btn2 alt" data-navhome="${L.id}">${t("Yo'l ko'rsatish")}</button></div>`));
      }
    } else if (scr === 'fuel') {
      const v = pd.vehicles.find((x) => x.id === pd.current), st = this.d.nearFuel ? this.d.nearFuel() : null;
      const need = v ? Math.max(0, FUEL.tankL - v.fuel) : 0, cost = Math.round(need * FUEL.pricePerL);
      h.push(card(`<div class="row"><span class="muted">${t('Bak')}</span><b>${v ? Math.round(v.fuel) : 0} / ${FUEL.tankL} l</b></div><div class="prog"><i style="width:${v ? v.fuel / FUEL.tankL * 100 : 0}%"></i></div><div class="note">${t('Narx')}: ${money(FUEL.pricePerL)} / l (${t("o'yin qiymati")})</div>`));
      h.push(card(st ? item('⛽', esc(st.name || 'AYOQSH'), `${Math.round(st.d)} m`) + `<button class="btn2 full" data-refuel="1" ${need < 0.5 || pd.bank < cost ? 'disabled' : ''}>${t("To'ldirish")}: ${Math.round(need)} l · ${money(cost)}</button>` : `<div class="muted">${t('Yaqin atrofda (40 m) yoqilg\'i quyish shoxobchasi yo\'q. Navigatsiyadan "AYOQSH" qidiring.')}</div><button class="btn2 alt full" data-findfuel="1">${t('Eng yaqin AYOQSH')}</button>`));
    } else if (scr === 'stats') {
      const need = profile.xpFor(pd.level);
      h.push(card(`<div class="row"><b>${t('Daraja')} ${pd.level}</b><span class="muted">${pd.xp} / ${need} XP</span></div><div class="prog"><i style="width:${Math.min(100, pd.xp / need * 100)}%"></i></div>`));
      h.push(`<div class="kpi"><div><span class="muted">${t('Ishlangan')}</span><b class="pos">${money(pd.earned)}</b></div><div><span class="muted">${t('Sarflangan')}</span><b class="neg">${money(pd.spent)}</b></div><div><span class="muted">${t('Safarlar')}</span><b>${pd.trips}</b></div><div><span class="muted">${t('Mashinalar')}</span><b>${pd.vehicles.length}</b></div><div><span class="muted">${t('Uylar')}</span><b>${pd.homes.length}</b></div><div><span class="muted">${t("Jarimalar (to'langan)")}</span><b>${pd.fines.filter((f) => f.paid).length}</b></div></div>`);
      h.push(sec('Saqlash') + card(`<div class="row"><b>☁ ${t('Bulutli saqlash (Google Play Games)')}</b></div><div class="muted cloudst">${t(this.cloudMsg || 'Tekshirilmoqda…')}</div><div class="chips"><button class="btn2 alt" data-cloud="signin">${t('Kirish')}</button><button class="btn2 alt" data-cloud="up">${t('Bulutga saqlash')}</button><button class="btn2 alt" data-cloud="down">${t('Bulutdan tiklash')}</button></div><div class="note">${t("Ixtiyoriy. Yoqilmasa ham o'yin to'liq oflayn ishlaydi.")}</div>`));
      h.push(card(`<div class="row"><b>⇄ ${t("Saqlashni ko'chirish")}</b></div><div class="note">${t("Kod bilan natijani boshqa qurilmaga yoki yangi ilovaga (uz.uzdrive.game) o'tkazing. Kodda shaxsiy ma'lumot yo'q.")}</div><textarea class="savecode" rows="3" spellcheck="false" style="width:100%;box-sizing:border-box;margin:8px 0;border-radius:10px;background:rgba(0,0,0,.35);color:#e8ebf0;border:1px solid rgba(255,255,255,.15);font:11px ui-monospace,monospace;padding:8px" placeholder="UZD1.…">${esc(this.saveCode || '')}</textarea><div class="chips"><button class="btn2 alt" data-save="export">${t('Kodni olish')}</button><button class="btn2 alt" data-save="copy">${t('Nusxalash')}</button><button class="btn2 alt" data-save="file">${t('Faylga saqlash')}</button><button class="btn2" data-save="import">${t('Koddan tiklash')}</button></div>${this.saveMsg ? `<div class="muted">${t(this.saveMsg)}</div>` : ''}`));
      h.push(card(`<div class="muted">${t('Profil')}: ${pd.id} · ${t("ro'yxatdan o'tish shart emas")}. ${t('Saqlash')}: ${profile.status || 'ok'}, ${profile.lastSave ? new Date(profile.lastSave).toLocaleTimeString(LOCALE()) : '—'}</div><div class="note">${t("Ilovani o'chirishdan oldin saqlash kodini oling: aks holda bulutli saqlash yoqilmagan bo'lsa, natijalar butunlay o'chib ketadi.")}</div>`));
    } else if (scr === 'weather') {
      const e = this.d.env ? this.d.env() : {};
      h.push(card(`<div class="big">${esc(e.weatherName || '')}</div><div class="muted">${esc(e.clock || '')}</div>`, 'glass'));
      h.push(`<div class="kpi"><div><span class="muted">${t('Fasl')}</span><b>${esc(e.seasonName || '')}</b></div><div><span class="muted">${t('Quyosh')}</span><b style="font-size:14px">${esc(e.sun || '')}</b></div></div>`);
      h.push(`<div class="note" style="margin:10px 4px">${t("Ob-havo o'yinda simulyatsiya qilinadi (internetga ulanmaydi); vaqt Toshkent vaqti (UTC+5).")}</div>`);
    }
    this.body.innerHTML = h.join('');
    this.bind();
  }

  listings() {
    const search = (this.d.search && this.d.search()) || [];
    return HOMES.map((L) => {
      const m = search.find((e) => e[0] === 'mahalla' && e[1].toLowerCase().includes(L.q.toLowerCase())) || search.find((e) => e[0] === 'tuman' && e[1].toLowerCase().includes(L.q.toLowerCase().split(' ')[0]));
      return { ...L, x: m ? m[2] : 0, z: m ? m[3] : 0, where: m ? `${m[1]}${m[4] ? ', ' + m[4] : ''}` : L.q };
    });
  }

  bind() {
    const q = (s, f) => this.body.querySelectorAll(s).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); f(b); }));
    q('[data-go]', (b) => {
      const id = b.dataset.go;
      if (id === 'nav') { this.close(); this.d.openFind && this.d.openFind(); return; }
      if (id === 'settings') { this.close(); this.d.openSettings && this.d.openSettings(); return; }
      if (id === 'recover') { this.close(); this.d.recover && this.d.recover(); return; }
      this.go(id);
    });
    q('[data-dep]', (b) => { const pd = profile.get(); const v = b.dataset.dep === 'all' ? pd.cash : Number(b.dataset.dep); if (!profile.transfer('cash', 'bank', Math.min(v, pd.cash))) this.toast("Naqd pul yetarli emas"); });
    q('[data-wd]', (b) => { if (!profile.transfer('bank', 'cash', Number(b.dataset.wd))) this.toast('Kartada mablag\' yetarli emas'); });
    q('[data-pay]', (b) => { if (!profile.payFine(b.dataset.pay)) this.toast('Kartada mablag\' yetarli emas'); else this.toast("Jarima to'landi"); });
    q('[data-col]', (b) => { const [id, col] = b.dataset.col.split(':'); this.pick = this.pick || {}; this.pick[id] = Number(col); this.render(); });
    q('[data-buy]', (b) => {
      const id = b.dataset.buy, price = CAR_PRICES[id], pd = profile.get(), col = (this.pick && this.pick[id]) ?? (UZ_CARS.find((c) => c.id === id) || {}).color ?? 0xf4f4f6;
      if (!confirm(`${(UZ_CARS.find((c) => c.id === id) || {}).name} — ${money(price)}. Sotib olasizmi?`)) return;
      if (!profile.debit('bank', price, 'car', `Avtomobil: ${id}`, 'buy-car-' + id + '-' + pd.vehicles.length)) { this.toast('Mablag\' yetarli emas'); return; }
      pd.vehicles.push({ id: 'v-' + id + '-' + Date.now().toString(36), model: id, color: col, condition: 100, fuel: FUEL.tankL });
      profile.save('car-bought'); this.toast('Tabriklaymiz! Mashina garajda');
    });
    q('[data-use]', (b) => { const pd = profile.get(); const v = pd.vehicles.find((x) => x.id === b.dataset.use); if (!v) return; pd.current = v.id; profile.save('car-selected'); this.close(); this.d.useVehicle && this.d.useVehicle(v); });
    q('[data-fix]', (b) => { const pd = profile.get(); const v = pd.vehicles.find((x) => x.id === b.dataset.fix); const cost = Math.round((100 - v.condition) * 60000); if (profile.debit('bank', cost, 'repair', `Ta'mirlash: ${v.model}`)) { v.condition = 100; profile.save('repair'); this.d.repaired && this.d.repaired(v); } });
    q('[data-sell]', (b) => {
      const pd = profile.get(); const i = pd.vehicles.findIndex((x) => x.id === b.dataset.sell); const v = pd.vehicles[i]; if (!v) return;
      const price = Math.round((CAR_PRICES[v.model] || 0) * 0.6 * v.condition / 100);
      if (!confirm(`${v.model} — ${money(price)} ga sotasizmi?`)) return;
      pd.vehicles.splice(i, 1); if (pd.current === v.id) pd.current = pd.vehicles[0] ? pd.vehicles[0].id : null;
      profile.credit('bank', price, 'car-sale', `Mashina sotildi: ${v.model}`, 'sell-' + v.id);
    });
    q('[data-buyhome]', (b) => {
      const L = this.listings().find((x) => x.id === b.dataset.buyhome), pd = profile.get();
      if (!confirm(`${L.type}, ${L.where} — ${money(L.price)}. Sotib olasizmi?`)) return;
      if (!profile.debit('bank', L.price, 'home', `Uy-joy: ${L.type}, ${L.where}`, 'home-' + L.id)) { this.toast('Mablag\' yetarli emas'); return; }
      pd.homes.push({ id: L.id, type: L.type, where: L.where, x: L.x, z: L.z, parking: L.parking, spawn: this.d.spawnNear ? this.d.spawnNear(L.x, L.z) : null, t: Date.now() });
      profile.save('home-bought'); this.toast('Uy sizniki!');
    });
    q('[data-home]', (b) => { const pd = profile.get(); pd.homeSpawn = pd.homeSpawn === b.dataset.home ? false : b.dataset.home; profile.save('home-spawn'); this.render(); });
    q('[data-navhome]', (b) => { const L = this.listings().find((x) => x.id === b.dataset.navhome); this.close(); this.d.navigate && this.d.navigate(['uy', L.type + ' · ' + L.where, L.x, L.z, '']); });
    q('[data-refuel]', () => this.d.refuel && this.d.refuel());
    q('[data-findfuel]', () => { this.close(); this.d.findFuel && this.d.findFuel(); });
    q('[data-job]', (b) => { this.close(); this.d.startJob && this.d.startJob(b.dataset.job); });
    q('[data-save]', async (b) => {
      const act = b.dataset.save, ta = this.body.querySelector('.savecode');
      if (act === 'export') { this.saveCode = exportSaveCode(); this.saveMsg = 'Kod tayyor. Uni nusxalang yoki faylga saqlang.'; }
      else if (act === 'copy') { const v = ta.value || (this.saveCode = exportSaveCode()); try { await navigator.clipboard.writeText(v); this.saveMsg = 'Nusxalandi'; } catch (e) { ta.select(); this.saveMsg = "Matnni belgilab, qo'lda nusxalang"; } this.saveCode = v; }
      else if (act === 'file') {
        const v = ta.value || exportSaveCode(); this.saveCode = v;
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([v], { type: 'text/plain' })); a.download = 'uzdrive-save-' + new Date().toISOString().slice(0, 10) + '.txt'; document.body.appendChild(a); a.click(); a.remove();
        this.saveMsg = 'Fayl yuklab olindi';
      } else if (act === 'import') {
        const p = peekSaveCode(ta.value);
        if (!p) { this.saveMsg = "Kod noto'g'ri yoki shikastlangan"; this.saveCode = ta.value; }
        else if (confirm(`${t('Koddagi nusxa')}: ${new Date(p.t).toLocaleString(LOCALE())}, ${t('karta')} ${money(p.bank)}, ${p.level}-${t('daraja')}, ${p.vehicles} ${t('mashina')}.\n${t('Hozirgi')}: ${t('karta')} ${money(profile.get().bank)}, ${profile.get().level}-${t('daraja')}.\n${t("Yuklaysizmi? (hozirgi nusxa zaxiraga o'tadi)")}`)) {
          this.saveMsg = importSaveCode(ta.value) === 'imported' ? 'Natija tiklandi' : "Kod noto'g'ri yoki shikastlangan"; this.saveCode = '';
          this.d.saveImported && this.d.saveImported();
        }
      }
      this.render();
    });
    q('[data-cloud]', async (b) => {
      const c = this.d.cloud; if (!c) return;
      const act = b.dataset.cloud;
      const st = await c.status();
      if (!st.configured) { this.cloudMsg = "Bu o'yin versiyasida bulutli saqlash yoqilmagan (Google Play Games sozlanmagan)."; this.render(); return; }
      if (act === 'signin') { const r = await c.signIn(); this.cloudMsg = r.signedIn ? 'Google hisobiga kirildi' : 'Kirish bekor qilindi'; }
      else if (act === 'up') { const r = await c.upload(); this.cloudMsg = r === 'saved' ? 'Bulutga saqlandi' : r === 'cloud-newer' ? "Bulutdagi nusxa yangiroq: avval uni tiklang yoki solishtiring" : 'Saqlab bo\'lmadi'; }
      else if (act === 'down') {
        const p = await c.peek();
        if (!p) this.cloudMsg = "Bulutda saqlangan o'yin yo'q";
        else if (confirm(`Bulutdagi nusxa: ${new Date(p.t).toLocaleString('uz-UZ')}, karta ${money(p.bank)}, ${p.level}-daraja.\nHozirgi: karta ${money(profile.get().bank)}, ${profile.get().level}-daraja.\nBulutdagini yuklaysizmi? (hozirgi nusxa zaxiraga o'tadi)`)) { await c.restore(); this.cloudMsg = 'Bulutdan tiklandi'; }
      }
      this.render();
    });
  }

  toast(msg) { this.d.popup && this.d.popup(t(msg)); }
}

const LOCALE = () => ({ ru: 'ru-RU', en: 'en-GB' }[getLang()] || 'uz-UZ');
// a simple side view of a sedan / hatchback / van in the chosen paint (no brand marks)
function carSvg(col, model) {
  const c = '#' + (col >>> 0).toString(16).padStart(6, '0').slice(-6);
  const body = model === 'damas' ? 'M14 40 L18 14 Q20 10 26 10 L118 10 Q128 10 130 18 L136 40 Z'
    : model === 'spark' ? 'M10 40 L14 30 Q30 26 40 16 Q46 11 60 11 L98 11 Q110 12 118 26 L136 30 Q140 32 140 40 Z'
    : 'M6 40 L10 30 Q26 27 40 18 Q50 11 66 11 L94 11 Q104 12 114 24 L138 28 Q144 30 144 40 Z';
  return `<svg viewBox="0 0 150 54"><ellipse cx="75" cy="47" rx="66" ry="4" fill="rgba(0,0,0,.35)"/><path d="${body}" fill="${c}" stroke="rgba(0,0,0,.35)" stroke-width="1"/><path d="${model === 'damas' ? 'M24 14 L110 14 L112 26 L22 26 Z' : 'M46 17 Q54 14 66 14 L92 14 Q100 15 106 24 L44 24 Z'}" fill="rgba(20,30,45,.75)"/><circle cx="${model === 'damas' ? 34 : 38}" cy="40" r="8" fill="#15181d" stroke="#555" stroke-width="2"/><circle cx="${model === 'damas' ? 116 : 112}" cy="40" r="8" fill="#15181d" stroke="#555" stroke-width="2"/></svg>`;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
