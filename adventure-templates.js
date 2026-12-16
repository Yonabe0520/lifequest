'use strict';

function makeAdventureId() {
  return `q-${uid()}`;
}

function makeAdventureItem(fields, stat) {
  return adventureItem({ id: makeAdventureId(), ...fields }, stat);
}

function createDiet(data) {
  const stats = [...data.stats];
  const defaults = seed().stats;
  const pick = (preferred, legacy) => {
    const current = stats.find(item => item.id === preferred || item.id === legacy);
    if (current) return current.id;
    stats.push(defaults.find(item => item.id === preferred));
    return preferred;
  };
  const stat = pick('exercise', 'strength');
  const goal = {
    id: 'body-weight', name: 'ダイエット', long: '', kind: 'weight', template: '', stat, due: null,
    weight: { start: 78, target: 65, step: 0.5, middle: [75, 70], excluded: [], calories: null, walkMinutes: 20 },
    stages: [], routines: [], actions: [], checkpoints: [], linked: [],
  };
  const routine = (name, repeat, phase, statId, options = {}) =>
    makeAdventureItem({ name, repeat, phase, stat: statId, ...options }, statId);
  const food = pick('food', 'health');
  const sleep = pick('sleep', 'rest');
  goal.routines = [
    routine('朝の体重を測定する', 'daily', 'both', stat, { rule: 'scale', xp: 5 }),
    routine('あすけんに食事を記録する', 'daily', 'both', food, { legacy: 'food-log' }),
    routine('プロテインを飲む', 'daily', 'both', food, { legacy: 'morning-protein' }),
    routine('ウォーキングをする', 'daily', 'both', stat, { rule: 'walking' }),
    routine('摂取カロリーを確認する', 'daily', 'both', food, { rule: 'calories', xp: 5 }),
    routine('十分な睡眠時間を確保する', 'daily', 'both', sleep, { legacy: 'sleep-seven-hours', xp: 20 }),
    routine('筋トレを記録する', 'daily', 'both', stat, { rule: 'training', xp: 10 }),
    routine('筋トレを週3回実施する', 'weekly', 'both', stat, { rule: 'strength', xp: 5 }),
    routine('週間平均体重を確認する', 'weekly', 'both', stat, { rule: 'average', xp: 5 }),
    routine('翌週の食事・運動計画を立てる', 'weekly', 'both', food, { xp: 5 }),
  ];
  return { goal, stats };
}

function walkingMinutes(goal, routine) {
  return routine.walkMinutes ?? goal.weight?.walkMinutes ?? 20;
}

function adventureTaskName(goal, item) {
  return item.rule === 'walking' && item.name === 'ウォーキングをする'
    ? `${walkingMinutes(goal, item)}分ウォーキングする` : item.name;
}
