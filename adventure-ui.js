'use strict';

function adventureButton(action, label, goal, id = '', extras = '') {
  return `<button class="btn" type="button" data-action="${action}" data-goal="${E(goal)}" data-id="${E(id)}" ${extras}>${label}</button>`;
}

function adventureTools(goal, id, stage = '', direct = false, { copy = true, remove = true } = {}) {
  return `<div class="adventure-tools">
    ${copy ? adventureButton('adventure-copy', '複製', goal.id, id, `data-stage="${E(stage)}" data-direct="${direct}"`) : ''}
    ${remove ? adventureButton('adventure-delete', '削除', goal.id, id, `data-stage="${E(stage)}" data-direct="${direct}"`) : ''}
  </div>`;
}

function adventureGoalRow(goal) {
  const done = adventurePhase(state, goal) === 'keep';
  return `<div class="adventure-row"><div class="grow"><h3>${E(goal.name)}</h3>
    <p class="muted">${done ? '維持フェーズ' : '攻略・成長フェーズ'}</p></div>
    ${adventureButton('adventure-open', '開く', goal.id)}</div>`;
}

function hierarchyTask({ name, xp, entry, disabled, action, id, goal, occurrence = '', stage, direct, legacy, sets }) {
  const edit = `<button class="hierarchy-taskedit" type="button" aria-label="${E(name)}の編集"
    data-action="${legacy ? 'editquest' : 'adventure-item-edit'}" data-id="${E(id)}"
    data-goal="${E(goal)}" data-stage="${E(stage)}" data-direct="${Boolean(direct)}">編集</button>`;
  if (sets) return `<div class="hierarchy-taskrow hierarchy-sets">
    <div class="row between"><strong class="hierarchy-taskname">${E(name)}</strong>${edit}</div>
    <div class="row between">
      <span class="muted">今日 ${sets.count}セット <span class="hierarchy-xp">· 1セット +${xp} XP</span></span>
      <div class="row hierarchy-set-controls">
        <button class="btn" type="button" aria-label="最後のスクワット1セットを取り消す"
          data-action="task-undo" data-id="${E(sets.last?.id)}" ${sets.last ? '' : 'disabled'}>−1</button>
        <button class="btn" type="button" aria-label="スクワットを1セット記録する"
          data-action="complete" data-id="${E(id)}" data-occurrence="${E(sets.expected)}">＋1セット</button>
      </div>
    </div>
  </div>`;
  const done = Boolean(entry);
  return `<div class="hierarchy-taskrow">
    <button class="hierarchy-task" type="button" aria-label="${E(name)}" aria-pressed="${done}"
      data-action="${done ? 'task-undo' : action}" data-id="${E(entry?.id ?? id)}" data-goal="${E(goal)}"
      data-occurrence="${E(occurrence)}" ${disabled && !done ? 'disabled' : ''}
      ${done ? 'aria-description="もう一度押すと達成を取り消します"' : ''}>
      <span class="hierarchy-check" aria-hidden="true">${done ? '✓' : ''}</span>
      <span class="hierarchy-tasktext"><span class="hierarchy-taskname">${E(name)}</span>
        ${done ? '<small class="muted">タップで取り消し</small>' : ''}</span>
      <span class="hierarchy-xp">${xp == null ? '' : `+${xp} XP`}</span>
    </button>
    ${edit}
  </div>`;
}

const taskListNames = { daily: '今日のタスク', weekly: '今週のタスク', once: '一度だけのタスク' };

function hierarchyListHeading(label, add = '') {
  return `<div class="hierarchy-section row between"><h2>${E(label)}</h2>${add}</div>`;
}

function hierarchyTaskGroup(label, tasks, add = '', description = '') {
  if (!tasks.length && !add) return '';
  return `<section aria-label="${E(label)}">${hierarchyListHeading(label, add)}
    ${description ? `<p class="muted hierarchy-list-note">${E(description)}</p>` : ''}
    ${tasks.length ? `<div class="hierarchy-card hierarchy-tasklist">${tasks.map(hierarchyTask).join('')}</div>` : ''}</section>`;
}

function taskAddButton(goal, repeat, stage, phase) {
  return adventureButton('adventure-item-edit', '＋追加', goal.id, '',
    `data-repeat="${repeat}" data-stage="${E(stage?.id)}" data-phase="${E(phase)}" data-direct="${repeat === 'once' && !stage}"
      aria-label="${taskListNames[repeat]}を追加"`);
}

function actionTask(goal, item, stage) {
  return { name: item.name, xp: item.xp, entry: adventureActionEntry(state, item),
    disabled: stage && stageCleared(state, goal, stage), stage: stage?.id, direct: !stage,
    action: 'adventure-complete', id: item.id, goal: goal.id };
}

function legacyTask(item) {
  return { name: item.name, xp: item.xp, legacy: true, entry: recordedQuestEntry(state, item), sets: squatSetDetails(state, item, date()),
    disabled: item.type === 'main' && main()?.id !== item.id, action: 'complete', id: item.id,
    occurrence: item.repeat === 'once' ? '' : routineOccurrence(item.id, item.repeat, date()) };
}

function hierarchyLinkedTasks(goal) {
  const active = activeAdventureRoutines(state, goal);
  const shared = new Set(active.map(item => legacyRoutine(state, item)?.id).filter(Boolean));
  return state.quests.filter(item => goal.linked.includes(item.id) && !shared.has(item.id) && item.type === 'side');
}

function hierarchyRoutines(goal, { phase = adventurePhase(state, goal), preview = false } = {}) {
  const day = date();
  const routines = goal.routines.filter(item => item.phase === phase || (!preview && item.phase === 'both'));
  const linked = preview ? [] : hierarchyLinkedTasks(goal);
  return ['daily','weekly'].map(repeat => {
    const tasks = routines.filter(item => item.repeat === repeat).map(item => {
      const detail = routineDetails(state, item, day);
      if (detail.legacy && !preview && squatSetDetails(state, detail.legacy, day)) return legacyTask(detail.legacy);
      const needed = item.rule === 'strength' && !detail.entry ? ` · ${Math.min(trainingDays(state, day), 3)}/3日` : '';
      return { name: adventureTaskName(goal, item) + needed, xp: detail.legacy?.xp ?? item.xp, entry: preview ? null : detail.entry,
        disabled: preview || (item.rule !== 'scale' && !routineReady(state, item, day)),
        action: item.rule === 'scale' ? 'adventure-weigh' : 'adventure-complete', id: item.id, goal: goal.id, occurrence: detail.occurrence };
    });
    tasks.push(...linked.filter(item => item.repeat === repeat).map(legacyTask));
    return hierarchyTaskGroup(taskListNames[repeat], tasks, taskAddButton(goal, repeat, null, phase),
      !tasks.length ? `${repeat === 'daily' ? '毎日' : '毎週'}チェックできるタスクを追加できます。` : '');
  }).join('');
}

function hierarchyOneTimeTasks(goal, stage) {
  const tasks = (stage?.actions ?? goal.actions).map(item => actionTask(goal, item, stage));
  if (!stage) tasks.push(...hierarchyLinkedTasks(goal).filter(item => item.repeat === 'once').map(legacyTask));
  return hierarchyTaskGroup(taskListNames.once, tasks, taskAddButton(goal, 'once', stage),
    stage ? stage.target === null ? 'すべて完了すると、この中目標をクリアします。' : '体重の条件とタスクの両方を達成するとクリアします。'
      : !tasks.length ? 'この目標に向けて、一度だけ行うタスクを追加できます。' : '');
}

function hierarchyCheckpoints(goal, stage) {
  const items = goalCheckpoints(goal, stage);
  const add = adventureButton('hierarchy-short-edit','＋追加',goal.id,'',`data-stage="${E(stage?.id)}" aria-label="短期チェック項目を追加"`);
  return `<details class="hierarchy-card hierarchy-extra" data-disclosure="checkpoints" ${items.length ? 'open' : ''}>
    <summary>短期チェック項目</summary>
    <p class="muted">途中の目印をチェックできます。</p>
    ${items.map(item => `<div class="hierarchy-taskrow"><button class="hierarchy-task" aria-pressed="${item.done}" type="button"
      data-action="hierarchy-check" data-id="${item.id}" data-goal="${goal.id}" data-stage="${E(stage?.id)}">
      <span aria-hidden="true" class="hierarchy-check">${item.done ? '✓' : ''}</span><span class="hierarchy-taskname">${E(item.name)}</span>
    </button><button class="hierarchy-taskedit" data-action="hierarchy-short-edit" type="button"
      aria-label="${E(item.name)}の編集" data-id="${item.id}" data-goal="${goal.id}" data-stage="${E(stage?.id)}">編集</button></div>`).join('')}
    ${add}</details>`;
}

function changeHierarchyCheckpoint(button) {
  const goal = findAdventure(button.dataset.goal);
  if (!goal) return;
  const stage = goal.stages.find(item => item.id === button.dataset.stage);
  const items = goalCheckpoints(goal, stage);
  if (!items.some(item => item.id === button.dataset.id)) return;
  const checkpoints = items.map(item => item.id === button.dataset.id ? { ...item, done: !item.done } : item);
  const updated = stage ? { ...goal, stages: goal.stages.map(item => item.id === stage.id ? { ...item, checkpoints } : item) }
    : { ...goal, checkpoints };
  saveAdventureDefinition(updated, state.stats, false);
}

function adventureWeightGraph(weights) {
  const rows = Object.entries(weights).sort(([a], [b]) => a.localeCompare(b)).slice(-30);
  if (!rows.length) return '';
  const min = Math.min(...rows.map(([, value]) => value));
  const max = Math.max(...rows.map(([, value]) => value));
  const first = Date.parse(rows[0][0]);
  const last = Date.parse(rows.at(-1)[0]);
  const points = rows.map(([day, value]) => [
    rows.length === 1 ? 150 : 10 + (Date.parse(day) - first) / (last - first) * 280,
    max === min ? 46 : 8 + (max - value) / (max - min) * 76,
  ]);
  return `<figure class="adventure-graph">
    <figcaption>体重推移 · 最近の記録（最大30件）</figcaption>
    <svg role="img" aria-label="体重推移、${E(rows[0][0])}から${E(rows.at(-1)[0])}、${rows[0][1]}から${rows.at(-1)[1]} kg" viewBox="0 0 300 94">
      <path d="M10 8H290 M10 46H290 M10 84H290" stroke="#414451" fill="none"/>
      <polyline points="${points.map(point => point.join(',')).join(' ')}" fill="none" stroke="var(--gold)" stroke-width="2.5"/>
      ${points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="var(--gold)"/>`).join('')}
    </svg>
    <div class="row between muted"><span>${rows[0][1]} kg · ${E(rows[0][0].slice(5))}</span>
      <span>${rows.at(-1)[1]} kg · ${E(rows.at(-1)[0].slice(5))}</span></div>
  </figure>`;
}

function hierarchyWeightField(goal) {
  return `<form id="adventure-weigh-form" data-goal="${E(goal.id)}">
    <div class="row hierarchy-weigh">
      <label class="sr" for="hierarchy-weight">体重（kg）</label>
      <input id="hierarchy-weight" name="weight" type="number" inputmode="decimal"
        min="1" max="999.9" step="0.1" required value="${state.adventures.weights[date()] ?? ''}">
      <span>kg</span><button class="btn primary" type="submit">記録する</button>
    </div>
    <p class="muted">日本時間 ${date()}。同じ日の記録は更新されます。</p>
  </form>`;
}

function openAdventureWeigh(id) {
  const goal = findAdventure(id);
  if (goal?.kind === 'weight') openSheet('今日の体重を記録', hierarchyWeightField(goal));
}

function hierarchyWeightScreen(goal) {
  const info = hierarchyWeightInfo(goal);
  const maintaining = adventurePhase(state, goal) === 'keep';
  const rest = info.average.value === null || info.next === null ? null : Math.max(0, info.average.value - info.next);
  return `<h1 class="hierarchy-title hierarchy-pink">${E(goal.name)}</h1>
    <section class="hierarchy-card hierarchy-summary">
      <div class="row between"><div><span class="muted">現在の平均体重</span>
        <strong class="hierarchy-metric">${info.average.value === null ? '未算出' : weightLabel(info.average.value)}</strong></div>
        <div><span class="muted">次の短期目標</span><strong class="hierarchy-submetric hierarchy-pink">${info.next === null ? 'CLEAR' : weightLabel(info.next)}</strong></div></div>
      ${hierarchyMeter(info.percent,'hierarchy-pink','最終目標までの進捗')}
      ${hierarchyLabels(info.labels)}
      <div class="row between hierarchy-foot"><small class="muted">${info.cleared} / ${info.total} ステージ達成</small>
        <span class="hierarchy-pink">${rest === null ? `${info.average.days}/7 日分の記録` : `${rest.toFixed(1)} kg 残り`}</span></div>
      ${info.latest === null ? '' : `<p class="muted">最新の記録 ${weightLabel(info.latest)} · 最終目標 ${weightLabel(goal.weight.target)}</p>`}
      ${maintaining ? '<p class="hierarchy-green">維持フェーズ · 健康的な体重を維持する</p>' : ''}
      ${adventureButton('adventure-goal-edit','体重目標の設定',goal.id)}
    </section>
    <h3 class="hierarchy-section">体重の記録</h3><section class="hierarchy-card">${hierarchyWeightField(goal)}</section>
    ${hierarchyRoutines(goal)}
    ${hierarchyOneTimeTasks(goal)}
    <details class="hierarchy-card hierarchy-extra" data-disclosure="weight-stages"><summary>体重ステージ一覧（${goal.weight.step}kg刻み）</summary>
      ${adventureButton('adventure-stage-edit','短期の体重目標を追加',goal.id,'','data-weight-step="true"')}
      ${goal.stages.filter(stage => stage.target !== null).map(stage => {
        const clear = stageCleared(state, goal, stage);
        const reached = state.adventures.awards.find(award => award.goal === goal.id && award.stage === stage.id);
        return `<div class="hierarchy-milestone row between"><div class="grow"><strong>${weightLabel(stage.target)}</strong>
          <small class="${clear ? 'hierarchy-green' : 'hierarchy-pink'}">${clear ? `✓ CLEAR ${E(reached?.day)}` : stage.target === info.next ? '次の目標' : ''}</small></div>
          <button class="hierarchy-taskedit" type="button" data-action="hierarchy-stage" data-goal="${E(goal.id)}"
            aria-label="${weightLabel(stage.target)}の詳細" data-id="${E(stage.id)}">詳細</button></div>`;
      }).join('') || '<p class="muted">開始体重を設定すると短期目標が並びます。</p>'}
    </details>
    ${adventureWeightGraph(state.adventures.weights) ? `<section class="hierarchy-card">${adventureWeightGraph(state.adventures.weights)}</section>` : ''}
    ${hierarchyStageList(goal, 'その他の中目標', true)}
    ${hierarchyCheckpoints(goal)}
    <details class="hierarchy-card hierarchy-extra" data-disclosure="phase-tasks">
      <summary>${maintaining ? '攻略中だけのタスク' : 'クリア後の維持タスク'}</summary>
      ${hierarchyRoutines(goal, { phase: maintaining ? 'growth' : 'keep', preview: true })}
    </details>`;
}

function hierarchyStageList(goal, heading, custom = false) {
  const stages = custom ? goal.stages.filter(stage => stage.target === null) : goal.stages;
  const add = adventureButton('adventure-stage-edit','＋追加',goal.id,'','aria-label="中目標を追加"');
  return `${hierarchyListHeading(heading, add)}
    ${stages.map(stage => {
      const done = stage.actions.filter(item => adventureActionDone(state, item)).length;
      const clear = stageCleared(state, goal, stage);
      return `<button type="button" class="hierarchy-card hierarchy-room" data-action="hierarchy-stage"
        data-goal="${E(goal.id)}" data-id="${E(stage.id)}">
        <span class="row between"><strong>${E(stage.name)}</strong><span aria-hidden="true" class="${clear ? 'hierarchy-green' : 'muted'}">${clear ? '✓ CLEAR' : '›'}</span></span>
        ${hierarchyMeter(clear ? 100 : hierarchyRatio(done, stage.actions.length),'hierarchy-green','タスクの進捗')}
        <span class="muted">${done} / ${stage.actions.length} タスク達成</span>
      </button>`;
    }).join('')}`;
}

function hierarchyGoalScreen(goal) {
  if (goal.kind === 'weight') return hierarchyWeightScreen(goal);
  const progress = hierarchyGoalProgress(goal);
  const cleaning = goal.template === 'cleaning';
  const maintaining = adventurePhase(state, goal) === 'keep';
  return `<h1 class="hierarchy-title hierarchy-green">${E(cleaning && goal.name === '住環境' ? '全部屋をきれいにする' : goal.name)}</h1>
    <div class="hierarchy-card hierarchy-summary">
      <div class="row between"><strong>${cleaning && !goal.actions.length ? `${progress.stageDone} / ${goal.stages.length} 部屋クリア`
        : `${progress.done} / ${progress.total} 達成`}</strong><span class="muted">${progress.percent}%</span></div>
      ${hierarchyMeter(progress.percent,'hierarchy-green','大目標の進捗')}
      ${adventureButton('adventure-goal-edit','目標の設定',goal.id)}
    </div>
    ${hierarchyStageList(goal, cleaning ? '中目標 · 部屋を選ぶ' : '中目標')}
    ${hierarchyOneTimeTasks(goal)}
    ${maintaining ? '' : hierarchyRoutines(goal)}
    ${hierarchyCheckpoints(goal)}
    <h3 class="hierarchy-section">維持フェーズ</h3>
    <button class="hierarchy-card hierarchy-room" data-action="hierarchy-keep" data-goal="${E(goal.id)}">
      <span class="row between"><strong class="hierarchy-green">${maintaining && cleaning ? 'きれいな住環境を維持する' : '維持タスク'}</strong><span aria-hidden="true">›</span></span>
      <span class="muted">${maintaining ? '毎日・毎週のタスク' : '大目標クリア後に行うタスクを設定できます'}</span>
    </button>
    ${maintaining ? `<details class="hierarchy-card hierarchy-extra" data-disclosure="phase-tasks"><summary>攻略中だけのタスク</summary>
      ${hierarchyRoutines(goal, { phase: 'growth', preview: true })}</details>` : ''}`;
}

function hierarchyStageScreen(goal, stage) {
  const completed = stageCleared(state, goal, stage);
  const archived = state.adventures.awards.some(award => award.goal === goal.id && award.stage === stage.id && award.imported);
  const done = stage.actions.filter(item => adventureActionDone(state, item)).length;
  return `<h1 class="hierarchy-title hierarchy-green">${E(stage.name)}</h1>
    <div class="hierarchy-card hierarchy-summary"><div class="row between"><strong>${done} / ${stage.actions.length} 達成</strong>
      ${completed ? '<span class="hierarchy-green">✓ CLEAR</span>' : ''}</div>
      ${hierarchyMeter(completed ? 100 : hierarchyRatio(done, stage.actions.length),'hierarchy-green','中目標の進捗')}
      ${archived ? '<p class="muted">以前の記録で達成済み</p>' : ''}
      ${adventureButton('adventure-stage-edit',stage.target === null ? '中目標の設定' : '体重ステージの設定',goal.id,stage.id)}
    </div>
    ${hierarchyOneTimeTasks(goal, stage)}
    ${hierarchyCheckpoints(goal,stage)}
    ${!completed && stage.target === null && !stage.actions.length
      ? adventureButton('adventure-complete','中目標を達成',goal.id,stage.id) : ''}
    ${completed ? `<button class="hierarchy-card hierarchy-room" data-action="adventure-open" data-goal="${E(goal.id)}">✓ この中目標を完了　›</button>` : ''}`;
}

function openAdventureDetail(id) {
  if (!findAdventure(id)) return;
  closeSheet();
  hierarchyGoal = id;
  hierarchyStage = '';
  navTo('goal');
}

function hierarchyScreen() {
  const goal = findAdventure(hierarchyGoal);
  if (!goal) return '<p class="muted">目標一覧から選び直してください。</p>';
  if (page === 'stage') {
    const stage = goal.stages.find(item => item.id === hierarchyStage);
    return stage ? hierarchyStageScreen(goal,stage) : hierarchyGoalScreen(goal);
  }
  if (page === 'maintenance') {
    const preview = adventurePhase(state,goal) !== 'keep';
    return `<h1 class="hierarchy-title hierarchy-green">${goal.template === 'cleaning' ? 'きれいな住環境を維持する' : E(goal.name)}</h1>
      ${preview ? '<p class="muted">大目標をクリアすると、ここでタスクを記録できます。</p>' : ''}
      ${hierarchyRoutines(goal,{ phase: 'keep', preview })}`;
  }
  return hierarchyGoalScreen(goal);
}

function standaloneQuestScreen() {
  return `<h1 class="hierarchy-title">従来のクエスト</h1>
    ${[['daily','今日のタスク'],['weekly','今週のタスク'],['once','一度だけのタスク']].map(([kind,label]) =>
      hierarchyTaskGroup(label,state.quests.filter(item=>item.repeat===kind).map(legacyTask))).join('')}`;
}
