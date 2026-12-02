// UZDRIVE in-game smartphone (P key or the phone button): bank card, fines, jobs, car dealer, garage, homes,
// fuel, navigation, statistics, weather and settings. All money is fictional so'm in the local profile
// (profile.js); every purchase / payment is a profile transaction. Mouse and touch both work; while the
// phone is open the driving keys are held back so tapping the phone never steers or brakes the car.
import { profile, money } from './profile.js?v=321b585c';
import { UZ_CARS } from './uzplayer.js?v=321b585c';
import { t } from './i18n.js?v=321b585c';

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
#phone{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:flex-end;padding:2vh 3vw;background:rgba(5,7,12,.35);backdrop-filter:blur(2px)}
#phone.open{display:flex}
#phone .dev{width:min(360px,92vw);height:min(720px,94vh);border-radius:34px;background:#0e1116;border:1px solid #2a2f38;box-shadow:0 24px 60px rgba(0,0,0,.55);display:flex;flex-direction:column;overflow:hidden;color:#e8ebf0;font:14px/1.35 Inter,system-ui,sans-serif}
#phone .bar{display:flex;justify-content:space-between;padding:12px 22px 6px;font-size:12px;color:#9aa3b2}
#phone .top{display:flex;align-items:center;gap:10px;padding:6px 16px 10px}
#phone .top b{font-size:18px;font-weight:650;flex:1}
#phone .back,#phone .x{background:#1b2028;border:0;color:#cfd5de;border-radius:12px;padding:8px 12px;font:inherit;cursor:pointer}
#phone .body{flex:1;overflow:auto;padding:4px 16px 18px}
#phone .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;padding-top:6px}
#phone .app{display:flex;flex-direction:column;align-items:center;gap:6px;background:none;border:0;color:#dfe4ec;font:12px Inter,system-ui,sans-serif;cursor:pointer}
#phone .app i{width:58px;height:58px;border-radius:16px;display:grid;place-items:center;font-style:normal;font-size:26px;background:#1b2028;border:1px solid #262c36}
#phone .card{background:#161a21;border:1px solid #232934;border-radius:16px;padding:12px 14px;margin:10px 0}
#phone .bank{background:linear-gradient(135deg,#1d3557,#0f1b2d);border:0}
#phone .row{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:4px 0}
#phone .muted{color:#8b94a3;font-size:12px}
#phone .big{font-size:24px;font-weight:700}
#phone .btn2{background:#2d6cdf;color:#fff;border:0;border-radius:12px;padding:9px 12px;font:600 13px Inter,system-ui,sans-serif;cursor:pointer}
#phone .btn2.alt{background:#232934;color:#dfe4ec}
#phone .btn2:disabled{opacity:.45;cursor:default}
#phone .pos{color:#55d38a}#phone .neg{color:#ff7a7a}
#phone .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
#phone .chip{width:26px;height:26px;border-radius:50%;border:2px solid #333;cursor:pointer}
#phone .chip.on{border-color:#fff}
#phone .note{font-size:11px;color:#8b94a3;margin-top:6px}
#hudMoney{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:25;display:none;gap:14px;align-items:center;padding:7px 14px;border-radius:14px;background:rgba(12,15,20,.72);border:1px solid rgba(255,255,255,.08);color:#e8ebf0;font:600 12px Inter,system-ui,sans-serif;white-space:nowrap}
#hudMoney span{opacity:.9}#hudMoney .f{color:#ff8a8a}
body.osm-map #hudMoney{display:flex}
body.hud-off #hudMoney{display:none}
#phoneBtn{position:fixed;right:14px;top:110px;z-index:26;width:46px;height:46px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(12,15,20,.72);color:#fff;font-size:22px;display:none;cursor:pointer}
body.osm-map #phoneBtn{display:block}
body.hud-off #phoneBtn{display:none}
@media (max-width:700px){#hudMoney{top:auto;bottom:8px;font-size:11px;gap:8px}}
`;

export class Phone {
  constructor(deps) {
    this.d = deps;             // { city(), taxi, openSettings(), openFind(), startTaxi(), startDelivery(), setPlayerCarById(id, color), weather() }
    this.stack = [];
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    this.el = document.createElement('div'); this.el.id = 'phone';
    this.el.innerHTML = '<div class="dev"><div class="bar"><span class="clock"></span><span>UZDRIVE · 5G</span></div><div class="top"><button class="back">‹</button><b class="title"></b><button class="x">✕</button></div><div class="body"></div></div>';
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
    const t = env && env.clock ? env.clock : '';
    this.hud.innerHTML = `<span>💵 ${money(pd.cash)}</span><span>💳 ${money(pd.bank)}</span>${out ? `<span class="f">⚠ ${t('Jarima')} ${money(out)}</span>` : ''}<span>${t}</span>`;
    const c = this.el.querySelector('.clock'); if (c) c.textContent = t.split(' · ')[0] || '';
  }

  render() {
    const scr = this.stack[this.stack.length - 1], pd = profile.get();
    const T = { home: 'UZDRIVE', bank: 'Bank', fines: 'Jarimalar', jobs: 'Ishlar', dealer: 'Avtosalon', garage: 'Garaj', homes: 'Uy-joy', fuel: "Yoqilg'i", stats: 'Statistika', weather: 'Ob-havo', tx: 'Tranzaksiyalar' };
    this.el.querySelector('.title').textContent = t(T[scr] || '');
    this.el.querySelector('.back').style.visibility = this.stack.length > 1 ? 'visible' : 'hidden';
    const h = [];
    const card = (inner, cls = '') => `<div class="card ${cls}">${inner}</div>`;
    if (scr === 'home') {
      const apps = [['bank', '💳', 'Bank'], ['fines', '📷', 'Jarimalar'], ['jobs', '💼', 'Ishlar'], ['dealer', '🚗', 'Avtosalon'], ['garage', '🔧', 'Garaj'], ['homes', '🏠', 'Uy-joy'], ['fuel', '⛽', "Yoqilg'i"], ['nav', '🧭', 'Navigatsiya'], ['stats', '📊', 'Statistika'], ['weather', '⛅', 'Ob-havo'], ['settings', '⚙', 'Sozlamalar'], ['recover', '📍', 'Chorsuga']];
      h.push(card(`<div class="muted">${t('Hisobingiz')}</div><div class="big">${money(pd.bank + pd.cash)}</div><div class="row"><span class="muted">${t('Naqd')}: ${money(pd.cash)}</span><span class="muted">${t('Karta')}: ${money(pd.bank)}</span></div>${profile.outstanding() ? `<div class="row neg">${t("To'lanmagan jarimalar")}: ${money(profile.outstanding())}</div>` : ''}`));
      h.push(`<div class="grid">${apps.map(([id, ic, n]) => `<button class="app" data-go="${id}"><i>${ic}</i>${t(n)}</button>`).join('')}</div>`);
    } else if (scr === 'bank') {
      h.push(card(`<div class="muted">UZDRIVE Bank · o'yin kartasi</div><div class="big">${money(pd.bank)}</div><div style="letter-spacing:2px;margin-top:8px">${pd.card.number}</div><div class="note">Bu o'yindagi xayoliy karta. Hech qachon haqiqiy karta raqami, PIN yoki parol so'ralmaydi.</div>`, 'bank'));
      h.push(card(`<div class="row"><span>Naqd pul</span><b>${money(pd.cash)}</b></div><div class="chips">${[50e3, 100e3, 500e3].map((v) => `<button class="btn2 alt" data-dep="${v}">+${money(v)} kartaga</button>`).join('')}<button class="btn2 alt" data-dep="all">Hammasini kartaga</button></div><div class="chips">${[50e3, 100e3, 500e3].map((v) => `<button class="btn2 alt" data-wd="${v}">${money(v)} yechish</button>`).join('')}</div>`));
      h.push(card(`<div class="row"><span>Jami ishlangan</span><b class="pos">${money(pd.earned)}</b></div><div class="row"><span>Jami sarflangan</span><b class="neg">${money(pd.spent)}</b></div><div class="row"><span></span><button class="btn2 alt" data-go="tx">Tranzaksiyalar tarixi</button></div>`));
    } else if (scr === 'tx') {
      const list = pd.tx.slice(-60).reverse();
      h.push(list.length ? list.map((t) => card(`<div class="row"><span>${esc(t.desc || t.kind)}</span><b class="${t.amount > 0 ? 'pos' : 'neg'}">${t.amount > 0 ? '+' : ''}${money(t.amount)}</b></div><div class="muted">${new Date(t.t).toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent' })} · ${t.acct === 'bank' ? 'karta' : 'naqd'}</div>`)).join('') : card('<span class="muted">Hali tranzaksiya yo\'q</span>'));
    } else if (scr === 'fines') {
      const open = pd.fines.filter((f) => !f.paid), paid = pd.fines.filter((f) => f.paid);
      h.push(card(`<div class="row"><span>To'lanmagan</span><b class="${open.length ? 'neg' : 'pos'}">${money(profile.outstanding())}</b></div><div class="note">Summalar o'yin qiymatlari (rasmiy BHM ko'paytmalari tekshirilmagan). Modda: Ma'muriy javobgarlik kodeksi (lex.uz/docs/97664). Faqat tezlikni o'lchaydigan rasmiy radarlar (IIV 1-008-0027) jarima yozadi.</div>`));
      for (const f of open.concat(paid).slice(0, 40)) {
        h.push(card(`<div class="row"><b>${esc(f.typeName || f.type)}</b><b class="${f.paid ? 'pos' : 'neg'}">${money(f.amount)}</b></div><div class="muted">${new Date(f.t).toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent' })}${f.kmh ? ` · ${f.kmh} km/soat (ruxsat ${f.limit})` : ''}</div><div class="muted">${esc(f.where || '')}${f.device ? ' · ' + esc(f.device) : ''}${f.article ? ' · MJtK ' + esc(f.article) : ''}${f.vehicle ? ' · ' + esc(f.vehicle) : ''}</div><div class="row"><span class="muted">${f.paid ? "To'langan" : "To'lanmagan"}</span>${f.paid ? '' : `<button class="btn2" data-pay="${f.id}" ${pd.bank < f.amount ? 'disabled' : ''}>Kartadan to'lash</button>`}</div>`));
      }
    } else if (scr === 'jobs') {
      h.push(card(`<div class="row"><b>🚕 Taksi</b><button class="btn2" data-job="taxi">Boshlash</button></div><div class="muted">Buyurtma qabul qiling, yo'lovchini oling va manzilga yetkazing. To'lov kartaga tushadi.</div>`));
      h.push(card(`<div class="row"><b>📦 Yetkazib berish</b><button class="btn2" data-job="delivery">Boshlash</button></div><div class="muted">Do'kon va kafedan buyurtmani olib, mijozga eltib bering. Masofaga qarab to'lanadi.</div>`));
      for (const [n, why] of [['🚚 Yuk tashish (Labo)', 'Labo modeli hali yo\'q'], ['🚐 Damas yo\'nalishi', 'tayyorlanmoqda'], ['🚌 Avtobus haydovchisi', 'avtobus modeli hali yo\'q'], ['✈ Aeroport transferi', 'tayyorlanmoqda'], ['🛒 Bozor yetkazmalari', 'tayyorlanmoqda'], ['🚛 Avtomobil tashish', 'tayyorlanmoqda']]) h.push(card(`<div class="row"><b>${n}</b><span class="muted">${why}</span></div>`));
      h.push(card(`<div class="row"><span>Bajarilgan ishlar</span><b>${pd.jobs.done}</b></div><div class="row"><span>Daraja</span><b>${pd.level} (${pd.xp}/${profile.xpFor(pd.level)} XP)</b></div>`));
    } else if (scr === 'dealer') {
      h.push(card(`<div class="muted">Kartada: <b>${money(pd.bank)}</b>. Narxlar o'yin qiymatlari.</div>`));
      for (const c of UZ_CARS) {
        const owned = pd.vehicles.some((v) => v.model === c.id), price = CAR_PRICES[c.id] || 200e6, sel = (this.pick && this.pick[c.id]) ?? (c.color ?? 0xf4f4f6);
        h.push(card(`<div class="row"><b>${esc(c.name)}</b><b>${money(price)}</b></div><div class="muted">${esc(c.cls)} · ${esc(c.tagline || '')}</div><div class="muted">Maks. ${c.maxSpeed || 200} km/soat</div><div class="chips">${COLORS.map(([n, col]) => `<span class="chip ${col === sel ? 'on' : ''}" title="${n}" data-col="${c.id}:${col}" style="background:#${col.toString(16).padStart(6, '0')}"></span>`).join('')}</div><div class="row"><span class="muted">${owned ? 'Sizda bor' : ''}</span><button class="btn2" data-buy="${c.id}" ${owned || pd.bank < price ? 'disabled' : ''}>${owned ? 'Sotib olingan' : 'Sotib olish'}</button></div>`));
      }
    } else if (scr === 'garage') {
      for (const v of pd.vehicles) {
        const c = UZ_CARS.find((x) => x.id === v.model) || { name: v.model }, price = CAR_PRICES[v.model] || 0;
        const repair = Math.round((100 - v.condition) * 60000);
        h.push(card(`<div class="row"><b>${esc(c.name)} ${pd.current === v.id ? '· tanlangan' : ''}</b><span class="chip" style="display:inline-block;background:#${(v.color || 0).toString(16).padStart(6, '0')}"></span></div><div class="row"><span class="muted">Holati ${Math.round(v.condition)}% · yoqilg'i ${Math.round(v.fuel)} l / ${FUEL.tankL} l</span></div><div class="chips"><button class="btn2" data-use="${v.id}">Haydash</button>${repair > 0 ? `<button class="btn2 alt" data-fix="${v.id}" ${pd.bank < repair ? 'disabled' : ''}>Ta'mir ${money(repair)}</button>` : ''}${v.starter ? '' : `<button class="btn2 alt" data-sell="${v.id}">Sotish ${money(price * 0.6 * v.condition / 100)}</button>`}</div>`));
      }
    } else if (scr === 'homes') {
      h.push(card(`<div class="note">E'lonlar o'yin uchun o'ylab topilgan (narx, xonalar). Joylashuvi — Toshkentdagi haqiqiy mahalla nuqtasi; aniq manzil yoki odamlar haqida ma'lumot yo'q.</div>`));
      for (const L of this.listings()) {
        const own = pd.homes.find((x) => x.id === L.id);
        h.push(card(`<div class="row"><b>${esc(L.type)}</b><b>${money(L.price)}</b></div><div class="muted">${esc(L.where)} · ${L.rooms ? L.rooms + ' xona · ' : ''}${L.parking} ta mashina joyi</div><div class="chips">${own ? `<span class="pos">Sizniki</span><button class="btn2 alt" data-home="${L.id}">${pd.homeSpawn === L.id ? 'Boshlanish nuqtasi ✓' : 'Boshlanish nuqtasi qilish'}</button>` : `<button class="btn2" data-buyhome="${L.id}" ${pd.bank < L.price ? 'disabled' : ''}>Sotib olish</button>`}<button class="btn2 alt" data-navhome="${L.id}">Yo'l ko'rsatish</button></div>`));
      }
    } else if (scr === 'fuel') {
      const v = pd.vehicles.find((x) => x.id === pd.current), st = this.d.nearFuel ? this.d.nearFuel() : null;
      const need = v ? Math.max(0, FUEL.tankL - v.fuel) : 0, cost = Math.round(need * FUEL.pricePerL);
      h.push(card(`<div class="row"><span>Bak</span><b>${v ? Math.round(v.fuel) : 0} / ${FUEL.tankL} l</b></div><div class="muted">Narx: ${money(FUEL.pricePerL)} / litr (o'yin qiymati)</div>`));
      h.push(card(st ? `<div class="row"><b>⛽ ${esc(st.name || 'AYOQSH')}</b><span class="muted">${Math.round(st.d)} m</span></div><button class="btn2" data-refuel="1" ${need < 0.5 || pd.bank < cost ? 'disabled' : ''}>To'ldirish: ${Math.round(need)} l · ${money(cost)}</button>` : `<div class="muted">Yaqin atrofda (40 m) yoqilg'i quyish shoxobchasi yo'q. Navigatsiyadan "AYOQSH" qidiring.</div><button class="btn2 alt" data-findfuel="1">Eng yaqin AYOQSH</button>`));
    } else if (scr === 'stats') {
      h.push(card(`<div class="row"><span>Daraja</span><b>${pd.level}</b></div><div class="row"><span>Tajriba</span><b>${pd.xp} / ${profile.xpFor(pd.level)}</b></div><div class="row"><span>Ishlangan</span><b>${money(pd.earned)}</b></div><div class="row"><span>Sarflangan</span><b>${money(pd.spent)}</b></div><div class="row"><span>Safarlar</span><b>${pd.trips}</b></div><div class="row"><span>Mashinalar</span><b>${pd.vehicles.length}</b></div><div class="row"><span>Uylar</span><b>${pd.homes.length}</b></div><div class="row"><span>Jarimalar (to'langan)</span><b>${pd.fines.filter((f) => f.paid).length}</b></div>`));
      h.push(card(`<div class="row"><b>☁ Bulutli saqlash (Google Play Games)</b></div><div class="muted cloudst">${this.cloudMsg || 'Tekshirilmoqda…'}</div><div class="chips"><button class="btn2 alt" data-cloud="signin">Kirish</button><button class="btn2 alt" data-cloud="up">Bulutga saqlash</button><button class="btn2 alt" data-cloud="down">Bulutdan tiklash</button></div><div class="note">Ixtiyoriy. Yoqilmasa ham o'yin to'liq oflayn ishlaydi.</div>`));
      h.push(card(`<div class="muted">Profil: ${pd.id} · ro'yxatdan o'tish shart emas. Saqlash: ${profile.status || 'ok'}, oxirgi ${profile.lastSave ? new Date(profile.lastSave).toLocaleTimeString('uz-UZ') : '—'}</div><div class="note">Ilovani o'chirib tashlasangiz va bulutli saqlash yoqilmagan bo'lsa, natijalar butunlay o'chib ketadi.</div>`));
    } else if (scr === 'weather') {
      const e = this.d.env ? this.d.env() : {};
      h.push(card(`<div class="big">${esc(e.weatherName || '')}</div><div class="row"><span>Vaqt</span><b>${esc(e.clock || '')}</b></div><div class="row"><span>Fasl</span><b>${esc(e.seasonName || '')}</b></div><div class="row"><span>Quyosh</span><b>${esc(e.sun || '')}</b></div><div class="note">Ob-havo o'yinda simulyatsiya qilinadi (internetga ulanmaydi); vaqt Toshkent vaqti (UTC+5).</div>`));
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

  toast(t) { this.d.popup && this.d.popup(t); }
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
