// Pure food budget: one daily limit in grams, split between meals and treats by a percentage.
// foodPlan({dailyGrams, treatPct, mealsPerDay, events, now}) → numbers for the Log card, meal sheet and coach.
export const TREAT_STEP = 5, LIMIT_STEP = 10, MAX_LIMIT = 2000, MAX_TREAT_PCT = 50;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(+v) || 0));
export const cleanPct = (v) => clamp(v, 0, MAX_TREAT_PCT);
export const cleanLimit = (v) => clamp(v, 0, MAX_LIMIT);

export function foodPlan({ dailyGrams, treatPct, mealsPerDay, events = [], now = Date.now() }) {
  const limit = cleanLimit(dailyGrams), pct = cleanPct(treatPct), n = Math.max(1, Math.round(+mealsPerDay) || 4);
  const treatBudget = Math.round((limit * pct) / 100), mealBudget = limit - treatBudget;
  const d = new Date(now); d.setHours(0, 0, 0, 0);
  const todays = events.filter((e) => e.at >= d.getTime() && e.at <= now + 864e5);
  const sum = (type) => todays.filter((e) => e.type === type).reduce((s, e) => s + (+e.grams || 0), 0);
  const meals = sum("meal"), treats = sum("treat"), eaten = meals + treats;
  return {
    limit, pct, mealBudget, treatBudget, meals, treats, eaten,
    left: Math.max(0, limit - eaten), over: limit ? Math.max(0, eaten - limit) : 0,
    mealsLeft: Math.max(0, mealBudget - meals), treatsLeft: Math.max(0, treatBudget - treats),
    portion: limit ? Math.round(mealBudget / n) : 0,
    share: limit ? Math.min(1, eaten / limit) : 0,
  };
}
