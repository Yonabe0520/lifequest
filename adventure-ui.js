'use strict';

function adventureButton(action, label, goal, id = '', extras = '') {
  return `<button class="btn" type="button" data-action="${action}" data-goal="${E(goal)}" data-id="${E(id)}" ${extras}>${label}</button>`;
}

function adventureTools(goal, id, stage = '') {
  return `<div class="adventure-tools">
    ${adventureButton('adventure-copy', '複製', goal.id, id, `data-stage="${E(stage)}"`)}
    ${adventureButton('adventure-delete', '削除', goal.id, id, `data-stage="${E(stage)}"`)}
  </div>`;
}

function routineCandidates(data, day) {
  const all = [];
  const occurrences = new Set();
  for (const goal of data.adventures.goals) {
    for (const routine of activeAdventureRoutines(data, goal)) {
      const meta = routineDetails(data, routine, day);
      if (occurrences.has(meta.occurrence)) continue;
      occurrences.add(meta.occurrence);
      all.push({
        goal, item: routine, occurrence: meta.occurrence, done: meta.done,
        ready: routine.rule === 'scale' || routineReady(data, routine, day),
        xp: meta.legacy?.xp ?? routine.xp,
      });
    }
  }
  for (const item of data.quests.filter(q => q.type === 'side' && q.repeat !== 'once')) {
    const occurrence = routineOccurrence(item.id, item.repeat, day);
    if (!occurrences.has(occurrence)) all.push({
      item, occurrence, done: recordedQuestDone(data, item, day), ready: true, xp: item.xp,
    });
  }
  return all;
}

function adventureCompleteButton(candidate, { large = false } = {}) {
  const { item, goal, occurrence } = candidate;
  if (candidate.done) return '<span class="tag green">達成済み</span>';
  if (candidate.ready === false) return '<span class="tag">条件待ち</span>';
  const action = item.rule === 'scale' ? 'adventure-weigh' : goal ? 'adventure-complete' : 'complete';
  const label = item.rule === 'scale' ? '体重を記録' : large ? '達成する' : '達成';
  return `<button class="btn ${large ? 'primary wide' : ''}" type="button" data-action="${action}"
    data-goal="${E(goal?.id)}" data-id="${E(item.id)}" data-occurrence="${E(occurrence)}"
    aria-label="${E(item.rule === 'scale' ? '体重を記録' : `達成 ${item.name}`)}">${label}</button>`;
}

function homeRoutineRow(candidate) {
  const { item } = candidate;
  const detail = item.rule === 'strength' ? `今週 ${Math.min(3, trainingDays(state, date()))}/3 日 · ` : '';
  return `<div class="adventure-row">
    <div class="grow"><h3>${E(item.name)}</h3><p class="muted">${detail}+${candidate.xp} XP</p></div>
    ${adventureCompleteButton(candidate)}
  </div>`;
}

function homeRoutinePanel(title, candidates, empty) {
  const done = candidates.filter(item => item.done);
  const pending = candidates.filter(item => !item.done);
  const hidden = [...pending.slice(3), ...done];
  return `<section aria-label="${title}">
    <div class="section"><h2>${title}</h2><span class="tag">${done.length}/${candidates.length}</span></div>
    <div class="panel">
      ${candidates.length ? `<progress class="adventure-progress" value="${done.length}" max="${candidates.length}" aria-label="${title}の進捗"></progress>
        ${pending.slice(0, 3).map(homeRoutineRow).join('')}
        ${hidden.length ? `<details class="adventure-more"><summary>残りの項目・達成済み（${hidden.length}）</summary>
          ${hidden.map(homeRoutineRow).join('')}</details>` : ''}`
        : `<p class="muted">${empty}</p>`}
    </div>
  </section>`;
}

function adventureGoalRow(goal) {
  const phase = adventurePhase(state, goal);
  const cleared = goal.stages.filter(stage => stageCleared(state, goal, stage)).length;
  return `<div class="adventure-row">
    <div class="grow"><h3>${E(goal.name)}</h3><p class="muted">${adventurePhases[phase]} · 中目標 ${cleared}/${goal.stages.length}</p></div>
    ${adventureButton('adventure-open', '開く', goal.id, '', `aria-label="${E(goal.name)}を開く"`)}
  </div>`;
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
    <svg role="img" aria-label="体重推移、${E(rows[0][0])}から${E(rows.at(-1)[0])}、${rows[0][1]}から${rows.at(-1)[1]} kg"
      viewBox="0 0 300 94">
      <path d="M10 8H290 M10 46H290 M10 84H290" stroke="#414451" fill="none"/>
      <polyline points="${points.map(point => point.join(',')).join(' ')}" fill="none" stroke="var(--gold)" stroke-width="2.5"/>
      ${points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="var(--gold)"/>`).join('')}
    </svg>
    <div class="row between muted"><span>${rows[0][1]} kg · ${E(rows[0][0].slice(5))}</span>
      <span>${rows.at(-1)[1]} kg · ${E(rows.at(-1)[0].slice(5))}</span></div>
    <details class="adventure-more"><summary>体重の記録</summary>
      ${[...rows].reverse().map(([day, value]) => `<p class="muted">${E(day)} · ${value} kg</p>`).join('')}
    </details>
  </figure>`;
}

function adventureWeightPanel(goal) {
  const average = weightAverage(state.adventures.weights, date());
  const config = goal.weight;
  const stage = currentAdventureStage(state, goal);
  const progress = average.value === null ? null : Math.max(0, Math.min(100,
    Math.round((config.start - average.value) / (config.start - config.target) * 100)));
  const next = stage?.target == null || average.value === null ? null : Math.max(0, stage.target - average.value);
  return `<section class="adventure-block">
    <h3>体重の記録</h3>
    <p class="muted">${config.start} kgから ${config.target} kgへ</p>
    ${average.value === null ? `<p class="muted">直近7日間の記録 ${average.days}/7日。7日揃うと平均を表示します。</p>`
      : `<p>7日間平均 <strong>${average.value.toFixed(2)} kg</strong> · 最終目標への進捗 ${progress}%</p>
        <progress class="adventure-progress" value="${progress}" max="100" aria-label="最終目標への進捗"></progress>
        ${next === null ? '' : `<p class="muted">次の中目標まで ${next.toFixed(2)} kg</p>`}`}
    ${adventureButton('adventure-weigh', '今日の体重を記録', goal.id)}
    ${adventureWeightGraph(state.adventures.weights)}
  </section>`;
}

function adventureStageRow(goal, stage) {
  const cleared = stageCleared(state, goal, stage);
  const active = adventurePhase(state, goal) === 'growth' && stage === currentAdventureStage(state, goal);
  const archived = stage.actions.filter(action => adventureActionDone(state, action));
  const available = stage.actions.filter(action => !adventureActionDone(state, action));
  const row = item => `<div class="adventure-item">
      <div class="adventure-row">
        <div class="grow"><h3>${E(item.name)}</h3>${item.desc ? `<p class="muted">${E(item.desc)}</p>` : ''}<p class="muted">+${item.xp} XP</p></div>
        ${active || adventureActionDone(state, item) ? adventureCompleteButton({ goal, item, done: adventureActionDone(state, item) }) : ''}
      </div>
      <div class="adventure-tools">${adventureButton('adventure-item-edit', '編集', goal.id, item.id, `data-stage="${stage.id}"`)}
        ${adventureTools(goal, item.id, stage.id)}</div>
    </div>`;
  return `<details class="adventure-block" ${active ? 'open' : ''}>
    <summary><strong>${E(stage.name)}</strong> <span class="muted">${cleared ? '達成済み' : `${archived.length}/${stage.actions.length}`}</span></summary>
    ${stage.due ? `<p class="muted">期限 ${E(stage.due)}</p>` : ''}
    ${available.map(row).join('')}
    ${archived.length ? `<details class="adventure-more"><summary>達成済みアクション（${archived.length}）</summary>
      ${archived.map(row).join('')}</details>` : ''}
    ${active && stage.target === null && !stage.actions.length
      ? adventureButton('adventure-complete', '中目標を達成', goal.id, stage.id) : ''}
    <div class="adventure-tools">
      ${adventureButton('adventure-stage-edit', '中目標を編集', goal.id, stage.id)}
      ${adventureButton('adventure-item-edit', 'アクションを追加', goal.id, '', `data-stage="${stage.id}"`)}
      ${adventureButton('adventure-bulk', '一括追加', goal.id, stage.id)}
    </div>${adventureTools(goal, stage.id, stage.id)}
  </details>`;
}

function openAdventureDetail(id) {
  const goal = findAdventure(id);
  if (!goal) return;
  const phase = adventurePhase(state, goal);
  const activeRoutines = activeAdventureRoutines(state, goal);
  const incomplete = goal.stages.filter(stage => !stageCleared(state, goal, stage));
  const archived = goal.stages.filter(stage => stageCleared(state, goal, stage));
  openSheet(goal.name, `
    <p><span class="tag gold">${adventurePhases[phase]}フェーズ</span></p>
    ${goal.due ? `<p>${planCountdown(goal.due)}</p>` : ''}
    ${goal.kind === 'weight' ? adventureWeightPanel(goal) : ''}
    <section class="adventure-block">
      <div class="row between"><h3>中目標</h3>${adventureButton('adventure-stage-edit', '追加', id)}</div>
      ${incomplete.map(stage => adventureStageRow(goal, stage)).join('')}
      ${archived.length ? `<details class="adventure-more"><summary>達成済みの中目標（${archived.length}）</summary>
        ${archived.map(stage => adventureStageRow(goal, stage)).join('')}</details>` : ''}
      ${!goal.stages.length ? '<p class="muted">中目標を追加して、アクションを設定します。</p>' : ''}
    </section>
    <section class="adventure-block">
      <div class="row between"><h3>ルーティン</h3>${adventureButton('adventure-item-edit', '追加', id)}</div>
      ${goal.routines.map(item => {
        const active = activeRoutines.includes(item);
        const details = routineDetails(state, item, date());
        return `<div class="adventure-item">
          <div class="adventure-row"><div class="grow"><h3>${E(item.name)}</h3>
            <p class="muted">${item.repeat === 'daily' ? '毎日' : '毎週'} · ${adventurePhases[item.phase]}</p>
            ${adventureRoutineDescription(goal, item) ? `<p class="muted">${E(adventureRoutineDescription(goal, item))}</p>` : ''}</div>
            ${active ? adventureCompleteButton({ goal, item, done: details.done, occurrence: details.occurrence,
              ready: item.rule === 'scale' || routineReady(state, item, date()) }) : '<span class="tag">開始前</span>'}</div>
          <div class="adventure-tools">${adventureButton('adventure-item-edit', '編集', goal.id, item.id)}
            ${adventureTools(goal, item.id)}</div></div>`;
      }).join('')}
    </section>
    <div class="adventure-tools">
      ${adventureButton('adventure-goal-edit', '大目標を編集', id)}
      ${adventureTools(goal, id)}
    </div>`);
}

function openAdventureWeigh(id) {
  openSheet('今日の体重を記録', `
    <form id="adventure-weigh-form" data-goal="${E(id)}" class="goal-form">
      <p class="muted">日本時間 ${date()} の記録。同じ日の入力は最新の値に更新されます。</p>
      ${adventureField('weight', '体重（kg）', state.adventures.weights[date()], 'type="number" min="1" max="999.9" step="0.1" inputmode="decimal" required')}
      <button class="btn primary wide" type="submit">体重を保存</button>
    </form>`);
}
