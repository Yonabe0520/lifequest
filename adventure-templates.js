'use strict';

const cleaningStages = [
  ['リビングの掃除完了', '燃えるゴミをまとめる', '床にある物を片づける', 'ルンバを動かす', 'テーブルを拭く'],
  ['キッチンの掃除完了', 'シンクを空ける', '作業台を拭く'],
  ['デスクの整理完了', '机の上の物を戻す', '机を拭く'],
  ['トイレの掃除完了', '便器を掃除する', '床を拭く'],
  ['寝室の掃除完了', '床の物を片づける', '寝具を整える'],
];

function makeAdventureId() {
  return `q-${uid()}`;
}

function makeAdventureItem(fields, stat) {
  return adventureItem({ id: makeAdventureId(), ...fields }, stat);
}

function makeWeightStages(config, existing = [], cleared = []) {
  const start = Math.round(config.start * 10);
  const end = Math.round(config.target * 10);
  const step = Math.round(config.step * 10);
  const targets = [];
  for (let value = start - step; value > end; value -= step) targets.push(value / 10);
  targets.push(end / 10);
  const retained = existing.filter(stage => cleared.includes(stage.id));
  const open = targets.filter(target => !retained.some(stage => stage.target === target));
  return [...retained, ...open.map((target, index) => existing.find(stage => stage.target === target) || {
    id: makeAdventureId(), name: `Stage ${retained.length + index + 1} · ${target} kg到達`,
    target, due: null, priority: 2, actions: [],
  }), ...existing.filter(stage => stage.target === null && !cleared.includes(stage.id))];
}

function createAdventureTemplate(data, template) {
  const cleaning = template === 'cleaning';
  const stats = [...data.stats];
  const defaults = seed().stats;
  const pick = (preferred, legacy) => {
    const current = stats.find(item => item.id === preferred || item.id === legacy);
    if (current) return current.id;
    stats.push(defaults.find(item => item.id === preferred));
    return preferred;
  };
  const stat = cleaning ? pick('life', 'life') : pick('exercise', 'strength');
  const goal = {
    id: makeAdventureId(), name: cleaning ? '快適な住環境を手に入れる' : '理想の体を手に入れる',
    kind: cleaning ? 'general' : 'weight', template: cleaning ? 'cleaning' : '', stat, due: null,
    weight: cleaning ? null : { start: 77, target: 65, step: 2, calories: null, walkMinutes: 20 },
    stages: [], routines: [],
  };
  const routine = (name, repeat, phase, statId, options = {}) =>
    makeAdventureItem({ name, repeat, phase, stat: statId, ...options }, statId);
  if (cleaning) {
    goal.stages = cleaningStages.map(([name, ...actions]) => ({
      id: makeAdventureId(), name, due: null, priority: 2, target: null,
      actions: actions.map(action => makeAdventureItem({ name: action }, stat)),
    }));
    goal.routines = [
      ...['ルンバを動かす', '食器を洗う', 'デスクの上を片づける'].map(name => routine(name, 'daily', 'keep', stat)),
      ...['トイレを掃除する', '洗面台を掃除する', 'シーツを交換する', 'キッチンを念入りに掃除する']
        .map(name => routine(name, 'weekly', 'keep', stat)),
    ];
  } else {
    const food = pick('food', 'health');
    const sleep = pick('sleep', 'rest');
    goal.stages = makeWeightStages(goal.weight);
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
  }
  return { goal, stats };
}

function adventureRoutineDescription(goal, routine) {
  if (routine.rule === 'walking') return `設定した運動時間 ${goal.weight?.walkMinutes ?? 20} 分が目安です。`;
  if (routine.rule === 'calories') {
    const calories = goal.weight?.calories;
    return calories ? `自分で設定した目安 ${calories} kcal と、記録を確認します。` : '食事記録で摂取カロリーを確認します。';
  }
  return routine.desc;
}
