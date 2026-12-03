// Driving controls for the Tashkent map beyond the pedals: on-screen steering wheel (touch), handbrake, horn,
// turn signals, headlights. Keyboard: Z / X left / right signal (press again to cancel), G horn, L headlights,
// Space handbrake (cars without nitro). Touch: the wheel replaces the ◀ ▶ buttons when chosen in Settings.
import { input } from './input.js?v=cba6dc74';

const CSS = `
.uz-wheel{position:fixed;left:calc(18px + env(safe-area-inset-left));bottom:calc(22px + env(safe-area-inset-bottom));width:calc(150px * var(--touch-scale,1));height:calc(150px * var(--touch-scale,1));z-index:21;display:none;touch-action:none;opacity:var(--touch-alpha,1)}
body.is-touch.osm-map.wheel-on .uz-wheel{display:block}
body.is-touch.osm-map.wheel-on .touch-left > .tbtn:not(.fly){display:none}
body.hand-left .uz-wheel{left:auto;right:calc(18px + env(safe-area-inset-right))}
body.hand-left .touch-right{left:16px;right:auto}
.uz-wheel svg{width:100%;height:100%;transition:transform .05s linear}
.uz-ctrl{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom));display:none;gap:8px;z-index:21}
body.is-touch.osm-map .uz-ctrl{display:flex}
body.hud-off .uz-ctrl, body.hud-off .uz-wheel{display:none!important}
.uz-ctrl button{min-width:52px;height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(17,20,26,.6);color:#e8ebf0;font:600 12px Inter,system-ui,sans-serif;touch-action:none;opacity:var(--touch-alpha,1)}
.uz-ctrl button.on{background:rgba(245,158,11,.75);color:#111}
.uz-ctrl button.hb.on{background:rgba(239,68,68,.75);color:#fff}
#uzSignal{position:fixed;top:56px;left:50%;transform:translateX(-50%);z-index:24;font:700 26px system-ui;color:#22c55e;display:none;letter-spacing:40px;text-shadow:0 0 8px rgba(0,0,0,.6)}
body.osm-map #uzSignal.show{display:block}
`;

export function initControls(getCity, audio) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  // steering wheel
  const w = document.createElement('div'); w.className = 'uz-wheel';
  w.innerHTML = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="rgba(17,20,26,.55)" stroke="rgba(255,255,255,.55)" stroke-width="7"/><circle cx="50" cy="50" r="9" fill="rgba(255,255,255,.35)"/><rect x="6" y="46" width="88" height="8" rx="4" fill="rgba(255,255,255,.45)"/><rect x="46" y="54" width="8" height="40" rx="4" fill="rgba(255,255,255,.45)"/><rect x="45" y="6" width="10" height="6" rx="2" fill="#3b82f6"/></svg>';
  document.body.appendChild(w);
  const svg = w.querySelector('svg');
  let pid = null, a0 = 0, rot = 0;
  const ang = (e) => { const r = w.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
  const set = (deg) => { rot = Math.max(-135, Math.min(135, deg)); svg.style.transform = `rotate(${rot}deg)`; input.axis = rot / 135; };
  w.addEventListener('pointerdown', (e) => { e.preventDefault(); pid = e.pointerId; w.setPointerCapture(pid); a0 = ang(e) - rot * Math.PI / 180; input.wheelActive = true; });
  w.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid) return;
    let d = (ang(e) - a0) * 180 / Math.PI;
    while (d - rot > 180) d -= 360; while (d - rot < -180) d += 360;
    set(d);
  });
  const release = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    // the wheel springs back to the centre
    const back = () => { if (pid !== null) return; set(rot * 0.7); if (Math.abs(rot) > 1) requestAnimationFrame(back); else { set(0); input.wheelActive = false; } };
    back();
  };
  w.addEventListener('pointerup', release); w.addEventListener('pointercancel', release); w.addEventListener('lostpointercapture', release);
  // control strip: handbrake (hold), horn (hold), signals, lights
  const bar = document.createElement('div'); bar.className = 'uz-ctrl';
  bar.innerHTML = '<button data-c="sigL">◀</button><button class="hb" data-c="hb">Q.TORMOZ</button><button data-c="horn">SIGNAL</button><button data-c="lights">FARA</button><button data-c="sigR">▶</button>';
  document.body.appendChild(bar);
  const ind = document.createElement('div'); ind.id = 'uzSignal'; document.body.appendChild(ind);
  bar.querySelectorAll('button').forEach((b) => {
    const c = b.dataset.c;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const city = getCity();
      if (c === 'hb') { input.handbrake = true; b.classList.add('on'); b.setPointerCapture?.(e.pointerId); }
      else if (c === 'horn') { horn(audio, true); b.setPointerCapture?.(e.pointerId); }
      else if (c === 'sigL' && city.setSignal) city.setSignal(-1);
      else if (c === 'sigR' && city.setSignal) city.setSignal(1);
      else if (c === 'lights' && city.toggleLights) city.toggleLights();
    });
    const up = () => { if (c === 'hb') { input.handbrake = false; b.classList.remove('on'); } if (c === 'horn') horn(audio, false); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  });
  window.addEventListener('keydown', (e) => {
    if (e.repeat || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) || !document.body.classList.contains('osm-map')) return;
    const city = getCity();
    if (e.code === 'KeyZ' && city.setSignal) city.setSignal(-1);
    else if (e.code === 'KeyX' && city.setSignal) city.setSignal(1);
    else if (e.code === 'KeyL' && city.toggleLights) city.toggleLights();
    else if (e.code === 'KeyG') horn(audio, true);
  });
  window.addEventListener('keyup', (e) => { if (e.code === 'KeyG') horn(audio, false); });
  return {
    showSignal(side, on) { ind.classList.toggle('show', !!side); ind.textContent = side < 0 ? (on ? '◀' : '') : side > 0 ? (on ? '▶' : '') : ''; ind.style.textAlign = side < 0 ? 'left' : 'right';
      bar.querySelector('[data-c=sigL]').classList.toggle('on', side < 0); bar.querySelector('[data-c=sigR]').classList.toggle('on', side > 0); },
    showLights(mode) { const b = bar.querySelector('[data-c=lights]'); b.classList.toggle('on', mode === 'on'); b.textContent = mode === 'on' ? 'FARA ✓' : mode === 'off' ? 'FARA ✕' : 'FARA A'; },
  };
}

// a car horn: two detuned square tones through a low-pass, while held
let hornNodes = null;
function horn(audio, on) {
  const ctx = audio && audio.ctx; if (!ctx) return;
  if (on && !hornNodes) {
    const g = ctx.createGain(); g.gain.value = 0.0001; g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.03);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = o2.type = 'square'; o1.frequency.value = 415; o2.frequency.value = 495;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(audio.master || ctx.destination); o1.start(); o2.start();
    hornNodes = { g, o1, o2 };
  } else if (!on && hornNodes) {
    const { g, o1, o2 } = hornNodes; hornNodes = null;
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.06); o1.stop(ctx.currentTime + 0.08); o2.stop(ctx.currentTime + 0.08);
  }
}
