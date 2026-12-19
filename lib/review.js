// Monthly review: pure functions over the training log. No predictions, no invented data.
// Only actual logged sets (weight > 0, reps > 0) count. Different machines are never compared.
import { AREAS, mentionsDizziness } from './coach.js';

export const REVIEW_DAYS = 28;
const DAY = 86400000;
const shift = (dateStr, days) => new Date(new Date(`${dateStr}T12:00:00Z`).getTime() + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / DAY);
const okSet = (t) => Number(t?.reps) > 0 && Number(t?.weight) > 0 && Number.isFinite(Number(t.weight));
const median = (xs) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const PAIN_NOTE = /pain|hurt|lower back|discomfort|tight|strain/i;

export function reviewWindow(today, days = REVIEW_DAYS) {
  return { from: shift(today, -(days - 1)), to: today, prevFrom: shift(today, -(2 * days - 1)), prevTo: shift(today, -days) };
}

// Best set = highest weight x (1 + reps/30). A comparator only (so 25 kg x 12 can beat 30 kg x 8), never shown as a score.
const loadScore = (t) => Number(t.weight) * (1 + Number(t.reps) / 30);
const bestOf = (sets) => sets.filter(okSet).reduce((b, t) => (!b || loadScore(t) > loadScore(b) ? t : b), null);

export function strengthChanges(history, from, to) {
  const byKey = new Map();
  for (const s of history) {
    if (s.date < from || s.date > to) continue;
    for (const e of s.exercises || []) {
      const best = bestOf(e.sets || []);
      if (!best) continue;
      const key = `${e.exerciseId}|${e.machineId}`;
      if (!byKey.has(key)) byKey.set(key, { exerciseId: e.exerciseId, machineId: e.machineId, rows: [] });
      byKey.get(key).rows.push({ date: s.date, weight: Number(best.weight), reps: Number(best.reps) });
    }
  }
  return [...byKey.values()].map((x) => {
    const rows = x.rows.sort((a, b) => a.date.localeCompare(b.date));
    const first = rows[0], last = rows.at(-1), n = rows.length, delta = Math.round((last.weight - first.weight) * 100) / 100;
    let status = 'one';
    if (n >= 2) {
      const pct = (loadScore(last) - loadScore(first)) / loadScore(first);
      if (pct >= 0.03) status = 'up';
      else if (pct <= -0.03) status = 'down';
      else status = n >= 3 ? 'stalled' : 'holding';
    }
    return { ...x, rows, n, first, last, delta, status };
  });
}

export function setsPerArea(history, groupOf, from, to) {
  return AREAS.map((a) => ({
    key: a.key, label: a.label,
    sets: history.filter((s) => s.date >= from && s.date <= to).reduce((n, s) => n + (s.exercises || []).filter((e) => a.groups.includes(groupOf[e.exerciseId])).reduce((m, e) => m + (e.sets || []).filter(okSet).length, 0), 0)
  }));
}

export function recoveryFlags(sessions, nameOf = (x) => x) {
  const dizzy = [], pain = [], early = [];
  for (const s of sessions) {
    if (/ended early/i.test(s.notes || '')) early.push(s.date);
    for (const e of s.exercises || []) {
      for (const t of e.sets || []) {
        const note = String(t.notes || '') + ' ' + String(e.notes || '');
        if (t.dizziness || mentionsDizziness(note)) dizzy.push({ date: s.date, exercise: nameOf(e.exerciseId) });
        if (t.pain || t.discomfort || PAIN_NOTE.test(note)) pain.push({ date: s.date, exercise: nameOf(e.exerciseId) });
      }
    }
  }
  const uniq = (rows) => [...new Map(rows.map((r) => [`${r.date}|${r.exercise}`, r])).values()];
  return { dizzy: uniq(dizzy), pain: uniq(pain), early: [...new Set(early)] };
}

export function buildReview(history, { today, days = REVIEW_DAYS, perWeek = 4, groupOf = {}, nameOf = (x) => x, measurements = [], photos = [], cardio = [], lastReview = null } = {}) {
  const w = reviewWindow(today, days);
  const recorded = history.filter((s) => (s.source || 'recorded') === 'recorded' && (s.exercises || []).some((e) => (e.sets || []).some(okSet)));
  const sessions = recorded.filter((s) => s.date >= w.from && s.date <= w.to);
  const prevSessions = recorded.filter((s) => s.date >= w.prevFrom && s.date <= w.prevTo);
  const planned = Math.round((perWeek * days) / 7);
  const byType = sessions.reduce((m, s) => ((m[s.type] = (m[s.type] || 0) + 1), m), {});
  const strength = strengthChanges(history.filter((s) => (s.source || 'recorded') === 'recorded'), w.from, w.to);
  const volume = setsPerArea(recorded, groupOf, w.from, w.to);
  const volumePrev = setsPerArea(recorded, groupOf, w.prevFrom, w.prevTo);
  const flags = recoveryFlags(sessions, nameOf);
  const overs = sessions.flatMap((s) => (s.exercises || []).flatMap((e) => (e.sets || []).map((t) => t.restOver).filter((x) => Number(x) > 0))).map(Number);
  const rest = { n: overs.length, avg: overs.length ? Math.round(overs.reduce((a, b) => a + b, 0) / overs.length) : 0, median: median(overs), long: overs.filter((x) => x > 120).length };
  const lastMeasure = [...measurements].sort((a, b) => b.date.localeCompare(a.date))[0] || null;
  const lastPhoto = [...photos].sort((a, b) => b.date.localeCompare(a.date))[0] || null;
  const body = { lastMeasure, measureAge: lastMeasure ? daysBetween(lastMeasure.date, today) : null, lastPhoto: lastPhoto?.date || null, photoAge: lastPhoto ? daysBetween(lastPhoto.date, today) : null };
  const walks = cardio.filter((c) => c.date >= w.from && c.date <= w.to).length;
  const counts = { up: 0, down: 0, stalled: 0, reps: 0, holding: 0, one: 0 };
  strength.forEach((s) => { counts[s.status]++; });
  const attendance = planned ? sessions.length / planned : 0;

  const tips = [];
  if (sessions.length === 0) tips.push({ level: 'watch', title: 'No recorded sessions in this period', why: 'There is nothing to review yet. Log a few sessions and come back.' });
  else if (attendance < 0.6) tips.push({ level: 'watch', title: 'Consistency is the lever', why: `You did ${sessions.length} of about ${planned} planned sessions. Missed sessions limit progress more than any exercise choice. Pick days you can keep, even if it is 3 a week.` });
  else if (attendance >= 0.85) tips.push({ level: 'good', title: 'Strong attendance', why: `${sessions.length} of about ${planned} planned sessions. Keep this rhythm.` });
  if (counts.stalled + counts.down >= 3 || (counts.stalled + counts.down >= 2 && attendance >= 0.85)) tips.push({ level: 'watch', title: 'Consider a lighter week', why: `${counts.stalled} ${counts.stalled === 1 ? 'exercise' : 'exercises'} stalled and ${counts.down} went down. With a full month of hard training, one week at about 60 to 70% of your normal sets and weights, same exercises, usually lets numbers move again.` });
  const dizzyDays = new Set(flags.dizzy.map((d) => d.date)).size;
  if (dizzyDays >= 2) tips.push({ level: 'act', title: 'Dizziness showed up on more than one day', why: `It was logged or noted on ${dizzyDays} days (${[...new Set(flags.dizzy.map((d) => d.exercise))].join(', ')}). Mention it to a doctor. Stop a set and sit down if it happens.` });
  else if (dizzyDays === 1) tips.push({ level: 'watch', title: 'Dizziness once', why: `Noted on ${flags.dizzy[0].date} (${flags.dizzy[0].exercise}). If it repeats, tell a doctor.` });
  const painDays = new Set(flags.pain.map((d) => d.date)).size;
  if (painDays >= 2) tips.push({ level: 'watch', title: 'Discomfort or pain noted on several days', why: `${painDays} days (${[...new Set(flags.pain.map((d) => d.exercise))].slice(0, 4).join(', ')}). If it lasts more than about a week or keeps coming back, see a physio.` });
  if (rest.n >= 5 && rest.avg > 60) tips.push({ level: 'info', title: 'Rests run long', why: `You went over the rest timer ${rest.n} times, on average by ${Math.floor(rest.avg / 60)}:${String(rest.avg % 60).padStart(2, '0')}. Fine for heavy sets, but it adds up. ${rest.long} overruns were over 2 minutes.` });
  if (body.measureAge == null || body.measureAge > 28) tips.push({ level: 'info', title: 'Log a body check-in', why: body.measureAge == null ? 'No measurements yet. Weight, waist and arm make the photos meaningful.' : `Your last measurement was ${body.measureAge} days ago.` });
  if (body.photoAge != null && body.photoAge > 60) tips.push({ level: 'info', title: 'Time for a new progress photo', why: `Last photo ${body.photoAge} days ago. Same light, same pose, same time of day.` });
  const nextDue = lastReview?.date ? shift(lastReview.date, days) : null;
  return { window: w, days, planned, sessions: sessions.length, prevSessions: prevSessions.length, attendance, byType, strength, counts, volume, volumePrev, flags, rest, body, walks, tips, nextDue, due: !lastReview?.date || daysBetween(lastReview.date, today) >= days };
}
