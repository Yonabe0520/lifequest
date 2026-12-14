'use strict';

const defaultWeightTarget = 75;
const weightTracks = [
  { id: 'food', name: '食事', stats: ['food', 'health'] },
  { id: 'exercise', name: '運動', stats: ['exercise', 'strength'] },
  { id: 'sleep', name: '睡眠', stats: ['sleep', 'rest'] },
];
const baseQuestXp = 20;
const baseQuestIds = ['calorie-goal', 'walk-10000', 'sleep-seven-hours'];

function normalizeBaseXp(data) {
  if (!data.balancedBaseXp) {
    data.quests = data.quests.map(quest =>
      baseQuestIds.includes(quest.id) && quest.type === 'side' && quest.xp === 10
        ? { ...quest, xp: baseQuestXp } : quest);
    data.balancedBaseXp = true;
  }
  return data;
}

function weightTrack(statId) {
  return weightTracks.find(track => track.stats.includes(statId));
}

function storedWeight(value, minimum = 1) {
  return Number.isFinite(value) && value >= minimum && value <= 999.9
    && Math.round(value * 10) / 10 === value ? value : null;
}

function readingPoint(weight, now = new Date()) {
  return { weight, at: now.getTime(), day: date(now) };
}

function storedPoint(point) {
  return storedWeight(point?.weight) !== null && Number.isSafeInteger(point.at)
    && point.at > 0 && storedGoalDate(point.day) ? point : null;
}

function normalizeWeight(saved) {
  const current = storedWeight(saved?.current);
  const target = storedWeight(saved?.target) ?? defaultWeightTarget;
  const next = storedWeight(saved?.next, target);
  const cleared = storedGoalDate(saved?.cleared);
  const checkpoints = Array.isArray(saved?.checkpoints) ? saved.checkpoints.filter(record =>
    storedPoint(record?.start) && storedPoint(record?.end) &&
    storedWeight(record.target) !== null &&
    Number.isSafeInteger(record.days) && record.days >= 0 &&
    weightTracks.every(track => Number.isSafeInteger(record.xp?.[track.id]) && record.xp[track.id] >= 0)
  ) : [];
  const start = storedPoint(saved?.start) ?? (current !== null ? readingPoint(current) : null);
  return {
    target,
    current,
    previous: storedWeight(saved?.previous),
    next: !cleared && current !== null && next !== null && next < current ? next : null,
    cleared,
    start,
    checkpoints,
  };
}

function weightIntervalXp(start, end = null) {
  const xp = { food: 0, exercise: 0, sleep: 0 };
  if (!start) return xp;
  for (const entry of state.log) {
    const track = weightTrack(entry.stat);
    if (!track || (entry.type ?? state.quests.find(quest => quest.id === entry.quest)?.type) === 'main') continue;
    const inInterval = Number.isFinite(entry.time)
      ? entry.time > start.at && (!end || entry.time <= end.at)
      : entry.day > start.day && (!end || entry.day <= end.day);
    if (inInterval) xp[track.id] += entry.xp;
  }
  return xp;
}

function weightXpSummary(points) {
  const total = weightTracks.reduce((combined, track) => combined + points[track.id], 0);
  return `<strong>${total} XP</strong> · ${weightTracks.map(track => `${track.name} ${points[track.id]}`).join(' / ')}`;
}

function weightGoalName(progress = state.mainGoals.weight) {
  return `${progress.target}kg達成`;
}

function weightSummary(progress) {
  if (progress.current === null) return '体重を記録して、最初の区間を始めましょう。';
  if (progress.cleared) return `達成日 ${E(progress.cleared)} · 最新 ${progress.current} kg`;
  const remaining = Math.max(0, Math.round((progress.current - progress.target) * 10) / 10);
  return `現在 ${progress.current} kg · ${progress.target} kgまであと ${remaining} kg`;
}

function weightIntervalSummary(progress) {
  if (!progress.start || progress.cleared) return '';
  const next = progress.next ?? progress.target;
  const remaining = Math.max(0, Math.round((progress.current - next) * 10) / 10);
  return `<p><strong>${progress.start.weight} → ${next} kg</strong> · 区間の残り ${remaining} kg</p>
    <p class="muted">区間で獲得 ${weightXpSummary(weightIntervalXp(progress.start))}</p>`;
}

function checkpointSummary(record) {
  return `<div class="weight-checkpoint">
    <strong>${record.start.weight} → ${record.target} kg</strong>
    <p class="muted">${E(record.end.day)} · ${record.days === 0 ? '当日' : `${record.days}日`}
      ${record.end.weight === record.target ? '' : ` · 記録 ${record.end.weight} kg`}</p>
    <p>${weightXpSummary(record.xp)}</p>
  </div>`;
}

function weightGoalForm() {
  const progress = state.mainGoals.weight;
  const latest = progress.checkpoints.at(-1);
  const availableNext = !progress.cleared && progress.current !== null && progress.current > progress.target;
  openSheet(weightGoalName(progress), `
    <p class="muted">${weightSummary(progress)}</p>
    ${weightIntervalSummary(progress)}
    <form class="goal-form" id="weight-entry-form">
      <div class="field"><label for="goal-weight">今日の体重（kg）</label>
        <input id="goal-weight" name="current" type="number" inputmode="decimal" min="1" max="999.9"
          step="0.1" value="${progress.current ?? ''}" required>
      </div>
      <button class="btn primary wide" type="submit">体重を記録</button>
    </form>
    ${latest ? `<section class="weight-section" aria-label="直前の到達">
      <h3>直前の到達</h3>${checkpointSummary(latest)}
    </section>` : ''}
    ${availableNext ? `<form class="goal-form weight-section" id="weight-target-form">
      <div class="field"><label for="goal-weight-next">次の目標体重（kg）</label>
        <input id="goal-weight-next" name="target" type="number" inputmode="decimal" min="${progress.target}" max="999.9"
          step="0.1" value="${progress.next ?? ''}" placeholder="例：77.5" required>
      </div>
      <button class="btn wide" type="submit">次の目標を設定</button>
    </form>` : ''}
    ${progress.checkpoints.length > 1 ? `<details class="weight-section">
      <summary>これまでの区間</summary>
      ${progress.checkpoints.slice(0, -1).reverse().map(checkpointSummary).join('')}
    </details>` : ''}
    ${latest || progress.cleared ? `<button class="ghost danger wide" data-action="undo-weight-goal">
      ${latest ? '直前の到達を取り消す' : `${weightGoalName(progress)}の記録を取り消す`}
    </button>` : ''}
  `);
}

function saveWeightProgress(progress) {
  const next = { ...state, mainGoals: { ...state.mainGoals, weight: progress } };
  if (!save(next)) return false;
  state = next;
  render();
  return true;
}

function recordWeight(form) {
  const current = storedWeight(Number(new FormData(form).get('current')));
  if (current === null) return;
  const before = state.mainGoals.weight;
  const end = readingPoint(current);
  const progress = {
    ...before,
    current,
    previous: current === before.current ? before.previous : before.current,
    start: before.start ?? end,
  };
  const target = before.next ?? before.target;
  const reached = !before.cleared && current <= target;
  if (reached && before.start) {
    const days = Math.max(0, (Date.parse(end.day) - Date.parse(before.start.day)) / 86400000);
    const record = { start: before.start, end, target, days, xp: weightIntervalXp(before.start, end) };
    progress.checkpoints = [...before.checkpoints, record];
    progress.start = end;
    progress.next = null;
  }
  if (reached && current <= before.target) progress.cleared = end.day;
  if (!saveWeightProgress(progress)) return;
  if (reached || before.current === null) weightGoalForm();
  else {
    closeSheet();
    document.querySelector('[data-action="review-goal"][data-id="weight"]')?.focus({ preventScroll: true });
  }
  toast(reached ? progress.cleared ? `メイン達成 · ${weightGoalName(progress)}` : `${target} kgに到達` : '体重を記録しました');
}

function setWeightTarget(form) {
  const progress = state.mainGoals.weight;
  const target = storedWeight(Number(new FormData(form).get('target')), progress.target);
  if (target === null || progress.cleared || !progress.start
      || target >= Math.min(progress.current, progress.start.weight)) {
    toast('今の体重と区間の開始時より小さい目標を入力してください。', false);
    return;
  }
  if (!saveWeightProgress({ ...progress, next: target })) return;
  closeSheet();
  document.querySelector('[data-action="review-goal"][data-id="weight"]')?.focus({ preventScroll: true });
  toast(`次の目標を ${target} kgに設定しました`);
}

function undoWeightGoal() {
  const progress = state.mainGoals.weight;
  const record = progress.checkpoints.at(-1);
  const lastIsMain = progress.cleared && (!record || record.end.weight > progress.target);
  if (!record && !progress.cleared) return;
  if (!confirm('この到達記録を取り消しますか？ サブクエストの達成とXPは残ります。')) return;
  const next = lastIsMain ? { ...progress, cleared: null } : {
    ...progress,
    current: progress.current === record.end.weight ? progress.previous ?? record.start.weight : progress.current,
    previous: null,
    start: record.start,
    next: record.target <= progress.target ? null : record.target,
    checkpoints: progress.checkpoints.slice(0, -1),
    cleared: null,
  };
  if (saveWeightProgress(next)) weightGoalForm();
}
