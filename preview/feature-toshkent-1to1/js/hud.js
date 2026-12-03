// UZDRIVE city HUD (the Tashkent map): a premium automotive layout.
//   top left: UZDRIVE · TOSHKENT and the cash / card balances (phone.js #hudMoney, restyled)
//   top centre: Tashkent time, day and date, weather icon, season, temperature
//   top right: small FPS, camera, settings, pause, music
//   left: a vertical toolbar (phone, garage, jobs, homes, bank, car dealer) that opens the phone on that screen
//   bottom left: round minimap with compass; bottom right: speedometer (km/soat), gear, limit sign, fuel,
//   small warning lights (seat belt). No permanent keyboard help: it is in Settings → controls.
import { t } from './i18n.js?v=27512deb';
import { profile } from './profile.js?v=27512deb';

const ICON = {
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M10.5 18.5h3"/>',
  garage: '<path d="M4 15.5l1.6-4.6A2 2 0 017.5 9.5h9a2 2 0 011.9 1.4L20 15.5"/><rect x="3" y="15" width="18" height="4.5" rx="1.4"/><circle cx="7.5" cy="17.3" r=".9"/><circle cx="16.5" cy="17.3" r=".9"/>',
  jobs: '<rect x="3" y="7.5" width="18" height="12" rx="2"/><path d="M9 7.5V5.6A1.6 1.6 0 0110.6 4h2.8A1.6 1.6 0 0115 5.6v1.9M3 12.5h18"/>',
  homes: '<path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
  bank: '<path d="M3 9l9-5 9 5"/><path d="M5 9.5v8M9.5 9.5v8M14.5 9.5v8M19 9.5v8M3 20h18"/>',
  dealer: '<path d="M3 4h2.5l2.2 10.5h10.6L20.5 7H7"/><circle cx="9.5" cy="18.5" r="1.4"/><circle cx="17" cy="18.5" r="1.4"/>',
  camera: '<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 10.5l5-3v9l-5-3"/>',
  settings: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
  pause: '<path d="M9 5v14M15 5v14" stroke-width="2.6"/>',
  music: '<path d="M9 18V5.5l10-2v12.5"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  belt: '<circle cx="12" cy="4.5" r="2"/><path d="M8 21v-8.5a4 4 0 018 0V21"/><path d="M7.5 9.5l9 8"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0110 5a7.5 7.5 0 109 9.5z"/>',
  cloud: '<path d="M7 18.5h10a4 4 0 00.5-7.97A5.5 5.5 0 006.6 9.3 4.6 4.6 0 007 18.5z"/>',
  rain: '<path d="M7 14.5h10a4 4 0 00.5-7.97A5.5 5.5 0 006.6 5.3 4.6 4.6 0 007 14.5z"/><path d="M8.5 17l-1 3M12.5 17l-1 3M16.5 17l-1 3"/>',
  snow: '<path d="M7 14.5h10a4 4 0 00.5-7.97A5.5 5.5 0 006.6 5.3 4.6 4.6 0 007 14.5z"/><path d="M8 18.5h.01M12 20h.01M16 18.5h.01" stroke-width="2.6"/>',
};
const svg = (k, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

const CSS = `
:root{--uz-glass:rgba(12,15,20,.62);--uz-line:rgba(255,255,255,.09);--uz-text:#eef2f7;--uz-dim:#9aa6b6;--uz-blue:#3b8cff;--uz-green:#22c55e}
#uzBrand,#uzClock,#uzBar{display:none}
body.osm-map:not(.hud-off) #uzBrand,body.osm-map:not(.hud-off) #uzClock{display:flex}
body.osm-map:not(.hud-off) #uzBar{display:flex}
body:has(.screen.active) #uzBrand,body:has(.screen.active) #uzClock,body:has(.screen.active) #uzBar{display:none!important}
#uzBrand{position:fixed;z-index:25;top:calc(12px + env(safe-area-inset-top));left:calc(16px + env(safe-area-inset-left));flex-direction:column;line-height:1;color:var(--uz-text);pointer-events:none;text-shadow:0 1px 8px rgba(0,0,0,.45)}
#uzBrand b{font:italic 900 24px/1 Inter,system-ui,sans-serif;letter-spacing:.01em}
#uzBrand small{font:700 11px/1 Inter,system-ui,sans-serif;letter-spacing:.28em;margin-top:4px;opacity:.92}
body.osm-map #hudMoney{left:calc(150px + env(safe-area-inset-left))!important;top:calc(14px + env(safe-area-inset-top))!important;background:none!important;border:0!important;backdrop-filter:none!important;padding:0!important;gap:8px!important}
body.osm-map #hudMoney span{background:var(--uz-glass)!important;border:1px solid var(--uz-line);border-radius:999px!important;padding:8px 14px!important;font:600 13px Inter,system-ui,sans-serif;backdrop-filter:blur(10px)}
body.osm-map #hudMoney span.clk{display:none!important}
body.osm-map #hudMoney span.f{display:none!important}
body.osm-map #lookBtn{display:none!important}
body.osm-map .muted-off{opacity:.5}
body.osm-map #muteBtn.off .uz-ic{opacity:.45}
body.osm-map .hud-tl{top:auto!important;bottom:calc(222px + env(safe-area-inset-bottom))!important;left:calc(16px + env(safe-area-inset-left))!important;right:auto!important;max-width:220px}
body.is-touch.osm-map .hud-tl{bottom:auto!important;top:calc(114px + env(safe-area-inset-top))!important;left:calc(70px + env(safe-area-inset-left))!important}
#uzClock{position:fixed;z-index:25;top:calc(14px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);align-items:center;gap:14px;padding:8px 18px;border-radius:999px;background:var(--uz-glass);border:1px solid var(--uz-line);backdrop-filter:blur(10px);color:var(--uz-text);font:600 13px Inter,system-ui,sans-serif;white-space:nowrap;pointer-events:none}
#uzClock .t{font-weight:700;font-variant-numeric:tabular-nums}
#uzClock .w{display:flex;align-items:center;gap:6px;color:#d9e2ee}
#uzBar{position:fixed;z-index:24;left:calc(14px + env(safe-area-inset-left));top:calc(78px + env(safe-area-inset-top));flex-direction:column;gap:6px;padding:8px 6px;border-radius:999px;background:var(--uz-glass);border:1px solid var(--uz-line);backdrop-filter:blur(10px)}
#uzBar button{position:relative;width:44px;height:44px;border-radius:50%;border:0;background:transparent;color:var(--uz-text);display:grid;place-items:center;cursor:pointer;transition:background .15s}
#uzBar button:hover{background:rgba(255,255,255,.1)}
#uzBar button i{position:absolute;top:7px;right:8px;width:8px;height:8px;border-radius:50%;background:#ef4444;box-shadow:0 0 0 2px rgba(12,15,20,.9);display:none}
#uzBar button.dot i{display:block}
body.osm-map #phoneBtn,body.osm-map #findBtn,body.osm-map .fs-only,body.osm-map #hudHint,body.osm-map .uz-hint{display:none!important}
body.osm-map .top-buttons{gap:8px}
body.osm-map .top-buttons .icon-btn{width:42px;height:42px;border-radius:50%;background:var(--uz-glass);border:1px solid var(--uz-line);backdrop-filter:blur(10px);display:grid;place-items:center;color:var(--uz-text);font-size:0}
body.osm-map .top-buttons .icon-btn svg{width:19px;height:19px}
body.osm-map #viewBtn,body.osm-map #pauseBtn,body.osm-map #uzSetBtn{display:grid!important}
body.osm-map #fps{background:rgba(12,15,20,.55);border:1px solid var(--uz-line);border-radius:999px;color:#4ade80;font:700 11px Inter,system-ui,sans-serif;padding:5px 9px}
#uzSetBtn{display:none}
body.osm-map .minimap{border:2px solid rgba(255,255,255,.75)!important;box-shadow:0 6px 24px rgba(0,0,0,.45),inset 0 0 0 1px rgba(0,0,0,.4)!important}
body.osm-map #beltBadge{left:auto!important;right:calc(250px + env(safe-area-inset-right))!important;bottom:calc(20px + env(safe-area-inset-bottom))!important;width:34px;height:34px;padding:0!important;border-radius:50%!important;display:grid!important;place-items:center;border:1px solid var(--uz-line);font-size:0!important}
body.osm-map.hud-off #beltBadge{display:none!important}
body.osm-map #beltBadge svg{width:18px;height:18px}
@media (max-width:1000px){#uzClock{font-size:11px;gap:8px;padding:6px 12px;left:auto!important;right:calc(214px + env(safe-area-inset-right));transform:none!important}#uzClock .d{display:none}#uzBrand b{font-size:19px}body.osm-map #hudMoney{left:calc(118px + env(safe-area-inset-left))!important}body.osm-map #hudMoney span{padding:6px 10px!important;font-size:11px}}
body.is-touch.osm-map #uzBar{top:auto;bottom:auto;transform:none;top:calc(64px + env(safe-area-inset-top));flex-direction:row;padding:5px;left:calc(14px + env(safe-area-inset-left))}
body.is-touch.osm-map #uzBar button{width:36px;height:36px}
body.is-touch.osm-map #uzClock{top:calc(18px + env(safe-area-inset-top))}
body.is-touch.osm-map.wheel-on .minimap{bottom:auto!important;top:calc(150px + env(safe-area-inset-top))!important;width:104px!important;height:104px!important}
body.is-touch.osm-map #beltBadge{right:calc(214px + env(safe-area-inset-right))!important;bottom:calc(150px + env(safe-area-inset-bottom))!important}
`;

export function initHud({ phone, env, openSettings }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const brand = document.createElement('div'); brand.id = 'uzBrand'; brand.innerHTML = '<b>UZDRIVE</b><small>TOSHKENT</small>'; document.body.appendChild(brand);
  const clock = document.createElement('div'); clock.id = 'uzClock'; document.body.appendChild(clock);
  const bar = document.createElement('div'); bar.id = 'uzBar';
  const items = [['phone', 'home', 'Telefon'], ['garage', 'garage', 'Garaj'], ['jobs', 'jobs', 'Ishlar'], ['homes', 'homes', 'Uy-joy'], ['bank', 'bank', 'Bank'], ['dealer', 'dealer', 'Avtosalon']];
  bar.innerHTML = items.map(([ic, scr, name]) => `<button data-scr="${scr}" aria-label="${name}" title="${name}">${svg(ic)}<i></i></button>`).join('');
  document.body.appendChild(bar);
  bar.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    const scr = b.dataset.scr;
    if (phone.isOpen && phone.stack[phone.stack.length - 1] === scr) { phone.close(); return; }
    phone.open('home'); if (scr !== 'home') phone.go(scr);
  }));
  // top-right: icons instead of glyphs, and a settings button
  const tb = document.querySelector('.top-buttons');
  if (tb && !document.getElementById('uzSetBtn')) {
    const set = document.createElement('button'); set.id = 'uzSetBtn'; set.className = 'icon-btn'; set.setAttribute('aria-label', 'Settings'); set.innerHTML = svg('settings');
    set.addEventListener('click', (e) => { e.stopPropagation(); openSettings && openSettings(); });
    const pause = document.getElementById('pauseBtn');
    tb.insertBefore(set, pause || null);
    const v = document.getElementById('viewBtn'); if (v) v.dataset.glyph = v.textContent;
    const icons = { viewBtn: 'camera', pauseBtn: 'pause', muteBtn: 'music' };
    for (const [id, ic] of Object.entries(icons)) { const el = document.getElementById(id); if (el) el.insertAdjacentHTML('beforeend', `<span class="uz-ic">${svg(ic)}</span>`); }
    const s2 = document.createElement('style');
    s2.textContent = '.uz-ic{display:none}body.osm-map .uz-ic{display:grid;place-items:center}body.osm-map .top-buttons .icon-btn{color:transparent}body.osm-map .top-buttons .icon-btn .uz-ic{color:#eef2f7}body.osm-map #uzSetBtn svg{color:#eef2f7}';
    document.head.appendChild(s2);
  }
  const W_ICON = { clear: 'sun', cloudy: 'cloud', rain: 'rain', snow: 'snow' };
  const tick = () => {
    if (!document.body.classList.contains('osm-map')) return;
    const e = env ? env() : null; if (!e || !e.clock) return;
    const [tm, date, season, wx] = e.clock.split(' · ');
    const kind = e.weatherKind || 'clear', night = e.night;
    const ic = kind === 'clear' && night ? 'moon' : W_ICON[kind] || 'sun';
    const temp = (wx || '').match(/-?\d+°/);
    clock.innerHTML = `<span class="t">${tm || ''}</span><span class="d">${date || ''}</span><span class="w">${svg(ic, 18)}${season || ''}${temp ? ' · ' + temp[0] + 'C' : ''}</span>`;
    // unpaid fines: a dot on the bank button
    const fines = profile.outstanding();
    bar.querySelector('[data-scr=bank]').classList.toggle('dot', fines > 0);
  };
  setInterval(tick, 1000); tick();
  return { tick, svg };
}

export const beltIcon = () => svg('belt', 18);
export const T_UNIT = () => t('KM/H');
