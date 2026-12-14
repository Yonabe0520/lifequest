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
      ${adventureField('due', '期限（任意）', goal?.due, 'type="date"')}
      ${adventureSelect('stat', '報酬の分野', state.stats.map(item => [item.id, item.name]), goal?.stat)}
      ${weight ? `<div class="grid2">
        ${adventureField('start', '開始体重（kg）', weight.start, 'type="number" inputmode="decimal" min="1" max="999.9" step="0.1" required')}
        ${adventureField('target', '目標体重（kg）', weight.target, 'type="number" inputmode="decimal" min="1" max="999.9" step="0.1" required')}
        ${adventureField('step', '中目標の間隔（kg）', weight.step, 'type="number" inputmode="decimal" min="0.1" max="999.9" step="0.1" required')}
        ${adventureField('minutes', '運動時間の目安（分）', weight.walkMinutes, 'type="number" min="1" max="720" required')}
        </div>${adventureField('calories', '摂取カロリーの目安（任意、kcal）', weight.calories, 'type="number" min="500" max="10000"')}` : ''}
      <button class="btn primary wide" type="submit">大目標を保存</button>
    </form>`);
}

function openAdventureStageEditor(goalId, id) {
  const goal = findAdventure(goalId);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === id);
  openSheet(stage ? '中目標を編集' : '中目標を追加', `
    <form id="adventure-stage-form" data-goal="${goal.id}" data-item="${E(id)}" class="goal-form">
      ${adventureField('name', '中目標の名前', stage?.name, 'required maxlength="100"')}
      ${adventureField('due', '期限（任意）', stage?.due, 'type="date"')}
      ${adventureSelect('priority', '優先度', adventurePriorities, stage?.priority ?? 2)}
      ${stage?.target != null ? `<p class="muted">体重の条件 ${stage.target} kg（大目標の設定で調整）</p>` : ''}
      <button class="btn primary wide" type="submit">中目標を保存</button>
    </form>`);
}

function openAdventureItemEditor(goalId, stageId, id) {
  const goal = findAdventure(goalId);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === stageId);
  const item = (stage?.actions ?? goal.routines).find(item => item.id === id);
  openSheet(stage ? 'アクションを設定' : 'ルーティンを設定', `
    <form id="adventure-item-form" data-goal="${goal.id}" data-stage="${E(stageId)}" data-item="${E(id)}" class="goal-form">
      ${adventureField('name', 'クエスト名', item?.name, 'required maxlength="100"')}
      ${adventureField('desc', '説明（任意）', item?.desc, 'maxlength="300"')}
      ${adventureSelect('stat', 'XPの分野', state.stats.map(item => [item.id, item.name]), item?.stat ?? goal.stat)}
      ${adventureField('xp', 'XP', item?.xp ?? 10, 'type="number" min="1" max="100" required')}
      ${adventureSelect('priority', '優先度', adventurePriorities, item?.priority ?? 2)}
      ${stage ? adventureField('due', '期限（任意）', item?.due, 'type="date"')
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
  render();
  openAdventureDetail(goal.id);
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
    const result = { id: makeAdventureId(), kind: 'general', template: '', stages: [], routines: [], weight: null,
      ...goal, name, due: day, stat };
    if (goal?.weight) {
      const config = {
        start: storedWeight(Number(data.get('start'))), target: storedWeight(Number(data.get('target'))),
        step: storedWeight(Number(data.get('step')), 0.1),
        calories: data.get('calories') ? Number(data.get('calories')) : null,
        walkMinutes: Number(data.get('minutes')),
      };
      if (config.start === null || config.target === null || config.step === null || config.start <= config.target) {
        return toast('目標体重は開始体重より小さく設定してください。', false);
      }
      if ((config.start - config.target) / config.step > 200) {
        return toast('中目標が200件以内になるように間隔を調整してください。', false);
      }
      const changed = ['start', 'target', 'step'].some(key => config[key] !== goal.weight[key]);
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
    const stage = { id: makeAdventureId(), actions: [], target: null, ...previous, name, due: day, priority };
    const stages = previous ? goal.stages.map(item => item.id === itemId ? stage : item) : [...goal.stages, stage];
    saveAdventureDefinition({ ...goal, stages });
    return;
  }
  if (!state.stats.some(item => item.id === stat)) return;
  const stage = goal.stages.find(item => item.id === form.dataset.stage);
  const list = stage?.actions ?? goal.routines;
  const previous = list.find(item => item.id === itemId);
  const item = makeAdventureItem({
    ...previous, name, stat, desc: data.get('desc'), xp: Number(data.get('xp')), due: day, priority,
    ...(stage ? {} : { repeat: data.get('repeat'), phase: data.get('phase') }),
  }, stat);
  const updated = previous ? list.map(entry => entry.id === itemId ? item : entry) : [...list, item];
  saveAdventureDefinition(stage ? { ...goal, stages: goal.stages.map(entry =>
    entry.id === stage.id ? { ...stage, actions: updated } : entry) } : { ...goal, routines: updated });
}

function mutateAdventureDefinition(action, button) {
  const goal = findAdventure(button.dataset.goal);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === button.dataset.stage);
  const target = button.dataset.id;
  const copyItem = item => ({ ...item, id: makeAdventureId() });
  const copyStage = item => ({ ...copyItem(item), actions: item.actions.map(copyItem) });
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
      saveAdventureDefinition({ ...goal, stages: goal.stages.filter(item => item.id !== target) });
    } else if (stage) {
      saveAdventureDefinition({ ...goal, stages: goal.stages.map(item => item.id !== stage.id ? item
        : { ...stage, actions: stage.actions.filter(entry => entry.id !== target) }) });
    } else saveAdventureDefinition({ ...goal, routines: goal.routines.filter(item => item.id !== target) });
    return;
  }
  if (target === goal.id) {
    saveAdventureDefinition({ ...copyItem(goal), name: `${goal.name}（コピー）`,
      stages: goal.stages.map(copyStage), routines: goal.routines.map(copyItem) }, state.stats, false);
  } else if (target === stage?.id) {
    saveAdventureDefinition({ ...goal, stages: [...goal.stages, copyStage(stage)] });
  } else if (stage) {
    const item = stage.actions.find(item => item.id === target);
    if (item) saveAdventureDefinition({ ...goal, stages: goal.stages.map(entry => entry.id !== stage.id ? entry
      : { ...stage, actions: [...stage.actions, copyItem(item)] }) });
  } else {
    const item = goal.routines.find(item => item.id === target);
    if (item) saveAdventureDefinition({ ...goal, routines: [...goal.routines, copyItem(item)] });
  }
}
