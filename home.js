'use strict';

function hierarchyMeter(value, theme, label) {
  return `<div class="hierarchy-meter ${theme}" role="progressbar" aria-label="${E(label)}"
    aria-valuenow="${value}" aria-valuemax="100"><i style="width:${value}%"></i></div>`;
}

function hierarchyLabels(values) {
  return `<dl class="hierarchy-labels">${['長期','中期','短期'].map((label, index) =>
    `<dt>${label}</dt><dd>${E(values[index] || '未設定')}</dd>`).join('')}</dl>`;
}

function hierarchyRatio(count, total) {
  return total ? Math.round(100 * count / total) : 0;
}

function hierarchyGoalProgress(goal) {
  const stageDone = goal.stages.filter(stage => stageCleared(state, goal, stage)).length;
  const direct = goal.actions ?? [];
  const done = stageDone + direct.filter(item => adventureActionDone(state, item)).length;
  return {
    stageDone, done, total: goal.stages.length + direct.length,
    percent: hierarchyRatio(done, goal.stages.length + direct.length),
  };
}

function weightLabel(weight) { return `${weight.toFixed(1)} kg`; }

function hierarchyWeightInfo(goal) {
  const average = weightAverage(state.adventures.weights, date());
  const latest = Object.entries(state.adventures.weights).filter(([day]) => day <= date())
    .sort(([dayA], [dayB]) => dayB.localeCompare(dayA))[0]?.[1] ?? state.mainGoals.weight.current;
  const next = goal.stages.find(stage => stage.target !== null && !stageCleared(state, goal, stage))?.target ?? null;
  const mid = nextMiddleWeight(state, goal);
  const cleared = goal.stages.filter(stage => stage.target !== null && stageCleared(state, goal, stage)).length;
  const total = goal.stages.filter(stage => stage.target !== null).length;
  const current = average.value ?? latest;
  const percent = goal.weight.start !== null && current !== null
    ? Math.max(0, Math.min(100, Math.round(100 * (goal.weight.start - current) / (goal.weight.start - goal.weight.target))))
    : hierarchyRatio(cleared, total);
  return {
    average, latest, next, mid, cleared, total, percent,
    labels: [`${weightLabel(goal.weight.target)}に到達する`, mid === null ? '達成済み' : `${weightLabel(mid)}に到達する`,
      next === null ? '健康的な体重を維持する' : `${weightLabel(next)}に到達する`],
  };
}

function hierarchyGoalCard(goal) {
  const weight = goal.kind === 'weight';
  const cleaning = goal.template === 'cleaning';
  const phase = adventurePhase(state, goal);
  const theme = weight ? 'hierarchy-pink' : 'hierarchy-green';
  const progress = hierarchyGoalProgress(goal);
  const stage = currentAdventureStage(state, goal);
  const short = (stage?.checkpoints ?? []).find(item => !item.done)?.name ??
    (goal.checkpoints ?? []).find(item => !item.done)?.name ??
    (stage?.actions ?? goal.actions ?? []).find(item => !adventureActionDone(state, item))?.name;
  const info = weight ? hierarchyWeightInfo(goal) : null;
  const measure = weight ? info.average.value ?? info.latest : null;
  const unitCount = cleaning && !goal.actions.length
    ? `${progress.stageDone} / ${goal.stages.length} 部屋`
    : `${progress.done} / ${progress.total} 達成`;
  const stateLabel = phase === 'keep' ? '維持フェーズ' : weight
    ? info.average.value === null ? '最新の体重' : '7日平均' : '攻略フェーズ';
  const long = goal.long || (cleaning ? 'きれいな住環境を維持する' : goal.name);
  const labels = weight ? info.labels : [long,
    cleaning ? `全${goal.stages.length}部屋の掃除を完了する` : stage?.name || (phase === 'keep' ? '達成済み' : '中目標を設定'),
    phase === 'keep' ? '維持ルーティンを続ける' : cleaning ? stage?.name ?? short : short ?? stage?.name];
  if (weight && goal.long) labels[0] = goal.long;
  const final = weight ? `目標 ${weightLabel(goal.weight.target)}` : cleaning ? '全部屋をきれいにする' : goal.name;
  return `<button class="hierarchy-card hierarchy-goal" type="button" data-action="adventure-open" data-goal="${E(goal.id)}">
    <span class="row between"><strong class="${theme}">${I(weight ? 'heart' : cleaning ? 'home' : 'quest')} ${E(goal.name)}</strong><span aria-hidden="true">›</span></span>
    <span class="hierarchy-metric">${weight ? measure === null ? '未記録' : weightLabel(measure) : unitCount}</span>
    <span class="muted">${E(final)} · ${E(stateLabel)}</span>
    ${hierarchyMeter(info?.percent ?? progress.percent, theme, '目標達成率')}
    ${hierarchyLabels(labels)}
  </button>`;
}

function adventureHome() {
  const xp = total();
  const goals = [...state.adventures.goals].sort((a,b) => Number(b.kind === 'weight') - Number(a.kind === 'weight'));
  return `<section class="hierarchy-card hierarchy-player" aria-label="プレイヤー">
    <div class="row between"><strong>Lv. ${lv(xp,200)}</strong><span class="gold">${xp % 200} / 200 XP</span></div>
    ${hierarchyMeter(xp % 200 / 2, '', 'レベル進捗')}
    <span class="sr">累積 ${xp} XP</span>
    ${adventureTitles(state).filter(([id, , available]) => available && state.adventures.title === id).map(([, name]) => `<span class="gold">${E(name)}</span>`).join('')}
  </section>
  <div class="hierarchy-section row between"><h2>進行中の目標</h2></div>
  ${goals.map(hierarchyGoalCard).join('')}
  <button class="btn wide" data-action="adventure-add">新しい目標を追加</button>`;
}
