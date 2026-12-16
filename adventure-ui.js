'use strict';

function hierarchyTask({ name, xp, entry, disabled, action, id, goal, occurrence = '', sets, progress }) {
  const edit = `<button class="hierarchy-taskedit" type="button" aria-label="${E(name)}の編集"
    data-action="adventure-item-edit" data-id="${E(id)}"
    data-goal="${E(goal)}">編集</button>`;
  if (progress) {
    const { met, missing, count, target, unit, names } = progress;
    const status = met ? '✓ 達成' : missing && !names.length ? '未設定' : 'あと ' + (target - count).toLocaleString('ja-JP') + unit;
    const claim = xp > 0 ? signedXp(xp) + ' を受け取る' : xp < 0 ? signedXp(xp) + ' を反映する' : '達成を記録する';
    return `<div class="hierarchy-taskrow weekly-row">
      <div class="row between"><strong class="hierarchy-taskname">${E(name)}</strong>${edit}</div>
      <div class="row between weekly-count">
        <strong>${E(weeklyFraction(progress))}</strong>
        <span class="weekly-status ${met ? 'hierarchy-green' : 'gold'}">${E(status)}</span>
      </div>
      ${hierarchyMeter(Math.min(100, Math.round(100 * count / target)), met ? 'hierarchy-green' : '', E(name) + 'の週間進捗')}
      <p class="weekly-label muted">${E(progress.label)} · ${E(names.join('、') || '連動するタスクがありません')}</p>
      ${missing ? '<p class="weekly-label gold">「編集」で集計するタスクと単位を確認してください。</p>' : ''}
      ${entry ? `<p class="weekly-label hierarchy-green">今週は${entry.xp > 0 ? '受取済み' : '記録済み'} · ${signedXp(entry.xp)}</p>`
        : met ? `<button class="btn wide weekly-claim ${xp < 0 ? 'xp-loss' : 'primary'}"
            data-action="adventure-complete" data-id="${E(id)}" data-goal="${E(goal)}" data-occurrence="claim:${E(occurrence)}">${claim}</button>`
        : `<p class="weekly-label muted">達成後に手動で反映 · ${signedXp(xp)}</p>`}
    </div>`;
  }
  if (sets) {
    const quantity = sets.unit && sets.quantity !== null
      ? ` · ${sets.quantity.toLocaleString('ja-JP')}${E(sets.unit)}` : '';
    const size = sets.unit ? `（${sets.size.toLocaleString('ja-JP')}${E(sets.unit)}）` : '';
    return `<div class="hierarchy-taskrow hierarchy-sets">
      <div class="row between"><strong class="hierarchy-taskname">${E(name)}</strong>${edit}</div>
      <div class="row between set-status">
        <span>${sets.period} ${sets.count}セット${quantity}</span>
        <span class="hierarchy-xp${sets.xp < 0 ? ' xp-loss' : ''}">合計 ${signedXp(sets.xp)}</span>
      </div>
      <div class="row between">
        <span class="muted">1セット${size}<br><span class="hierarchy-xp${xp < 0 ? ' xp-loss' : ''}">${signedXp(xp)}</span></span>
        <div class="row hierarchy-set-controls">
          <button class="btn" type="button" aria-label="${E(name)}の最後の1セットを取り消す"
            data-action="task-undo" data-id="${E(sets.last?.id)}" ${sets.last ? '' : 'disabled'}>−1</button>
          <button class="btn" type="button" aria-label="${E(name)}を1セット記録する" ${disabled ? 'disabled' : ''}
            data-action="${action}" data-goal="${E(goal)}" data-id="${E(id)}" data-occurrence="${E(sets.expected)}">＋1セット</button>
        </div>
      </div>
    </div>`;
  }
  const done = Boolean(entry);
  return `<div class="hierarchy-taskrow">
    <button class="hierarchy-task" type="button" aria-label="${E(name)}" aria-pressed="${done}"
      data-action="${done ? 'task-undo' : action}" data-id="${E(entry?.id ?? id)}" data-goal="${E(goal)}"
      data-occurrence="${E(occurrence)}" ${disabled && !done ? 'disabled' : ''}
      ${done ? 'aria-description="もう一度押すと達成を取り消します"' : ''}>
      <span class="hierarchy-check" aria-hidden="true">${done ? '✓' : ''}</span>
      <span class="hierarchy-tasktext"><span class="hierarchy-taskname">${E(name)}</span>
        ${done ? '<small class="muted">タップで取り消し</small>' : ''}</span>
      <span class="hierarchy-xp${xp < 0 ? ' xp-loss' : ''}">${signedXp(xp)}</span>
    </button>
    ${edit}
  </div>`;
}

function hierarchyListHeading(label, add = '') {
  return `<div class="hierarchy-section row between"><h2>${E(label)}</h2>${add}</div>`;
}

function hierarchyTaskGroup(label, tasks, add = '', description = '') {
  if (!tasks.length && !add) return '';
  return `<section aria-label="${E(label)}">${hierarchyListHeading(label, add)}
    ${description ? `<p class="muted hierarchy-list-note">${E(description)}</p>` : ''}
    ${tasks.length ? `<div class="hierarchy-card hierarchy-tasklist">${tasks.map(hierarchyTask).join('')}</div>` : ''}</section>`;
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
        min="1" max="999.9" step="0.1" required placeholder="0.0" value="${state.adventures.weights[date()] ?? ''}">
      <span>kg</span><button class="btn primary" type="submit">記録する</button>
    </div>
    <p class="muted">日本時間 ${date()}。同じ日の記録は更新されます。</p>
  </form>`;
}

function openAdventureWeigh() {
  const goal = dietGoal(state);
  if (goal?.kind === 'weight') openSheet('今日の体重を記録', hierarchyWeightField(goal));
}

function dietTasks(goal) {
  const day = date();
  return [['daily', '今日のタスク'], ['weekly', '今週のタスク']].map(([repeat, label]) => {
    const tasks = goal.routines.filter(item => item.repeat === repeat).map(item => {
      const { entry, occurrence, sets } = routineDetails(state, item, day);
      if (item.weekly) {
        const progress = weeklyProgress(state, goal, item.weekly, day);
        progress.names = progress.sources.map(source => adventureTaskName(goal, source));
        return { name: item.name, xp: item.xp, entry, id: item.id, goal: goal.id, occurrence, progress };
      }
      const needed = !entry && item.rule === 'average' ? ` · ${weightAverage(state.adventures.weights, day).days}/7日` : '';
      return { name: adventureTaskName(goal, item) + needed, xp: item.xp, entry, sets,
        disabled: item.rule !== 'scale' && !routineReady(state, item, day),
        action: item.rule === 'scale' && !(sets && routineReady(state, item, day)) ? 'adventure-weigh' : 'adventure-complete',
        id: item.id, goal: goal.id, occurrence };
    });
    const add = `<button class="add-task" data-action="adventure-item-edit" data-repeat="${repeat}"
      aria-label="${label}を追加">＋ 追加</button>`;
    const start = tokyoWeek(day);
    const range = start.slice(5).replace('-', '/') + '（月）〜 ' + shiftDay(start, 6).slice(5).replace('-', '/') + '（日）';
    return hierarchyTaskGroup(label, tasks, add, !tasks.length ? '「＋ 追加」からタスクを登録できます。'
      : repeat === 'weekly' ? range : '');
  }).join('');
}

function weightHistory() {
  const weights = state.adventures.weights;
  const average = weightAverage(weights, date());
  const readings = Object.entries(weights).sort(([a],[b]) => b.localeCompare(a));
  return `<h1 class="hierarchy-title">体重推移</h1>
    <section class="hierarchy-card hierarchy-summary">
      <span class="muted">直近7日間の平均体重</span>
      <strong class="hierarchy-metric">${average.value === null ? average.days + ' / 7 日分の記録' : weightLabel(average.value)}</strong>
      ${adventureWeightGraph(weights)}
      <button class="btn primary wide" data-action="adventure-weigh">今日の体重を記録</button>
    </section>
    <h2 class="hierarchy-section">測定履歴</h2>
    <section class="hierarchy-card">${readings.map(([day, value]) =>
      `<div class="adventure-row between"><span class="muted">${E(day)}</span><strong>${weightLabel(value)}</strong></div>`).join('')
      || '<p class="muted">体重を記録すると、ここに表示されます。</p>'}</section>`;
}
