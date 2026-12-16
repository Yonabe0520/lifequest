'use strict';

const adventurePhases = { growth: '攻略・成長', keep: '維持', both: '攻略・維持' };
const tokyoCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
});

function tokyoDay(now = new Date()) {
  const parts = Object.fromEntries(tokyoCalendar.formatToParts(now).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function shiftDay(day, days) {
  return new Date(Date.parse(day) + days * 86400000).toISOString().slice(0, 10);
}

function tokyoWeek(day = tokyoDay()) {
  return shiftDay(day, -(new Date(day).getUTCDay() + 6) % 7);
}

function questText(value, max = 100) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function boundedNumber(value, fallback, min, max) {
  return Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}

function itemId(value) {
  return typeof value === 'string' && /^[a-z\d-]{1,90}$/i.test(value) ? value : '';
}

const taskXpLimit = 10000;

function validTaskXp(value) {
  return Number.isInteger(value) && Math.abs(value) <= taskXpLimit;
}

function signedXp(value) {
  return (value > 0 ? '+' : '') + value + ' XP';
}

function adventureItem(raw, goalStat) {
  const oldSquat = raw.setMode == null && raw.legacy === 'bodyweight-squat';
  const tenReps = oldSquat && raw.name === '自重スクワット10回';
  return {
    id: itemId(raw.id),
    name: questText(raw.name),
    desc: questText(raw.desc, 300),
    stat: questText(raw.stat) || goalStat,
    xp: validTaskXp(raw.xp) ? raw.xp : 10,
    due: storedGoalDate(raw.due),
    priority: boundedNumber(raw.priority, 2, 1, 3),
    ...(raw.repeat === 'daily' || raw.repeat === 'weekly' ? {
      repeat: raw.repeat,
      weekly: raw.repeat === 'weekly' ? normalizeWeekly(raw.weekly) : null,
      setMode: raw.setMode === true || oldSquat,
      setSize: Number.isSafeInteger(raw.setSize) && raw.setSize >= 1 && raw.setSize <= 1000000
        ? raw.setSize : tenReps ? 10 : 1,
      setUnit: tenReps ? '回' : questText(raw.setUnit, 8),
      phase: Object.hasOwn(adventurePhases, raw.phase) ? raw.phase : 'both',
      rule: ['scale', 'strength', 'average', 'walking', 'calories', 'training'].includes(raw.rule) ? raw.rule : '',
      legacy: itemId(raw.legacy),
      ...(raw.rule === 'walking' ? { walkMinutes: boundedNumber(raw.walkMinutes, null, 1, 720) } : {}),
    } : {}),
  };
}

function uniqueRecords(items, normalize) {
  const seen = new Set();
  return (Array.isArray(items) ? items : []).filter(item => item && typeof item === 'object')
    .map(normalize).filter(item => item.id && item.name && !seen.has(item.id) && seen.add(item.id));
}

function normalizeAdventures(data, fresh = false) {
  const saved = data.adventures ?? {};
  const goals = uniqueRecords(saved.goals, raw => {
    const stat = questText(raw.stat);
    const config = raw.weight ?? {};
    const start = config.start === null ? null : storedWeight(config.start) ?? 78;
    const target = storedWeight(config.target) ?? 65;
    return {
      id: itemId(raw.id), name: questText(raw.name), stat, long: questText(raw.long),
      actions: uniqueRecords(raw.actions, item => adventureItem(item, stat)),
      checkpoints: normalizeCheckpoints(raw.checkpoints),
      linked: Array.isArray(raw.linked) ? [...new Set(raw.linked.filter(id => typeof id === 'string'))] : [],
      kind: raw.kind === 'weight' ? 'weight' : 'general',
      template: raw.template === 'cleaning' ? 'cleaning' : '',
      due: storedGoalDate(raw.due),
      stages: uniqueRecords(raw.stages, stage => ({
        id: itemId(stage.id), name: questText(stage.name), due: storedGoalDate(stage.due),
        priority: boundedNumber(stage.priority, 2, 1, 3),
        target: storedWeight(stage.target), custom: stage.custom === true,
        checkpoints: normalizeCheckpoints(stage.checkpoints),
        actions: uniqueRecords(stage.actions, action => adventureItem(action, stat)),
      })),
      routines: uniqueRecords(raw.routines, routine => adventureItem(routine, stat))
        .filter(routine => routine.repeat),
      weight: raw.kind === 'weight' ? {
        start: start !== null && start > target ? start : null, target,
        step: storedWeight(config.step, 0.1) ?? 0.5,
        middle: weightTargets(config.middle ?? [75, 70]),
        excluded: weightTargets(config.excluded),
        calories: boundedNumber(config.calories, null, 500, 10000),
        walkMinutes: boundedNumber(config.walkMinutes, 20, 1, 720),
      } : null,
    };
  });
  const legacyWeights = Object.fromEntries((data.mainGoals?.weight?.checkpoints ?? [])
    .map(record => [record.end.day, record.end.weight]));
  const weights = Object.fromEntries(Object.entries({ ...legacyWeights, ...saved.weights }).filter(([day, value]) =>
    storedGoalDate(day) && storedWeight(value) !== null));
  const awards = uniqueRecords(saved.awards, award => ({
    id: typeof award.id === 'string' && /^[a-z0-9-]{1,250}$/i.test(award.id) ? award.id : '', name: questText(award.name), goal: itemId(award.goal),
    stage: itemId(award.stage), day: storedGoalDate(award.day),
    kind: award.kind === 'goal' ? 'goal' : 'stage',
    ...(storedWeight(award.target) !== null ? { target: award.target } : {}),
    ...(award.measured === true ? { measured: true } : {}),
    ...(award.imported === true ? { imported: true } : {}),
    ...(boundedNumber(award.average, null, 1, 999.9) !== null ? { average: award.average } : {}),
  }));
  data.adventures = { goals, weights, awards, hierarchy: saved.hierarchy, title: questText(saved.title, 30) };
  const occurrences = new Set();
  data.log = data.log.filter(entry => {
    if (typeof entry.occurrence !== 'string') return true;
    if (occurrences.has(entry.occurrence)) return false;
    occurrences.add(entry.occurrence);
    return true;
  });
  return prepareDiet(data, fresh, saved.dietVersion);
}

function adventureLogEntry(item, detail, day, now) {
  return {
    id: `adventure-${uid()}`,
    quest: detail.quest ?? item.id, name: item.name, stat: item.stat, xp: item.xp,
    day, time: now, type: 'side', ...detail,
  };
}

function weightAverage(weights, day) {
  const values = Array.from({ length: 7 }, (_, index) => weights[shiftDay(day, -index)])
    .filter(value => value !== undefined);
  return {
    days: values.length,
    value: values.length === 7 ? values.reduce((total, value) => total + Math.round(value * 10), 0) / 70 : null,
  };
}

function copyAdventureState(data) {
  return {
    ...data, log: [...data.log],
    adventures: { ...data.adventures, goals: data.adventures.goals.map(goal => ({ ...goal })), awards: [...data.adventures.awards] },
  };
}

function routinePeriod(repeat, day) {
  return repeat === 'weekly' ? tokyoWeek(day) : day;
}

function routineOccurrence(id, repeat, day) {
  return `routine:${id}:${repeat}:${routinePeriod(repeat, day)}`;
}

function routineDetails(data, routine, day) {
  const sharedId = routine.legacy || (routine.rule === 'scale' ? 'daily-weighing' : routine.id);
  const occurrence = routineOccurrence(sharedId, routine.repeat, day);
  const period = routinePeriod(routine.repeat, day);
  const entries = data.log.filter(entry => (entry.quest === sharedId || entry.quest === routine.id)
    && entry.day >= period && entry.day <= day);
  const entry = entries.at(-1);
  if (!routine.setMode) return { occurrence, entry, sets: null };
  // Keep earlier checks in history without converting them to a newly configured quantity.
  const recorded = entries.filter(record => record.setSize != null || record.occurrence?.includes?.(':set:')
    || (routine.legacy === 'bodyweight-squat' && record.setMode == null));
  const last = recorded.at(-1);
  const unit = routine.setUnit;
  const quantity = recorded.reduce((total, record) => {
    if (record.setUnit != null && record.setUnit !== unit) return null;
    const size = Number.isSafeInteger(record.setSize) && record.setSize > 0 ? record.setSize
      : record.quest === 'bodyweight-squat' && record.name === '自重スクワット10回' ? 10 : routine.setSize;
    return total === null ? null : total + size;
  }, 0);
  const sets = {
    count: recorded.length, last, xp: sum(recorded), unit, size: routine.setSize, quantity,
    period: routine.repeat === 'weekly' ? '今週' : '今日',
    expected: occurrence + ':set:' + (last?.id ?? ''),
  };
  return { occurrence, entry, sets };
}

function routineReady(data, routine, day) {
  if (routine.rule === 'scale') return Object.hasOwn(data.adventures.weights, day);
  if (routine.weekly) return weeklyProgress(data, dietGoal(data), routine.weekly, day).met;
  if (routine.rule === 'average') return weightAverage(data.adventures.weights, day).value !== null;
  return true;
}

function completedDailyCount(data, day) {
  const oldDaily = new Set(data.quests.filter(q => q.type === 'side' && q.repeat === 'daily').map(q => q.id));
  const completed = new Set(data.log.filter(entry => entry.day === day && entry.xp >= 0 && entry.type !== 'main' &&
    ((entry.period ?? (oldDaily.has(entry.quest) ? 'daily' : '')) === 'daily')).map(entry => entry.quest));
  return completed.size;
}

function awardDailyBonus(data, day, now, fallbackStat) {
  const occurrence = `bonus:${day}`;
  if (data.log.some(entry => entry.occurrence === occurrence) || completedDailyCount(data, day) < 3) return;
  const stat = data.stats.some(item => item.id === fallbackStat) ? fallbackStat : data.stats[0]?.id;
  if (!stat) return;
  data.log.push(adventureLogEntry({ id: 'daily-bonus', name: 'デイリー3件達成ボーナス', stat, xp: 5 },
    { occurrence, adventureKind: 'reward', playerOnly: true }, day, now));
}

function completeAdventureItem(data, goal, routine, day, now, expected = '') {
  const details = routineDetails(data, routine, day);
  const sets = details.sets;
  if (routine.weekly) {
    if (details.entry || expected !== 'claim:' + details.occurrence) return false;
  } else if (sets ? expected !== sets.expected : details.entry || (expected && expected !== details.occurrence)) {
    return false;
  }
  if (!routineReady(data, routine, day)) return false;
  const entry = adventureLogEntry(routine, {
    name: adventureTaskName(goal, routine),
    quest: routine.legacy || routine.id, occurrence: details.occurrence,
    adventureKind: 'routine', period: routine.repeat, goal: goal.id,
    ...(routine.weekly ? { weeklyClaim: true } : {}), setMode: routine.setMode,
  }, day, now);
  if (sets) {
    entry.occurrence += `:set:${entry.id}`;
    entry.setSize = routine.setSize;
    entry.setUnit = routine.setUnit;
  }
  data.log.push(entry);
  if (entry.xp >= 0) awardDailyBonus(data, day, now, entry.stat);
  return true;
}

function saveAdventureWeight(data, value, day, now) {
  data.adventures = { ...data.adventures, weights: { ...data.adventures.weights, [day]: value } };
  const goal = dietGoal(data);
  if (goal.weight.start === null && value > goal.weight.target) {
    goal.weight = { ...goal.weight, start: value };
  }
  for (const routine of goal.routines.filter(item => item.rule === 'scale')) {
    const { entry, sets } = routineDetails(data, routine, day);
    if (!entry) completeAdventureItem(data, goal, routine, day, now, sets?.expected);
  }
  reconcileWeight(data, goal, day);
}
