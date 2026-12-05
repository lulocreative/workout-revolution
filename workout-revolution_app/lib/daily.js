// "Meal of the day": one dish + one short fact, rotating daily. Photos live in assets/food/<recipeId>.webp.
// Facts are general nutrition notes, not medical advice or measured intake.
export const MEAL_TIPS = [
  { id: 'breakfast-eggs-rye-skyr', fact: 'A protein-rich breakfast makes the 140–160 g daily target much easier, without a huge dinner to catch up.' },
  { id: 'lunch-tuna-pasta', fact: 'One can of tuna gives roughly 25–30 g protein. With pasta it is a proper carb meal 1–3 h before lifting.' },
  { id: 'dinner-salmon-potatoes', fact: 'Fatty fish like salmon gives omega-3 fats. Aiming for fish about twice a week is a common guideline.' },
  { id: 'snack-skyr-berries', fact: 'Skyr is thick and high in protein. The lactose-free version is easy on the stomach.' },
  { id: 'lunch-chicken-rice', fact: 'Rice is an easy carb source before training. Vegetables on the side keep the meal filling.' },
  { id: 'dinner-cod-potatoes', fact: 'Cod is very lean: lots of protein for few calories. The potatoes turn it into a proper recovery meal.' },
  { id: 'breakfast-oats-skyr', fact: 'Make it the night before. The oats soak up the milk and breakfast is ready when you grab the jar.' },
  { id: 'dinner-beef-rice', fact: 'Beef gives iron and zinc. The peppers add vitamin C, which helps your body absorb the iron.' },
  { id: 'lunch-turkey-bolognese', fact: 'Lean turkey keeps fat low and protein high. It batch-cooks and freezes well in single portions.' },
  { id: 'snack-protein-banana', fact: 'Shake plus banana digests quickly. It works well in the couple of hours after lifting.' },
  { id: 'dinner-chicken-tray', fact: 'Everything cooks on one tray, so there is almost no washing up. Easiest dinner of the week.' },
  { id: 'lunch-chicken-chickpea-wrap', fact: 'Chickpeas add fibre and extra plant protein on top of the chicken.' },
  { id: 'breakfast-eggs-leftover-chicken', fact: 'Leftover chicken is the cheapest protein upgrade for breakfast. Cook a double portion at dinner.' },
  { id: 'dinner-salmon-noodles', fact: 'Noodles and vegetables turn salmon into a quick 20-minute dinner with carbs and omega-3.' },
  { id: 'snack-cottage-berries', fact: 'Cottage cheese is rich in slow-digesting casein protein, a good snack in the evening. Pick the lactose-free kind.' },
  { id: 'lunch-chicken-rye-sandwich', fact: 'Avocado adds unsaturated fat and keeps you full for hours. Rye bread adds fibre.' },
  { id: 'dinner-chicken-fajita', fact: 'Build-your-own fajitas let you control the portions. Pile on the peppers for volume.' },
  { id: 'breakfast-protein-smoothie', fact: 'A smoothie is easy on days you cannot face a big breakfast. Use lactose-free milk.' }
];
// Whole days since 1 Jan 2026 for an Oslo date string (YYYY-MM-DD); stable for the whole day.
export const dayNumber = (dateStr) => Math.floor((Date.parse(`${dateStr}T12:00:00Z`) - Date.parse('2026-01-01T12:00:00Z')) / 86400000);
export function mealOfTheDay(dateStr, tips = MEAL_TIPS) {
  const n = dayNumber(dateStr);
  return tips[((n % tips.length) + tips.length) % tips.length];
}

// Rest-day detection from the log. A day is a rest day when nothing is logged that day and either no workout is
// planned for it or that planned workout was already done on another day this week (moved sessions).
export const WALK_TARGET = 3;
export function restDayInfo({ history = [], cardio = [], plan, today, weekStartStr, dayNames }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.parse(`${weekStartStr}T12:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
    return { date, wd: (i + 1) % 7 };
  });
  const doneTypes = new Set(history.filter(x => x.date >= weekStartStr && x.date <= today).map(x => x.type));
  const logged = (d) => history.some(x => x.date === d);
  const isRest = (d, wd) => !logged(d) && (!plan[wd] || doneTypes.has(plan[wd]));
  const t = days.find(d => d.date === today);
  const walkDates = new Set(cardio.map(c => c.date).filter(d => d >= weekStartStr && d <= today));
  const walkedToday = walkDates.has(today);
  const todayRest = !!t && isRest(t.date, t.wd);
  const left = days.filter(d => d.date >= today && isRest(d.date, d.wd) && !(d.date === today && walkedToday));
  const nextRest = left.find(d => d.date > today) || null;
  return {
    isRest: todayRest, trainedToday: logged(today), walkedToday,
    walks: walkDates.size, target: WALK_TARGET,
    restLeft: left.map(d => d.date === today ? 'Today' : dayNames[d.wd]),
    nextRestName: nextRest ? dayNames[nextRest.wd] : null
  };
}
