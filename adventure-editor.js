'use strict';

const adventurePriorities = [[1, '高'], [2, '標準'], [3, '低']];
const adventureRepeats = [['daily', '毎日 · 今日のタスク'], ['weekly', '毎週 · 今週のタスク']];
const taskPhases = [['both', '攻略中とクリア後'], ['growth', '攻略中だけ'], ['keep', 'クリア後の維持だけ']];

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
  openSheet(goal ? (weight ? '体重目標の設定' : '目標の設定') : '大目標を作成', `
    <form id="adventure-goal-form" data-goal="${E(id)}" class="goal-form">
      ${adventureField('name', '大目標の名前', goal?.name, 'required maxlength="100"')}
      ${adventureField('long', '長期目標（任意）', goal?.long, 'maxlength="100"')}
      ${adventureField('due', '期限（任意）', goal?.due, 'type="date"')}
      ${adventureSelect('stat', '報酬の分野', state.stats.map(item => [item.id, item.name]), goal?.stat)}
      ${weight ? `<div class="grid2">
        ${adventureField('start', '開始体重（kg）', weight.start, 'type="number" inputmode="decimal" min="1" max="999.9" step="0.1"')}
        ${adventureField('target', '目標体重（kg）', weight.target, 'type="number" inputmode="decimal" min="1" max="999.9" step="0.1" required')}
        ${adventureField('step', '短期目標の間隔（kg）', weight.step, 'type="number" inputmode="decimal" min="0.1" max="999.9" step="0.1" required')}
        ${adventureField('minutes', 'ウォーキングの初期値（分）', weight.walkMinutes, 'type="number" min="1" max="720" required')}
        </div>${adventureField('middle', '中期目標（kg、カンマ区切り）', weight.middle.join(', '), 'placeholder="例：75, 70"')}
        ${adventureField('calories', '摂取カロリーの目安（任意、kcal）', weight.calories, 'type="number" min="500" max="10000"')}` : ''}
      <button class="btn primary wide" type="submit">目標を保存</button>
    </form>${goal ? adventureTools(goal,goal.id) : ''}`);
}

function openAdventureStageEditor(goalId, id, weightStep = false) {
  const goal = findAdventure(goalId);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === id);
  const numeric = stage?.target != null || (goal.weight && weightStep);
  const protectedStep = stage?.target != null && (stageCleared(state, goal, stage) || middleWeightTargets(goal.weight).includes(stage.target));
  const title = numeric ? (stage ? '体重ステージの設定' : '短期の体重目標を追加') : stage ? '中目標の設定' : '中目標を追加';
  openSheet(title, `
    <form id="adventure-stage-form" data-goal="${goal.id}" data-item="${E(id)}" class="goal-form">
      ${adventureField('name', numeric && !stage ? '名前（任意）' : '中目標の名前', stage?.name, numeric && !stage ? 'maxlength="100"' : 'required maxlength="100"')}
      ${adventureField('due', '期限（任意）', stage?.due, 'type="date"')}
      ${adventureSelect('priority', '優先度', adventurePriorities, stage?.priority ?? 2)}
      ${numeric && !protectedStep
        ? adventureField('target', '短期目標（kg）', stage?.target, 'type="number" min="1" max="999.9" step="0.1" inputmode="decimal" required')
        : numeric ? `<p class="muted">体重の条件 ${stage.target} kg（中期・最終目標は「体重目標の設定」から変更）</p>` : ''}
      <button class="btn primary wide" type="submit">目標を保存</button>
    </form>${stage ? adventureTools(goal,stage.id,stage.id,false,{ copy: !numeric,
      remove: !numeric || !middleWeightTargets(goal.weight).includes(stage.target) }) : ''}`);
}

function openAdventureItemEditor(goalId, stageId, id, direct = false, repeat = 'daily', phase = 'growth') {
  const goal = findAdventure(goalId);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === stageId);
  const item = (stage?.actions ?? (direct ? goal.actions : goal.routines)).find(item => item.id === id);
  const oneTime = Boolean(stage || direct);
  const destination = taskListNames[oneTime ? 'once' : item?.repeat ?? repeat];
  const taskPhase = item?.phase ?? (phase === 'growth' && adventurePhase(state,goal) === phase ? 'both' : phase);
  const walking = item?.rule === 'walking';
  const defaultMinutes = goal.weight?.walkMinutes ?? 20;
  const linked = item && legacyRoutine(state,item);
  const offerLinked = !item && !stage && (direct || adventurePhase(state,goal) === phase);
  openSheet(item ? `${adventureTaskName(goal, item)} · 編集` : `${destination}を追加`, `
    <form id="adventure-item-form" data-goal="${goal.id}" data-stage="${E(stageId)}" data-direct="${direct}" data-item="${E(id)}" class="goal-form">
      <p class="muted">${E(stage?.name ?? goal.name)} › <span data-task-destination>${destination}${oneTime ? '' : taskPhaseNote(taskPhase)}</span></p>
      ${offerLinked ? adventureButton('adventure-linked','既存のタスクから選ぶ',goal.id,'',`data-repeat="${E(repeat)}"`) : ''}
      ${adventureField('name', 'タスク名', item?.name, 'required maxlength="100"')}
      ${walking ? `${adventureField('minutes', 'ウォーキング時間（分）', item.walkMinutes,
        `type="number" min="1" max="720" inputmode="numeric" placeholder="${defaultMinutes}" aria-describedby="adv-minutes-help"`)}
        <p id="adv-minutes-help" class="muted">空欄の場合は大目標の設定（${defaultMinutes}分）を使います。</p>` : ''}
      ${adventureField('desc', '説明（任意）', item?.desc, 'maxlength="300"')}
      ${linked ? `<p class="muted">XPは既存の「${E(linked.name)}」と共通（+${linked.xp} XP）です。</p>`
        : adventureSelect('stat', 'XPの分野', state.stats.map(item => [item.id, item.name]), item?.stat ?? goal.stat)
          + adventureField('xp', 'XP', item?.xp ?? 10, 'type="number" min="1" max="100" required')}
      ${oneTime ? adventureField('due', '期限（任意）', item?.due, 'type="date"')
        : adventureSelect('repeat', '繰り返し', adventureRepeats, item?.repeat ?? repeat)
          + adventureSelect('phase', '表示する時期', taskPhases, taskPhase)}
      <button class="btn primary wide" type="submit">タスクを保存</button>
    </form>
    ${linked ? `<button type="button" class="btn wide" data-action="editquest" data-id="${E(linked.id)}">共通のXPを編集</button>` : ''}
    ${item ? adventureTools(goal,item.id,stageId,direct) : stage
      ? adventureButton('adventure-bulk','複数のタスクをまとめて追加',goal.id,stage.id) : ''}`);
}

function taskPhaseNote(phase) {
  return phase === 'keep' ? '（クリア後）' : phase === 'growth' ? '（攻略中）' : '';
}

function updateAdventureTaskDestination(form) {
  const { repeat, phase } = form.elements;
  form.querySelector('[data-task-destination]').textContent = taskListNames[repeat.value] + taskPhaseNote(phase.value);
}

function openAdventureBulk(goalId, stageId) {
  const goal = findAdventure(goalId);
  if (!goal?.stages.some(stage => stage.id === stageId)) return;
  openSheet('タスクをまとめて追加', `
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
  const targetWeight = form.id === 'adventure-stage-form' && data.has('target') ? storedWeight(Number(data.get('target'))) : null;
  const name = questText(data.get('name')) || (targetWeight !== null ? `${targetWeight.toFixed(1)} kgに到達する` : '');
  const day = storedGoalDate(data.get('due'));
  const itemId = form.dataset.item;
  if (form.id === 'adventure-bulk-form') {
    if (!goal) return;
    const names = [...new Set(String(data.get('actions')).split(/\r?\n/).map(line =>
      questText(line.replace(/^\s*(?:[-*・]|\d+[.)])\s*/, ''))).filter(Boolean))];
    if (!names.length) return toast('タスクを1行以上入力してください。', false);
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
      name, long: questText(data.get('long')), due: day, stat, linked: goal?.linked ?? [] };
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
    const target = data.has('target') ? targetWeight : previous?.target ?? null;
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
  const stage = goal.stages.find(item => item.id === form.dataset.stage);
  const direct = form.dataset.direct === 'true';
  const list = stage?.actions ?? (direct ? goal.actions : goal.routines);
  const previous = list.find(item => item.id === itemId);
  const xpStat = stat ?? previous?.stat;
  if (!state.stats.some(item => item.id === xpStat)) return;
  const item = makeAdventureItem({
    ...previous, name, stat: xpStat, desc: data.get('desc'), xp: data.has('xp') ? Number(data.get('xp')) : previous?.xp, due: day,
    ...(stage || direct ? {} : { repeat: data.get('repeat'), phase: data.get('phase') }),
    ...(previous?.rule === 'walking' ? { walkMinutes: Number(data.get('minutes')) } : {}),
  }, xpStat);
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

function availableLinkedTasks(goal, repeat) {
  const shared = new Set(goal.routines.map(item => legacyRoutine(state,item)?.id));
  return state.quests.filter(item => item.type === 'side' && item.repeat === repeat && !shared.has(item.id));
}

function openAdventureLinkedEditor(goalId, repeat) {
  const goal = findAdventure(goalId);
  if (!goal || !Object.hasOwn(taskListNames, repeat)) return;
  const items = availableLinkedTasks(goal,repeat);
  openSheet('既存のタスクから選ぶ', `
    <form id="adventure-linked-form" data-goal="${E(goalId)}" data-repeat="${E(repeat)}" class="goal-form">
      <p class="muted">${E(goal.name)} › ${taskListNames[repeat]}。元のタスクと達成・XPを共有します。</p>
      ${items.map(item => `<label class="goal-choice">
        <input type="checkbox" name="linked" value="${E(item.id)}" ${goal.linked.includes(item.id) ? 'checked' : ''}>${E(item.name)}</label>`).join('')
        || '<p class="muted">この周期で表示できる既存のタスクはありません。</p>'}
      <button class="btn primary wide" type="submit">表示するタスクを保存</button>
    </form>`);
}

function saveAdventureLinks(form) {
  const goal = findAdventure(form.dataset.goal);
  if (!goal) return;
  const available = new Set(availableLinkedTasks(goal, form.dataset.repeat).map(item => item.id));
  const selected = new FormData(form).getAll('linked').filter(id => available.has(id));
  saveAdventureDefinition({ ...goal, linked: [...goal.linked.filter(id => !available.has(id)), ...selected] }, state.stats, false);
}

function openHierarchyShortEditor(goalId,stageId,id) {
  const goal = findAdventure(goalId);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === stageId);
  const item = goalCheckpoints(goal,stage).find(entry => entry.id === id);
  openSheet('短期チェック項目', `<form id="hierarchy-short-form" data-goal="${E(goalId)}" data-stage="${E(stageId)}" data-id="${E(id)}" class="goal-form">
    ${adventureField('name','項目名',item?.name,'maxlength="100" required')}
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
  if (remove && (!entry || !confirm('このチェック項目を削除しますか？'))) return;
  const checkpoints = remove ? items.filter(item => item !== entry) : entry
    ? items.map(item => item === entry ? { ...item, name } : item)
    : [...items,{ id: makeAdventureId(), name, done: false }];
  const updated = stage ? { ...goal,stages:goal.stages.map(item => item.id === stage.id ? { ...item,checkpoints } : item) }
    : { ...goal,checkpoints };
  saveAdventureDefinition(updated,state.stats,false);
}
