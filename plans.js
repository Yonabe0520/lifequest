'use strict';

function planText(value) {
  return typeof value === 'string' ? value.trim().slice(0, 80) : '';
}

function normalizePlans(data) {
  const saved = data.plans ?? {};
  const items = Array.isArray(saved.items) ? saved.items : [];
  const plan = (id, source, linked) => ({
    id,
    title: planText(source?.title),
    tiers: Object.fromEntries(['final','middle','short'].map(key => {
      const tier = source?.tiers?.[key];
      return [key, {
        text: planText(tier?.text),
        due: storedGoalDate(tier?.due),
        done: tier?.done === true,
      }];
    })),
    quests: Array.isArray(source?.quests)
      ? [...new Set(source.quests.filter(id => typeof id === 'string'))] : linked,
  });
  const defaults = [
    plan('weight', items.find(item => item?.id === 'weight'), data.quests
      .filter(q => q.type === 'side' && weightTrack(q.stat)).map(q => q.id)),
  ];
  const oldRoom = items.find(item => item?.id === 'room');
  if (oldRoom) defaults.push(plan('room', oldRoom, []));
  const ids = new Set(defaults.map(item => item.id));
  for (const item of items) {
    if (typeof item?.id === 'string' && /^custom-[a-z0-9]+$/.test(item.id)
        && !ids.has(item.id) && planText(item.title)) {
      defaults.push(plan(item.id, item, []));
      ids.add(item.id);
    }
  }
  data.plans = { items: defaults, selected: ids.has(saved.selected) ? saved.selected : 'weight' };
  return data;
}
