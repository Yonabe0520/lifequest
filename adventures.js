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

function adventureItem(raw, goalStat) {
  return {
    id: itemId(raw.id),
    name: questText(raw.name),
    desc: questText(raw.desc, 300),
    stat: questText(raw.stat) || goalStat,
    xp: Math.round(boundedNumber(raw.xp, 10, 1, 100)),
    due: storedGoalDate(raw.due),
    priority: boundedNumber(raw.priority, 2, 1, 3),
    ...(raw.repeat === 'daily' || raw.repeat === 'weekly' ? {
      repeat: raw.repeat,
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
  return upgradeHierarchy(data, fresh);
}

function adventurePhase(data, goal) {
  return data.adventures.awards.some(award => award.kind === 'goal' && award.goal === goal.id)
    && goal.stages.every(stage => stageCleared(data, goal, stage))
    && (goal.actions ?? []).every(action => adventureActionDone(data, action)) ? 'keep' : 'growth';
}

function stageCleared(data, goal, stage) {
  const actionsDone = stage.actions.every(action => adventureActionDone(data, action));
  return data.adventures.awards.some(award => award.goal === goal.id && award.kind === 'stage' &&
    ((award.stage === stage.id && (award.imported || actionsDone))
      || (stage.target !== null && award.target != null && award.target <= stage.target && actionsDone)));
}

function adventureActionEntry(data, action) {
  return data.log.find(entry => entry.occurrence === `action:${action.id}`);
}

function adventureActionDone(data, action) {
  return Boolean(adventureActionEntry(data, action));
}

function currentAdventureStage(data, goal) {
  return goal.stages.find(stage => !stageCleared(data, goal, stage));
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

function addAdventureAward(data, goal, stage, day, now) {
  const isStage = Boolean(stage);
  const kind = isStage ? 'stage' : 'goal';
  const id = isStage ? `stage-${goal.id}-${stage.id}` : `goal-${goal.id}`;
  if (data.adventures.awards.some(award => award.id === id)) return;
  const name = isStage ? stage.name : goal.name;
  const award = { id, kind, goal: goal.id, stage: stage?.id ?? '', day, name };
  if (isStage && stage.target !== null) {
    award.target = stage.target;
    award.average = Math.round(weightAverage(data.adventures.weights, day).value * 100) / 100;
  }
  data.adventures.awards.push(award);
  if (goal.kind !== 'weight' || (isStage && stage.target === null)) {
    const reward = { id, name: `${isStage ? '中目標' : '大目標'}クリア · ${name}`, stat: goal.stat, xp: isStage ? 25 : 60 };
    data.log.push(adventureLogEntry(reward, { occurrence: `reward:${id}`, adventureKind: 'reward' }, day, now));
  }
}

function finishAdventureStages(data, goal, day, now, confirmedStage = '') {
  if (adventurePhase(data, goal) !== 'growth') return;
  const average = goal.kind === 'weight' ? weightAverage(data.adventures.weights, day).value : null;
  for (const stage of goal.stages) {
    if (stageCleared(data, goal, stage)) continue;
    const actionsDone = stage.actions.every(action => adventureActionDone(data, action));
    const cleared = stage.target !== null ? average !== null && average <= stage.target && actionsDone
      : stage.actions.length ? actionsDone : stage.id === confirmedStage;
    if (cleared) addAdventureAward(data, goal, stage, day, now);
  }
  const direct = goal.actions ?? [];
  if ((goal.stages.length || direct.length) && !currentAdventureStage(data, goal)
      && direct.every(action => adventureActionDone(data, action))) addAdventureAward(data, goal, null, day, now);
}

function copyAdventureState(data) {
  return {
    ...data, log: [...data.log],
    adventures: { ...data.adventures, awards: [...data.adventures.awards] },
  };
}

function routinePeriod(repeat, day) {
  return repeat === 'weekly' ? tokyoWeek(day) : day;
}

function routineOccurrence(id, repeat, day) {
  return `routine:${id}:${repeat}:${routinePeriod(repeat, day)}`;
}

function activeAdventureRoutines(data, goal) {
  const phase = adventurePhase(data, goal);
  return goal.routines.filter(routine => routine.phase === 'both' || routine.phase === phase);
}

function legacyRoutine(data, routine) {
  return data.quests.find(quest => quest.id === routine.legacy && quest.type === 'side' && quest.repeat === routine.repeat);
}

function routineDetails(data, routine, day) {
  const legacy = legacyRoutine(data, routine);
  const sharedId = legacy?.id ?? (routine.rule === 'scale' ? 'daily-weighing' : routine.id);
  const occurrence = routineOccurrence(sharedId, routine.repeat, day);
  const period = routinePeriod(routine.repeat, day);
  const entry = data.log.find(entry => entry.occurrence === occurrence ||
    ((entry.quest === sharedId || entry.quest === routine.id) && entry.day >= period && entry.day <= day));
  return { occurrence, entry, legacy };
}

function recordedQuestEntry(data, quest, day = tokyoDay()) {
  return data.log.find(entry => entry.quest === quest.id && (
    quest.repeat === 'once' || (entry.day >= routinePeriod(quest.repeat, day) && entry.day <= day)
  ));
}

function squatSetDetails(data, quest, day) {
  if (quest.id !== 'bodyweight-squat' || quest.type !== 'side' || quest.repeat !== 'daily') return null;
  const entries = data.log.filter(entry => entry.quest === quest.id && entry.day === day);
  const last = entries.at(-1);
  return { count: entries.length, last, expected: `${routineOccurrence(quest.id, 'daily', day)}:${last?.id ?? ''}` };
}

function trainingDays(data, day) {
  const start = tokyoWeek(day);
  return new Set(data.log.filter(entry => entry.day >= start && entry.day <= day &&
    (entry.training || ['bodyweight-squat', 'gym-lift'].includes(entry.quest))).map(entry => entry.day)).size;
}

function routineReady(data, routine, day) {
  if (routine.rule === 'scale') return Object.hasOwn(data.adventures.weights, day);
  if (routine.rule === 'strength') return trainingDays(data, day) >= 3;
  if (routine.rule === 'average') return weightAverage(data.adventures.weights, day).value !== null;
  return true;
}

function completedDailyCount(data, day) {
  const oldDaily = new Set(data.quests.filter(q => q.type === 'side' && q.repeat === 'daily').map(q => q.id));
  const completed = new Set(data.log.filter(entry => entry.day === day && entry.type !== 'main' &&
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

function completeAdventureItem(data, goalId, id, day, now, expected = '') {
  const goal = data.adventures.goals.find(item => item.id === goalId);
  if (!goal) return false;
  const routine = activeAdventureRoutines(data, goal).find(item => item.id === id);
  if (routine) {
    const details = routineDetails(data, routine, day);
    if (details.entry || (expected && expected !== details.occurrence) || !routineReady(data, routine, day)) return false;
    const entry = adventureLogEntry(details.legacy ?? routine, {
      quest: details.legacy?.id ?? routine.id, occurrence: details.occurrence,
      adventureKind: 'routine', period: routine.repeat, goal: goal.id,
      training: routine.rule === 'training',
    }, day, now);
    data.log.push(entry);
    awardDailyBonus(data, day, now, entry.stat);
    return true;
  }
  if (adventurePhase(data, goal) !== 'growth') return false;
  const stage = goal.stages.find(item => item.id === id || item.actions.some(action => action.id === id));
  if (stage && stageCleared(data, goal, stage)) return false;
  const action = (stage?.actions ?? goal.actions ?? []).find(item => item.id === id);
  if (action && !adventureActionDone(data, action)) {
    data.log.push(adventureLogEntry(action, {
      occurrence: `action:${action.id}`, adventureKind: 'action', goal: goal.id, stage: stage?.id ?? '',
    }, day, now));
  } else if (!stage || stage.id !== id || stage.actions.length || stage.target !== null) return false;
  finishAdventureStages(data, goal, day, now, id);
  return true;
}

function saveAdventureWeight(data, value, day, now) {
  data.adventures = { ...data.adventures, weights: { ...data.adventures.weights, [day]: value } };
  data.adventures.goals = data.adventures.goals.map(goal => {
    if (!goal.weight || goal.weight.start !== null || value <= goal.weight.target) return goal;
    const weight = { ...goal.weight, start: value };
    const cleared = goal.stages.filter(stage => stageCleared(data, goal, stage)).map(stage => stage.id);
    return { ...goal, weight, stages: makeWeightStages(weight, goal.stages, cleared) };
  });
  for (const goal of data.adventures.goals.filter(item => item.kind === 'weight')) {
    const weighing = activeAdventureRoutines(data, goal).filter(routine => routine.rule === 'scale');
    for (const routine of weighing) completeAdventureItem(data, goal.id, routine.id, day, now);
    finishAdventureStages(data, goal, day, now);
  }
}
