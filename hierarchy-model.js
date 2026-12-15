'use strict';

function weightTargets(values) {
  return [...new Set((Array.isArray(values) ? values : []).map(value => storedWeight(value)).filter(value => value !== null))]
    .sort((a, b) => b - a);
}

function middleWeightTargets(config) {
  return weightTargets([...(config.middle ?? []), config.target])
    .filter(target => target >= config.target && (config.start === null || target < config.start));
}

function makeWeightStages(config, existing = [], cleared = []) {
  const start = config.start === null ? null : Math.round(config.start * 10);
  const end = Math.round(config.target * 10);
  const step = Math.max(1, Math.round(config.step * 10));
  const automatic = [];
  for (let value = start === null ? end : start - step; value > end && automatic.length < 1000; value -= step) automatic.push(value / 10);
  const protectedTargets = middleWeightTargets(config);
  const targets = weightTargets([
    ...automatic.filter(target => !config.excluded?.includes(target)), ...protectedTargets,
    ...existing.filter(stage => stage.custom || stage.actions.length || cleared.includes(stage.id)).map(stage => stage.target),
  ]);
  const steps = targets.filter(target => ((config.start === null || target < config.start) && target >= config.target) ||
    existing.some(stage => stage.target === target && cleared.includes(stage.id)));
  return [...steps.map(target => existing.find(stage => stage.target === target) ?? {
    id: `weight-${Math.round(target * 10)}`, name: `${target.toFixed(1)} kgに到達する`,
    target, due: null, priority: 2, actions: [], checkpoints: [], custom: false,
  }), ...existing.filter(stage => stage.target === null)];
}

function nextMiddleWeight(data, goal) {
  return middleWeightTargets(goal.weight).find(target =>
    goal.stages.some(stage => stage.target === target && !stageCleared(data, goal, stage))) ?? null;
}

function normalizeCheckpoints(records) {
  return uniqueRecords(records, item => ({
    id: itemId(item.id), name: questText(item.name), done: item.done === true,
  }));
}

function goalCheckpoints(goal, stage) {
  return stage ? stage.checkpoints : goal.checkpoints;
}

function withHierarchyIds(goal, id) {
  return {
    ...goal, id, actions: [], checkpoints: [],
    stages: goal.stages.map((stage, index) => ({
      ...stage, id: stage.target === null ? `${id}-stage-${index}` : stage.id,
      actions: stage.actions.map((item, itemIndex) => ({ ...item, id: `${id}-action-${index}-${itemIndex}` })),
      checkpoints: [],
    })),
    routines: goal.routines.map((item, index) => ({ ...item, id: `${id}-routine-${index}` })),
  };
}

function upgradeHierarchy(data, fresh) {
  const adventure = data.adventures;
  if (adventure.hierarchy === 2) return data;
  const legacyWeight = data.mainGoals.weight;
  const legacyRoom = data.mainGoals.room;
  const install = (kind, id) => {
    const result = createAdventureTemplate(data, kind);
    data.stats = result.stats;
    const goal = withHierarchyIds(result.goal, id);
    const plan = data.plans.items.find(item => item.id === (kind === 'weight' ? 'weight' : 'room'));
    goal.linked = plan?.quests ?? [];
    goal.long = plan?.tiers.final.text || goal.long;
    goal.name = plan?.title || goal.name;
    goal.due = plan?.tiers.final.due ?? null;
    adventure.goals.push(goal);
    return goal;
  };

  if (!adventure.goals.some(goal => goal.template === 'cleaning')) {
    const room = install('cleaning', 'living-environment');
    room.checkpoints = !fresh && legacyRoom.next ? [{ id: 'former-room-next', name: legacyRoom.next, done: false }] : [];
    if (!fresh) {
      const names = ['リビング', 'キッチン', 'デスク', 'トイレ', '寝室'];
      const day = legacyRoom.cleared ?? (legacyRoom.checkedAt ? date(new Date(legacyRoom.checkedAt)) : null);
      room.stages.forEach((stage, index) => {
        if (legacyRoom.cleared || legacyRoom.areas.includes(names[index])) {
          adventure.awards.push({ id: `stage-${room.id}-${stage.id}`, goal: room.id, stage: stage.id,
            kind: 'stage', name: stage.name, day, imported: true });
        }
      });
      if (legacyRoom.cleared) adventure.awards.push({
        id: `goal-${room.id}`, goal: room.id, stage: '', kind: 'goal', name: room.name, day, imported: true,
      });
    }
  }
  if (!adventure.goals.some(goal => goal.kind === 'weight')) {
    const diet = install('weight', 'body-weight');
    if (!fresh) {
      const final = data.plans.items.find(item => item.id === 'weight')?.tiers.final.text;
      const match = /^(?:体重\s*)?(\d+(?:\.\d)?)\s*(?:kg|キロ)(?:\s*(?:に到達する|達成))?$/i.exec(final ?? '');
      const captured = match ? storedWeight(Number(match[1])) : null;
      const target = captured !== null && captured < legacyWeight.target ? captured : legacyWeight.target;
      const recorded = legacyWeight.checkpoints[0]?.start?.weight ?? legacyWeight.start?.weight ?? legacyWeight.current;
      diet.weight = {
        ...diet.weight, start: recorded > target ? recorded : null, target,
        middle: legacyWeight.target > target ? [legacyWeight.target] : [], excluded: [],
      };
      diet.stages = makeWeightStages(diet.weight, legacyWeight.next === null ? [] : [{
        id: `weight-${Math.round(legacyWeight.next * 10)}`, name: `${legacyWeight.next.toFixed(1)} kgに到達する`,
        target: legacyWeight.next, custom: true, actions: [], checkpoints: [], due: null, priority: 2,
      }]);

    }
  }
  for (const goal of adventure.goals) {
    const sourceId = goal.kind === 'weight' ? 'weight' : goal.template === 'cleaning' ? 'room' : '';
    if (sourceId && !goal.linked.length) goal.linked = data.plans.items.find(item => item.id === sourceId)?.quests ?? [];
    if (!goal.weight) continue;
    const previous = goal.stages;
    const existingAwards = adventure.awards.filter(award => award.goal === goal.id);
    const completed = existingAwards.map(award => award.stage);
    for (const award of existingAwards) {
      const target = previous.find(stage => stage.id === award.stage)?.target;
      if (target != null) award.target = target;
    }
    goal.weight.step = 0.5;
    goal.stages = makeWeightStages(goal.weight, previous, completed);
  }
  const migratedCustom = new Set(adventure.goals.map(goal => goal.id));
  for (const plan of data.plans.items.filter(item => item.id.startsWith('custom-') && !migratedCustom.has(item.id))) {
    const named = plan.tiers.final.text || plan.title;
    const stage = plan.tiers.middle.text ? {
      id: `${plan.id}-middle`, name: plan.tiers.middle.text, due: plan.tiers.middle.due,
      priority: 2, target: null, custom: false, actions: [], checkpoints: [],
    } : null;
    const goal = { id: plan.id, name: plan.title, long: named, stat: data.stats[0]?.id ?? '',
      kind: 'general', template: '', due: plan.tiers.final.due, weight: null, linked: plan.quests,
      actions: [], routines: [], stages: stage ? [stage] : [],
      checkpoints: plan.tiers.short.text ? [{ id: `${plan.id}-short`, name: plan.tiers.short.text, done: plan.tiers.short.done }] : [],
    };
    adventure.goals.push(goal);
    if (stage && (plan.tiers.middle.done || plan.tiers.final.done)) adventure.awards.push({
      id: `stage-${goal.id}-${stage.id}`, goal: goal.id, stage: stage.id, kind: 'stage', name: stage.name, day: null, imported: true,
    });
    if (plan.tiers.final.done) adventure.awards.push({
      id: `goal-${goal.id}`, goal: goal.id, stage: '', kind: 'goal', name: goal.name, day: null, imported: true,
    });
  }
  adventure.hierarchy = 2;
  return data;
}
