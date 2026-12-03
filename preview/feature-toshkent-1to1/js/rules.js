// The game's single source of Uzbek traffic rules: data/uzbekistan/traffic-rules.json (Road Traffic Rules,
// Resolution 172, clauses read on lex.uz), fines.json (articles and official amounts read on lex.uz) and
// traffic-cameras.json (Ministry of Internal Affairs open dataset 1-008-0027). Player enforcement, AI traffic,
// the speed limit on the HUD and the traffic lights all read their numbers from here.
const BASE = 'data/uzbekistan/';
export const RULES = { rules: null, fines: null, cameras: null };
let loading = null;

export function loadRules(ver = '') {
  if (loading) return loading;
  loading = Promise.all(['traffic-rules', 'fines', 'traffic-cameras'].map((n) => fetch(`${BASE}${n}.json?v=${ver}`).then((r) => r.json()).catch(() => null)))
    .then(([rules, fines, cameras]) => { Object.assign(RULES, { rules, fines, cameras }); return RULES; });
  return loading;
}

// default speed limit (km/h) where the road has no posted limit: Tashkent 60 (YHQ 78), 30 within 300 m of a
// school or kindergarten (YHQ 78)
export function defaultLimit({ nearSchool = false } = {}) {
  const L = RULES.rules && RULES.rules.speed_limits_kmh;
  if (nearSchool) return (L && L.near_school_or_kindergarten_300m.value) || 30;
  return (L && L.tashkent_city.value) || 60;
}

// signal cycle (seconds) in the order of YHQ 31: green, flashing green, yellow, all red, red + yellow (other way)
export function signalCycle() {
  const c = (RULES.rules && RULES.rules.traffic_signals && RULES.rules.traffic_signals.game_cycle_s) || {};
  const g = c.green ?? 12, fg = c.flashing_green ?? 3, y = c.yellow ?? 3, ar = c.all_red ?? 1, ry = c.red_yellow ?? 1;
  return { g, fg, y, ar, ry, half: g + fg + y + ar + ry };
}

// fine for an offence: the official amount (BHM multiple from the Code x the BHM, both read on lex.uz;
// fines.json). Speed: 5 km/h is deducted from the recorded speed first (art. 128-3, last paragraph), so 64 km/h
// in a 60 zone is no offence. null when there is no offence or no amount.
export function fineFor(offence, overKmh = 0) {
  const F = RULES.fines, o = F && F.offences && F.offences[offence];
  if (!o) return null;
  const bhm = (F.bhm && F.bhm.value_som) || 440000;
  if (o.bhm_parts) {
    const over = overKmh - (o.measurement_deduction_kmh || 0);
    if (over <= 0) return null;
    for (const b of o.bhm_parts) if (over <= b.over_kmh_up_to) return { amount: Math.round(b.bhm * bhm), article: `${o.article}, ${b.part}-qism`, bhm: b.bhm, counted: over };
    return null;
  }
  return o.bhm ? { amount: Math.round(o.bhm * bhm), article: o.article, bhm: o.bhm } : null;
}
