'use strict';

const adventurePriorities = [[1, '高'], [2, '標準'], [3, '低']];
const adventureRepeats = [['daily', '毎日'], ['weekly', '毎週']];

function adventureOptions(options, selected) {
  return options.map(([value, name]) =>
    `<option value="${E(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${E(name)}</option>`).join('');
}

function adventureField(id, label, value, options = '') {
  return `<div class="field"><label for="adv-${id}">${label}</label>
    <input id="adv-${id}" name="${id}" value="${E(value)}" ${options}></div>`;
}

function adventureSelect(id, label, options, selected) {
  return `<div class="field"><label for="adv-${id}">${label}</label>
    <select id="adv-${id}" name="${id}">${adventureOptions(options, selected)}</select></div>`;
}

function findAdventure(id) {
  return state.adventures.goals.find(goal => goal.id === id);
}

function chooseAdventureTemplate() {
  openSheet('大目標を追加', `
    <div class="adventure-stack">
      <button class="btn primary wide" data-action="adventure-template" data-id="cleaning">掃除のテンプレート</button>
      <button class="btn wide" data-action="adventure-template" data-id="weight">ダイエットのテンプレート</button>
      <button class="btn wide" data-action="adventure-goal-edit">自由に作成</button>
    </div>`);
}

function openAdventureGoalEditor(id) {
  const goal = findAdventure(id);
  if (!state.stats.length) {
    statEditor();
    toast('先に分野別ステータスを追加してください。', false);
    return;
  }
  const weight = goal?.weight;
  openSheet(goal ? '大目標を編集' : '大目標を作成', `
    <form id="adventure-goal-form" data-goal="${E(id)}" class="goal-form">
      ${adventureField('name', '大目標の名前', goal?.name, 'required maxlength="100"')}
      ${adventureField('long', '長期目標（任意）', goal?.long, 'maxlength="100"')}
      ${adventureField('due', '期限（任意）', goal?.due, 'type="date"')}
      ${adventureSelect('stat', '報酬の分野', state.stats.map(item => [item.id, item.name]), goal?.stat)}
      ${weight ? `<div class="grid2">
        ${adventureField('start', '開始体重（kg）', weight.start, 'type="number" inputmode="decimal" min="1" max="999.9" step="0.1"')}
        ${adventureField('target', '目標体重（kg）', weight.target, 'type="number" inputmode="decimal" min="1" max="999.9" step="0.1" required')}
        ${adventureField('step', '中目標の間隔（kg）', weight.step, 'type="number" inputmode="decimal" min="0.1" max="999.9" step="0.1" required')}
        ${adventureField('minutes', '運動時間の目安（分）', weight.walkMinutes, 'type="number" min="1" max="720" required')}
        </div>${adventureField('middle', '中期目標（kg、カンマ区切り）', weight.middle.join(', '), 'placeholder="例：75, 70"')}
        ${adventureField('calories', '摂取カロリーの目安（任意、kcal）', weight.calories, 'type="number" min="500" max="10000"')}` : ''}
      <details class="weight-section"><summary>既存のサブクエストを関連付ける</summary>
        ${state.quests.filter(item => item.type === 'side').map(item => `<label class="goal-choice">
          <input type="checkbox" name="linked" value="${E(item.id)}" ${goal?.linked?.includes(item.id) ? 'checked' : ''}>${E(item.name)}</label>`).join('')}
      </details>
      <button class="btn primary wide" type="submit">大目標を保存</button>
    </form>`);
}

function openAdventureStageEditor(goalId, id) {
  const goal = findAdventure(goalId);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === id);
  const protectedStep = stage?.target != null && (stageCleared(state, goal, stage) || middleWeightTargets(goal.weight).includes(stage.target));
  openSheet(stage ? '中目標を編集' : '中目標を追加', `
    <form id="adventure-stage-form" data-goal="${goal.id}" data-item="${E(id)}" class="goal-form">
      ${adventureField('name', '中目標の名前', stage?.name, 'required maxlength="100"')}
      ${adventureField('due', '期限（任意）', stage?.due, 'type="date"')}
      ${adventureSelect('priority', '優先度', adventurePriorities, stage?.priority ?? 2)}
      ${goal.weight && !protectedStep
        ? adventureField('target', '体重の短期目標（kg、任意）', stage?.target, 'type="number" min="1" max="999.9" step="0.1" inputmode="decimal"')
        : stage?.target != null ? `<p class="muted">体重の条件 ${stage.target} kg（中期・最終目標は大目標の設定から変更）</p>` : ''}
      <button class="btn primary wide" type="submit">中目標を保存</button>
    </form>`);
}

function openAdventureItemEditor(goalId, stageId, id, direct = false) {
  const goal = findAdventure(goalId);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === stageId);
  const item = (stage?.actions ?? (direct ? goal.actions : goal.routines)).find(item => item.id === id);
  const walking = item?.rule === 'walking';
  const defaultMinutes = goal.weight?.walkMinutes ?? 20;
  openSheet(item ? `${adventureTaskName(goal, item)} · 編集` : stage || direct ? 'アクションを追加' : 'ルーティンを追加', `
    <form id="adventure-item-form" data-goal="${goal.id}" data-stage="${E(stageId)}" data-direct="${direct}" data-item="${E(id)}" class="goal-form">
      ${adventureField('name', 'クエスト名', item?.name, 'required maxlength="100"')}
      ${walking ? `${adventureField('minutes', 'ウォーキング時間（分）', item.walkMinutes,
        `type="number" min="1" max="720" inputmode="numeric" placeholder="${defaultMinutes}" aria-describedby="adv-minutes-help"`)}
        <p id="adv-minutes-help" class="muted">空欄の場合は大目標の設定（${defaultMinutes}分）を使います。</p>` : ''}
      ${adventureField('desc', '説明（任意）', item?.desc, 'maxlength="300"')}
      ${adventureSelect('stat', 'XPの分野', state.stats.map(item => [item.id, item.name]), item?.stat ?? goal.stat)}
      ${adventureField('xp', 'XP', item?.xp ?? 10, 'type="number" min="1" max="100" required')}
      ${adventureSelect('priority', '優先度', adventurePriorities, item?.priority ?? 2)}
      ${stage || direct ? adventureField('due', '期限（任意）', item?.due, 'type="date"')
        : adventureSelect('repeat', '周期', adventureRepeats, item?.repeat)
          + adventureSelect('phase', '発生するフェーズ', Object.entries(adventurePhases), item?.phase ?? 'both')}
      ${item?.legacy ? '<p class="muted">従来の同じクエストと達成・XPを共有します。共有中の配点はクエスト一覧で編集できます。</p>' : ''}
      <button class="btn primary wide" type="submit">クエストを保存</button>
    </form>`);
}

function openAdventureBulk(goalId, stageId) {
  const goal = findAdventure(goalId);
  if (!goal?.stages.some(stage => stage.id === stageId)) return;
  openSheet('アクションを一括追加', `
    <form id="adventure-bulk-form" data-goal="${goalId}" data-stage="${stageId}" class="goal-form">
      <div class="field"><label for="adventure-bulk">1行に1件ずつ入力</label>
        <textarea id="adventure-bulk" name="actions" rows="6" required maxlength="12000"
          placeholder="床にある物を片づける&#10;テーブルを拭く"></textarea></div>
      <button class="btn primary wide" type="submit">まとめて追加</button>
    </form>`);
}

function saveAdventureDefinition(goal, stats = state.stats, reconcile = true) {
  const next = copyAdventureState(state);
  const existing = next.adventures.goals.some(item => item.id === goal.id);
  next.stats = stats;
  next.adventures.goals = existing ? next.adventures.goals.map(item => item.id === goal.id ? goal : item)
    : [...next.adventures.goals, goal];
  if (reconcile) finishAdventureStages(next, goal, date(), Date.now());
  if (!save(next)) return;
  state = next;
  if (hierarchyGoal !== goal.id || !['goal','stage','maintenance'].includes(page)) openAdventureDetail(goal.id);
  else {
    closeSheet();
    render();
  }
}

function saveAdventureEditor(form) {
  const data = new FormData(form);
  const goal = findAdventure(form.dataset.goal);
  const name = questText(data.get('name'));
  const day = storedGoalDate(data.get('due'));
  const itemId = form.dataset.item;
  if (form.id === 'adventure-bulk-form') {
    if (!goal) return;
    const names = [...new Set(String(data.get('actions')).split(/\r?\n/).map(line =>
      questText(line.replace(/^\s*(?:[-*・]|\d+[.)])\s*/, ''))).filter(Boolean))];
    if (!names.length) return toast('アクションを1行以上入力してください。', false);
    const stages = goal.stages.map(stage => stage.id === form.dataset.stage ? {
      ...stage, actions: [...stage.actions, ...names.filter(name => !stage.actions.some(item => item.name === name))
        .map(name => makeAdventureItem({ name }, goal.stat))],
    } : stage);
    saveAdventureDefinition({ ...goal, stages });
    return;
  }
  if (!name) return toast('名前を入力してください。', false);
  const priority = Number(data.get('priority'));
  const stat = data.get('stat');
  if (form.id === 'adventure-goal-form') {
    if (!state.stats.some(item => item.id === stat)) return;
    const result = { id: makeAdventureId(), kind: 'general', template: '', stages: [], routines: [],
      actions: [], checkpoints: [], weight: null, ...goal,
      name, long: questText(data.get('long')), due: day, stat, linked: data.getAll('linked') };
    if (goal?.weight) {
      const config = {
        start: data.get('start') ? storedWeight(Number(data.get('start'))) : null,
        target: storedWeight(Number(data.get('target'))),
        middle: String(data.get('middle') ?? '').split(/[,、\s]+/).filter(Boolean).map(value => storedWeight(Number(value))),
        excluded: goal.weight.excluded,
        step: storedWeight(Number(data.get('step')), 0.1),
        calories: data.get('calories') ? Number(data.get('calories')) : null,
        walkMinutes: Number(data.get('minutes')),
      };
      if (config.target === null || config.step === null || (config.start !== null && config.start <= config.target) ||
        config.middle.some(value => value === null || value < config.target || (config.start !== null && value >= config.start))) {
        return toast('中期・最終目標は開始体重より小さく設定し、中期目標は最終目標以上にしてください。', false);
      }
      if ((config.start - config.target) / config.step > 200) {
        return toast('中目標が200件以内になるように間隔を調整してください。', false);
      }
      config.middle = weightTargets(config.middle);
      const changed = ['start', 'target', 'step'].some(key => config[key] !== goal.weight[key]) ||
        config.middle.join() !== goal.weight.middle.join();
      result.weight = config;
      if (changed) {
        const cleared = goal.stages.filter(stage => stageCleared(state, goal, stage)).map(stage => stage.id);
        result.stages = makeWeightStages(config, goal.stages, cleared);
      }
    }
    saveAdventureDefinition(result);
    return;
  }
  if (!goal) return;
  if (form.id === 'adventure-stage-form') {
    const previous = goal.stages.find(item => item.id === itemId);
    const target = data.has('target') ? storedWeight(Number(data.get('target'))) : previous?.target ?? null;
    if (target !== null && (target < goal.weight.target || (goal.weight.start !== null && target >= goal.weight.start)
        || goal.stages.some(item => item.id !== itemId && item.target === target))) {
      toast('同じ体重の目標があるか、設定範囲外です。', false);
      return;
    }
    const stage = { id: makeAdventureId(), actions: [], checkpoints: [], ...previous, name, due: day, priority,
      target, custom: data.has('target') && target !== null || previous?.custom === true };
    let stages = previous ? goal.stages.map(item => item.id === itemId ? stage : item) : [...goal.stages, stage];
    let weight = goal.weight;
    if (weight && target !== previous?.target) {
      const excluded = weightTargets([...(weight.excluded ?? []), previous?.target]).filter(value => value !== target);
      weight = { ...weight, excluded };
      stages = makeWeightStages(weight, stages, goal.stages.filter(item => stageCleared(state, goal, item)).map(item => item.id));
    }
    saveAdventureDefinition({ ...goal, weight, stages });
    return;
  }
  if (!state.stats.some(item => item.id === stat)) return;
  const stage = goal.stages.find(item => item.id === form.dataset.stage);
  const direct = form.dataset.direct === 'true';
  const list = stage?.actions ?? (direct ? goal.actions : goal.routines);
  const previous = list.find(item => item.id === itemId);
  const item = makeAdventureItem({
    ...previous, name, stat, desc: data.get('desc'), xp: Number(data.get('xp')), due: day, priority,
    ...(stage || direct ? {} : { repeat: data.get('repeat'), phase: data.get('phase') }),
    ...(previous?.rule === 'walking' ? { walkMinutes: Number(data.get('minutes')) } : {}),
  }, stat);
  const updated = previous ? list.map(entry => entry.id === itemId ? item : entry) : [...list, item];
  saveAdventureDefinition(stage ? { ...goal, stages: goal.stages.map(entry =>
    entry.id === stage.id ? { ...stage, actions: updated } : entry) } : direct ? { ...goal, actions: updated } : { ...goal, routines: updated });
}

function mutateAdventureDefinition(action, button) {
  const goal = findAdventure(button.dataset.goal);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === button.dataset.stage);
  const target = button.dataset.id;
  const copyItem = item => ({ ...item, id: makeAdventureId() });
  const copyStage = item => ({ ...copyItem(item), actions: item.actions.map(copyItem), checkpoints: item.checkpoints.map(checkpoint => ({ ...copyItem(checkpoint), done: false })) });
  if (action === 'adventure-delete') {
    if (!confirm('この設定を削除しますか？ 過去の達成とXPは履歴に残ります。')) return;
    if (target === goal.id) {
      const next = { ...state, adventures: { ...state.adventures,
        goals: state.adventures.goals.filter(item => item.id !== goal.id) } };
      if (!save(next)) return;
      state = next;
      closeSheet();
      render();
    } else if (target === stage?.id) {
      if (stage.target !== null && middleWeightTargets(goal.weight).includes(stage.target)) {
        return toast('中期・最終目標は大目標の編集から変更してください。', false);
      }
      const weight = stage.target === null ? goal.weight
        : { ...goal.weight, excluded: weightTargets([...goal.weight.excluded, stage.target]) };
      saveAdventureDefinition({ ...goal, weight, stages: goal.stages.filter(item => item.id !== target) });
    } else if (stage) {
      saveAdventureDefinition({ ...goal, stages: goal.stages.map(item => item.id !== stage.id ? item
        : { ...stage, actions: stage.actions.filter(entry => entry.id !== target) }) });
    } else {
      const field = button.dataset.direct === 'true' ? 'actions' : 'routines';
      saveAdventureDefinition({ ...goal, [field]: goal[field].filter(item => item.id !== target) });
    }
    return;
  }
  if (target === goal.id) {
    saveAdventureDefinition({ ...copyItem(goal), name: `${goal.name}（コピー）`,
      stages: goal.stages.map(copyStage), routines: goal.routines.map(copyItem),
      actions: goal.actions.map(copyItem), checkpoints: goal.checkpoints.map(checkpoint => ({ ...copyItem(checkpoint), done: false })) }, state.stats, false);
  } else if (target === stage?.id) {
    if (stage.target !== null) return toast('体重の短期目標は同じ値に複製できません。', false);
    saveAdventureDefinition({ ...goal, stages: [...goal.stages, copyStage(stage)] });
  } else if (stage) {
    const item = stage.actions.find(item => item.id === target);
    if (item) saveAdventureDefinition({ ...goal, stages: goal.stages.map(entry => entry.id !== stage.id ? entry
      : { ...stage, actions: [...stage.actions, copyItem(item)] }) });
  } else {
    const field = button.dataset.direct === 'true' ? 'actions' : 'routines';
    const item = goal[field].find(item => item.id === target);
    if (item) saveAdventureDefinition({ ...goal, [field]: [...goal[field], copyItem(item)] });
  }
}

function openHierarchyManagement(goalId, stageId = '') {
  const goal = findAdventure(goalId);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === stageId);
  const buttons = stage ? `${adventureButton('adventure-stage-edit','中目標を編集',goalId,stage.id)}
    ${adventureButton('adventure-item-edit','アクションを追加',goalId,'',`data-stage="${stage.id}"`)}
    ${adventureButton('adventure-bulk','一括追加',goalId,stage.id)}` :
    `${adventureButton('adventure-goal-edit','大目標を編集',goalId)}
    ${adventureButton('adventure-stage-edit','中目標を追加',goalId)}
    ${adventureButton('adventure-item-edit','アクションを追加',goalId,'','data-direct="true"')}
    ${adventureButton('adventure-item-edit','ルーティンを追加',goalId)}`;
  const checkpoints = goalCheckpoints(goal, stage);
  const items = (list, direct = false) => list.map(item => `<div class="adventure-item">
    <strong>${E(adventureTaskName(goal, item))}</strong><div class="adventure-tools">
      ${adventureButton('adventure-item-edit','編集',goalId,item.id,`data-stage="${E(stage?.id)}" data-direct="${direct}"`)}
      ${adventureTools(goal,item.id,stage?.id,direct)}
    </div></div>`).join('');
  openSheet(stage ? stage.name + 'の編集' : goal.name + 'の編集', `
    <div class="adventure-tools">${buttons}${adventureButton('hierarchy-short-edit','短期目標を追加',goalId,'',`data-stage="${E(stage?.id)}"`)}</div>
    ${checkpoints.length ? `<h3>短期目標</h3>${checkpoints.map(item => `<div class="adventure-row">
      <strong class="grow">${E(item.name)}</strong>${adventureButton('hierarchy-short-edit','編集',goalId,item.id,`data-stage="${E(stage?.id)}"`)}</div>`).join('')}` : ''}
    ${items(stage?.actions ?? goal.actions, !stage)}
    ${stage ? adventureTools(goal,stage.id,stage.id) : `
      ${items(goal.routines)}
      <h3>中目標・体重ステージ</h3>
      ${goal.stages.map(item => `<div class="adventure-item"><strong>${E(item.name)}</strong>
        <div class="adventure-tools">${adventureButton('hierarchy-manage','編集',goalId,item.id)}</div></div>`).join('')}
      ${adventureTools(goal,goal.id)}`}
  `);
}

function openHierarchyShortEditor(goalId,stageId,id) {
  const goal = findAdventure(goalId);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === stageId);
  const item = goalCheckpoints(goal,stage).find(entry => entry.id === id);
  openSheet('短期目標', `<form id="hierarchy-short-form" data-goal="${E(goalId)}" data-stage="${E(stageId)}" data-id="${E(id)}" class="goal-form">
    ${adventureField('name','短期目標の名前',item?.name,'maxlength="100" required')}
    <button type="submit" class="btn primary wide">保存する</button>
  </form>${item ? adventureButton('hierarchy-short-delete','削除',goalId,id,`data-stage="${E(stageId)}"`) : ''}`);
}

function saveHierarchyShort(source, remove = false) {
  const goal = findAdventure(source.dataset.goal);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === source.dataset.stage);
  const items = goalCheckpoints(goal,stage);
  const entry = items.find(item => item.id === source.dataset.id);
  const name = remove ? '' : questText(new FormData(source).get('name'));
  if (!remove && !name) return;
  if (remove && (!entry || !confirm('この短期目標を削除しますか？'))) return;
  const checkpoints = remove ? items.filter(item => item !== entry) : entry
    ? items.map(item => item === entry ? { ...item, name } : item)
    : [...items,{ id: makeAdventureId(), name, done: false }];
  const updated = stage ? { ...goal,stages:goal.stages.map(item => item.id === stage.id ? { ...item,checkpoints } : item) }
    : { ...goal,checkpoints };
  saveAdventureDefinition(updated,state.stats,false);
}
