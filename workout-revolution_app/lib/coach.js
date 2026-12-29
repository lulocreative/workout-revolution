// Evidence-based, intentionally conservative rules. All loads in kg.
// Accepts '22.5' and the Norwegian/European '22,5'. Empty or unreadable -> null (never 0).
export const toNumber = (value) => { if (value === '' || value == null) return null; const n = Number(String(value).trim().replace(',', '.')); return Number.isFinite(n) ? n : null; };
export const roundTo = (value, step = 2.5) => Math.round(value / step) * step;
export const lastValidSet = (rows = []) => [...rows].reverse().find(s => Number.isFinite(Number(s.reps)) && Number(s.reps) > 0 && Number.isFinite(Number(s.weight)) && s.weight !== null && s.weight !== '') || null;
export const actualSets = (rows = []) => rows.filter(s => Number(s.reps) > 0 && s.weight !== '' && s.weight != null && Number.isFinite(Number(s.weight)));
export function osloToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Oslo', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(now);
  const get = x => parts.find(p=>p.type===x)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function sessionsInDays(sessions, days = 28, now = new Date()) {
  const today = new Date(`${osloToday(now)}T12:00:00Z`).getTime();
  const floor = today - (days - 1)*86400000;
  return sessions.filter(s => s.date && new Date(`${s.date}T12:00:00Z`).getTime() >= floor && new Date(`${s.date}T12:00:00Z`).getTime() <= today).length;
}
// Same exercise + same machine. Pass `gym` to compare only sessions logged at that gym (machines load differently
// between gyms); `gym === undefined` keeps the old behaviour (all sessions).
export function comparableHistory(history, exerciseId, machineId, before = null, gym = undefined) {
  return history.filter(s=>(!before || s.date < before) && (gym === undefined || (s.gym || null) === (gym || null))).flatMap(s => (s.exercises||[]).filter(e=>e.exerciseId===exerciseId && e.machineId===machineId).map(e=>({...e,date:s.date,sessionId:s.id,source:s.source}))).sort((a,b)=>b.date.localeCompare(a.date));
}
function matchingRecent(history, exerciseId, machineId, before, gym) {
  const ex = comparableHistory(history, exerciseId, machineId, before, gym);
  return ex.find(e=>actualSets(e.sets).length>0) || null;
}
export function recommend(exercise, history, opts = {}) {
  const { before = null, readiness = null, gym } = opts;
  const prescribed = exercise.sets.map(s=>({...s}));
  // At a known gym: that gym's sessions first, then sessions with no gym recorded (older logs).
  const previous = gym ? (matchingRecent(history, exercise.id, exercise.machineId, before, gym) || matchingRecent(history, exercise.id, exercise.machineId, before, null)) : matchingRecent(history, exercise.id, exercise.machineId, before);
  const increment = exercise.increment ?? 2.5;
  const isUnsafe = readiness && (readiness.dizzy || readiness.pain || readiness.faint || readiness.energy <= 2);
  if (isUnsafe) return {action:'stop', title:'Do not train through symptoms', reason:'Active dizziness, pain or severely low energy needs a pause and assessment, not a heavier set.', sets: prescribed, evidence:[]};
  if (!previous) return {action:'baseline', title:'Establish a baseline', reason:'No completed set on this exact machine/setup is confirmed yet. Starting loads are proposals, not recorded personal bests.', sets:prescribed, evidence:[]};
  const completed = actualSets(previous.sets);
  const hadIssue = Boolean(previous.pain || previous.dizziness || previous.formIssue || previous.discomfort || previous.unusualFatigue || completed.some(s=>s.pain||s.dizziness||s.formIssue||s.discomfort||s.unusualFatigue));
  const plannedCount = Number(previous.plannedSets ?? prescribed.length);
  const candidate = lastValidSet(completed);
  const evidence = completed.map(s=>`${s.weight} kg × ${s.reps}${s.rir != null ? ` · RIR ${s.rir}` : ''}`);
  const reference = candidate?.weight ?? prescribed[0]?.weight;
  const top = Math.max(...prescribed.map(s=>Number(s.repMax ?? s.reps ?? 12)));
  // Historic partial logs are evidence for reference weight, never evidence that all sets passed.
  const complete = previous.source === 'recorded' && completed.length >= plannedCount && plannedCount > 0;
  const allTop = complete && completed.every((s,i) => Number(s.reps) >= Number(prescribed[Math.min(i,prescribed.length-1)].repMax ?? top) && s.rir != null && Number(s.rir) >= Math.min(1, Number(prescribed[Math.min(i,prescribed.length-1)].rir ?? 1)));
  if (hadIssue) return {action:'review',title:'Hold and check technique',reason:'The previous exposure included discomfort, dizziness or a form flag. Do not progress until the issue is resolved.',sets:prescribed.map(s=>({...s,weight:reference})),evidence};
  const lowEnergy = readiness && (readiness.energy <= 5 || (readiness.sleepHours != null && readiness.sleepHours < 6));
  if (lowEnergy) return {action:'lighter',title:'Reduced-load day',reason:'Readiness is below normal. Aim for good reps at a lighter load and reduce the final set if needed.', sets:prescribed.map(s=>({...s,rir:Math.max(2,Number(s.rir??2)),weight:roundTo((reference||s.weight)*0.9,exercise.increment||2.5)})).slice(0,Math.max(1,prescribed.length-1)),evidence};
  if (allTop) return {action:'increase',title:'Add the smallest increment',reason:'All required sets reached the top of their rep range on the same machine, stopping no closer to failure than planned (a planned to-failure last set on an isolation lift counts).',sets:prescribed.map(s=>({...s,weight:roundTo(Number(s.weight)+increment,increment)})),evidence};
  const recentFull = comparableHistory(history, exercise.id, exercise.machineId, before).filter(e=>e.source==='recorded' && actualSets(e.sets).length >= prescribed.length && !e.formIssue && !e.dizziness && !e.pain).slice(0,3);
  if(recentFull.length===3){const signatures=recentFull.map(e=>actualSets(e.sets).slice(0,prescribed.length).map(s=>[Number(s.weight),Number(s.reps)]));const sameWeights=signatures.every(sig=>sig.every((pair,i)=>pair[0]===signatures[0][i][0]));const reps=signatures.map(sig=>sig.reduce((a,pair)=>a+pair[1],0));if(sameWeights && Math.max(...reps)-Math.min(...reps)<=1)return {action:'plateau',title:'Three similar exposures stalled',reason:'Three complete exposures on the same machine show no meaningful rep progress. Review recovery, sleep, technique and load before changing the exercise.',sets:prescribed,evidence};}

  // Don't auto-increase just because one partial or one good top set exists.
  return {action:'reps',title:'Build reps before load',reason:complete?'Last session did not clear the entire prescribed rep range. Keep the load and aim for one clean rep more.':'The available log is incomplete. Keep the programmed load and collect complete set data before changing it.',sets:prescribed,evidence};
}
// Plain-language effort for a set's RIR target: 0 = to failure (clean reps only), 1 = one rep short, 2 = two short.
export const effortText = (rir) => rir == null ? '' : Number(rir) <= 0 ? 'To failure' : Number(rir) === 1 ? '1 rep short' : `${Number(rir)} reps short`;
export function readinessDecision(x, recent = []) {
  if (x.dizzy || x.faint || x.pain || Number(x.energy) <= 2) return {level:'stop',label:'Pause training',reason:'Active pain, dizziness or near-fainting is a stop signal. Do not train through it.'};
  if (Number(x.energy) <= 5 || (x.sleepHours != null && x.sleepHours !== '' && Number(x.sleepHours)<6) || x.unusualFatigue) return {level:'modified',label:'Reduced session',reason:'Poor recovery suggests reducing the load and/or set count, not forcing a fourth workout.'};
  if (recent.length >= 4 && !x.extraDay) return {level:'check',label:'Check weekly load',reason:'Already four workouts this week. Another session needs a specific reason and sufficient recovery.'};
  return {level:'ready',label:'Ready to train',reason:'No reported stop signals. Use working sets and adjust from actual performance.'};
}
export function buildSummary(session) {
  const actual = (session.exercises||[]).flatMap(e=>actualSets(e.sets).map(s=>({...s,exerciseId:e.exerciseId})));
  return {sets:actual.length,reps:actual.reduce((a,s)=>a+Number(s.reps||0),0),volume:Math.round(actual.reduce((a,s)=>a+Number(s.weight||0)*Number(s.reps||0),0)), exercises:new Set(actual.map(s=>s.exerciseId)).size};
}
export function statusForProgram(exercise, history, readiness) {return recommend(exercise,history,{readiness})}
// Next core workout in the rotation, based on the most recent CORE session (the optional Focus day is ignored).
export function nextWorkout(history = [], order = ['pull', 'legs', 'push']) {
  const last = [...history].filter(s => order.includes(s.type)).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last) return order[0];
  return order[(order.indexOf(last.type) + 1) % order.length];
}
// Sessions in the current calendar week (Monday–Sunday, Europe/Oslo).
export function sessionsThisWeek(sessions = [], now = new Date()) {
  const today = osloToday(now);
  const d = new Date(`${today}T12:00:00Z`);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
  return sessions.filter(s => s.date && s.date >= monday && s.date <= today).length;
}
// One quick warm-up set before the first heavy lift of a muscle group: about 75% x 6 of the first working
// weight, counted DOWN from the working weight in the machine's own steps (so it is always a real setting).
// A weight the owner chose (remembered, or set on the exercise) wins. Warm-ups never count as working sets.
export const WARMUP_LIFTS = new Set(['incline-db', 'flat-db', 'lat-pd', 'seated-row', 'leg-press']);
export const WARMUP_PCT = 0.75, WARMUP_REPS = 6;
// Plate-loaded lifts use coarser steps so there is less disc swapping.
export const WARMUP_SCHEMES = { 'leg-press': { round: 20 } };
export function warmupSets(workWeight, increment = 2.5, id = null, pref = null) {
  const w = Number(workWeight), scheme = WARMUP_SCHEMES[id];
  if (!Number.isFinite(w) || w <= 0) return [];
  const p = Number(pref?.weight);
  if (Number.isFinite(p) && p > 0 && p < w) return [{ weight: Math.round(p * 100) / 100, reps: Number(pref.reps) > 0 ? Number(pref.reps) : WARMUP_REPS }];
  const step = scheme?.round || Number(increment) || 2.5;
  let x = w - Math.round((w - w * WARMUP_PCT) / step) * step;
  if (x >= w) x = w - step;
  const weight = Math.round(x * 100) / 100;
  return weight > 0 && weight < w ? [{ weight, reps: WARMUP_REPS }] : [];
}
// Adds warm-ups to the first eligible lift of each muscle group in a session.
export function withWarmups(exercises, prefs = {}) {
  const seen = new Set();
  return exercises.map(e => {
    const first = !seen.has(e.groups); seen.add(e.groups);
    const sets = first && WARMUP_LIFTS.has(e.id) ? warmupSets(e.targetSets?.[0]?.weight ?? e.sets?.[0]?.weight, e.increment, e.id, prefs?.[e.id] || e.warmup || null) : [];
    return { ...e, warmups: sets.map(s => ({ ...s, done: false })) };
  });
}
// Fixed weekly plan (0 = Sunday … 6 = Saturday, Europe/Oslo): Mon Push, Tue Pull, Thu Legs, Sat Chest + Arms.
export const WEEK_PLAN = { 1: 'push', 2: 'pull', 4: 'legs', 6: 'focus' };
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const osloWeekday = (now = new Date()) => new Date(`${osloToday(now)}T12:00:00Z`).getUTCDay();
// Today's planned workout if it isn't logged yet, otherwise the next planned day.
export function plannedWorkout(history = [], now = new Date(), plan = WEEK_PLAN) {
  const today = osloToday(now), wd = osloWeekday(now);
  const doneToday = new Set(history.filter(s => s.date === today).map(s => s.type));
  if (plan[wd] && !doneToday.has(plan[wd])) return { type: plan[wd], when: 'today', weekday: wd, inDays: 0, restToday: false };
  for (let i = 1; i <= 7; i++) { const d = (wd + i) % 7; if (plan[d]) return { type: plan[d], when: i === 1 ? 'tomorrow' : 'later', weekday: d, inDays: i, restToday: !plan[wd] }; }
  return { type: 'pull', when: 'later', weekday: 1, inDays: 0, restToday: false };
}
// Focus areas: planned working sets per week (from the weekly plan) vs sets logged since Monday.
export const AREAS = [
  { key: 'chest', label: 'Chest', groups: ['chest'], role: 'Priority' },
  { key: 'arms', label: 'Biceps & forearms', groups: ['biceps', 'forearms'], role: 'Priority' },
  { key: 'back', label: 'Back & traps', groups: ['back', 'traps'], role: 'Priority' },
  { key: 'shoulders', label: 'Shoulders', groups: ['shoulders'], role: 'Supporting' },
  { key: 'triceps', label: 'Triceps', groups: ['triceps'], role: 'Supporting' },
  { key: 'legs', label: 'Legs', groups: ['quads', 'hamstrings', 'calves'], role: 'Priority' }
];
export function weekStart(now = new Date()) {
  const d = new Date(`${osloToday(now)}T12:00:00Z`);
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86400000).toISOString().slice(0, 10);
}
export function areaVolume(programs, plannedTypes, history = [], now = new Date()) {
  const groupOf = {};
  for (const p of Object.values(programs)) for (const e of [...(p.exercises || []), ...(p.bonus || [])]) groupOf[e.id] = e.groups;
  const from = weekStart(now), to = osloToday(now);
  return AREAS.map(a => {
    const planned = plannedTypes.reduce((n, t) => n + (programs[t]?.exercises || []).filter(e => a.groups.includes(e.groups)).reduce((m, e) => m + e.sets.length, 0), 0);
    const done = history.filter(s => s.date >= from && s.date <= to).reduce((n, s) => n + (s.exercises || []).filter(e => a.groups.includes(groupOf[e.exerciseId])).reduce((m, e) => m + actualSets(e.sets).length, 0), 0);
    return { ...a, planned, done };
  });
}

// Last completed sets for this exercise at this gym (null if never done there). Used to start each set from
// the weight that machine actually needed last time, instead of a number from another gym.
export function lastAtGym(history, exerciseId, machineId, gym, before = null) {
  if (!gym) return null;
  const prev = comparableHistory(history, exerciseId, machineId, before, gym).find(e => actualSets(e.sets).length);
  return prev ? { date: prev.date, sets: actualSets(prev.sets) } : null;
}
// Targets for today at a gym: keep the program's sets/reps/RIR/rest, take loads from the last visit there,
// plus one increment when the recommendation is to increase, or ~10% less on a reduced-load day.
export function gymTargets(proposal, last, increment = 2.5) {
  if (!last || !last.sets.length || proposal.action === 'stop' || proposal.action === 'review') return proposal.sets.map(s => ({ ...s }));
  return proposal.sets.map((s, i) => {
    const base = Number((last.sets[i] || last.sets.at(-1)).weight);
    const w = proposal.action === 'increase' ? base + increment : proposal.action === 'lighter' ? roundTo(base * 0.9, increment) : base;
    return { ...s, weight: Math.round(w * 100) / 100 };
  });
}
// A comment that mentions dizziness should be flagged, not just written down.
export const mentionsDizziness = (text = '') => /dizz|light-?headed|svimmel|faint|mareo/i.test(String(text));
