'use strict';

function weightTargets(values) {
  return [...new Set((Array.isArray(values) ? values : []).map(value => storedWeight(value)).filter(value => value !== null))]
    .sort((a, b) => b - a);
}

function normalizeCheckpoints(records) {
  return uniqueRecords(records, item => ({
    id: itemId(item.id), name: questText(item.name), done: item.done === true,
  }));
}

function dietGoal(data) {
  return data.adventures.goals.find(goal => goal.kind === 'weight');
}

// Keep earlier goals, history and task IDs in version 1 backups. Only the diet is active.
function prepareDiet(data, fresh, version) {
  const adventure = data.adventures;
  let goal = dietGoal(data);
  if (!goal) {
    const created = createDiet(data);
    goal = created.goal;
    data.stats = created.stats;
    while (adventure.goals.some(item => item.id === goal.id)) goal.id += '-new';
    goal.routines.forEach((item, i) => { item.id = goal.id + '-routine-' + i; });
    const plan = data.plans.items.find(item => item.id === 'weight');
    goal.linked = plan.quests;
    if (!fresh && !adventure.hierarchy && data.mainGoals.weight.current !== null) {
      const old = data.mainGoals.weight;
      const start = old.start?.weight ?? old.current;
      goal.weight = { ...goal.weight, start: start > old.target ? start : null, target: old.target, middle: [] };
    }
    adventure.goals.push(goal);
  }
  if (version !== 1) {
    const used = new Set();
    for (const routine of goal.routines) {
      const source = data.quests.find(q => q.id === routine.legacy && q.repeat === routine.repeat && q.type === 'side');
      if (!source || used.has(source.id)) {
        routine.legacy = '';
        continue;
      }
      used.add(source.id);
      routine.xp = source.xp;
      routine.stat = source.stat;
    }
    for (const q of data.quests) {
      if (!goal.linked.includes(q.id) || used.has(q.id) || q.type !== 'side' ||
          q.repeat === 'once' || q.id === 'tidy-five-minutes') continue;
      const id = itemId(q.id);
      if (!id) continue;
      let index = goal.routines.length;
      while (goal.routines.some(item => item.id === 'linked-' + index)) index++;
      goal.routines.push(adventureItem({ ...q, id: 'linked-' + index, legacy: id }, goal.stat));
    }
  }
  prepareWeeklyLinks(goal);
  adventure.dietVersion = 1;
  adventure.hierarchy = 2;
  const latest = latestReading(data);
  if (latest && version !== 1) reconcileWeight(data, goal, latest.day);
  return data;
}

function latestReading(data, day = date()) {
  const weights = data.adventures.weights;
  const latest = Object.keys(weights).filter(key => key <= day).sort().at(-1);
  if (latest) return { day: latest, value: weights[latest] };
  const value = data.mainGoals.weight.current;
  return value === null ? null : { day: null, value };
}

// Work in tenths. Equality keeps a short goal visible. The final goal stops the sequence.
function weightProgress(data, goal, day = date()) {
  const { start, step, middle, target } = goal.weight;
  const tenths = value => Math.round(value * 10);
  const end = tenths(target);
  const interval = tenths(step);
  let best = Infinity;
  for (const [key, value] of Object.entries(data.adventures.weights)) {
    if (key <= day) best = Math.min(best, tenths(value));
  }
  if (best === Infinity && data.mainGoals.weight.current !== null) best = tenths(data.mainGoals.weight.current);
  for (const award of data.adventures.awards) {
    if (award.goal !== goal.id || award.target == null || award.measured || award.day > day) continue;
    best = Math.min(best, tenths(award.target) - (award.target === target ? 0 : 1));
  }
  const complete = best <= end;
  const base = start === null ? null : tenths(start);
  const passed = base === null ? 0 : Math.max(0, Math.ceil((base - best) / interval) - 1);
  const next = complete || base === null ? null : Math.max(end, base - (passed + 1) * interval) / 10;
  const mid = middle.find(value => value > target && (start === null || value < start) && tenths(value) <= best);
  const crossed = passed ? Math.max(end, base - passed * interval) / 10 : null;
  return { next, mid, complete, crossed };
}

function reconcileWeight(data, goal, day) {
  if (!day) return;
  const adventure = data.adventures;
  // Replacing a typo today can undo today's automatic badge, never yesterday's.
  adventure.awards = adventure.awards.filter(a => !(a.measured && a.goal === goal.id && a.day === day));
  const progress = weightProgress(data, goal, day);
  const before = weightProgress(data, goal, shiftDay(day, -1));
  const add = (kind, target) => {
    const id = 'diet-' + goal.id + '-' + kind + '-' + Math.round(target * 10);
    if (adventure.awards.some(a => a.goal === goal.id && a.kind === kind && (a.target === target || a.id === id))) return;
    adventure.awards.push({ id, kind, goal: goal.id, stage: '', day, target, measured: true,
      name: (kind === 'goal' ? '長期目標 ' : '短期目標 ') + weightLabel(target) });
  };
  if (progress.complete && !before.complete) add('goal', goal.weight.target);
  else if (!progress.complete && progress.crossed !== null && progress.crossed !== before.crossed) add('stage', progress.crossed);
}
