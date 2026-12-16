'use strict';

function hierarchyMeter(value, theme, label) {
  return `<div class="hierarchy-meter ${theme}" role="progressbar" aria-label="${E(label)}"
    aria-valuenow="${value}" aria-valuemax="100"><i style="width:${value}%"></i></div>`;
}

function weightLabel(weight) { return `${weight.toFixed(1)} kg`; }

function weightCard(goal) {
  const reading = latestReading(state);
  const { next, mid, complete } = weightProgress(state, goal);
  const { start, target, step, middle } = goal.weight;
  const percent = reading && start !== null
    ? Math.max(0, Math.min(100, Math.round(100 * (start - reading.value) / (start - target)))) : 0;
  const nextText = complete ? '達成済み' : next === null ? '初回記録後に設定' : weightLabel(next);
  const distance = reading && next !== null ? reading.value - next : null;
  const note = distance === null ? '' : distance > 0 ? 'あと ' + weightLabel(distance)
    : next === target ? '' : weightLabel(next) + '未満で更新';
  return `<section class="hierarchy-card diet-card" aria-label="ダイエット">
    <div class="row between">
      <div><div class="muted">現在の体重${reading?.day ? ' · ' + (reading.day === date() ? '今日' : E(reading.day.slice(5).replace('-', '/'))) : ''}</div>
        <strong class="current-weight">${reading ? reading.value.toFixed(1) + ' <small>kg</small>' : '未記録'}</strong>
      </div>
      <button class="btn primary" data-action="adventure-weigh">${I('plus')} 体重を記録</button>
    </div>
    ${hierarchyMeter(percent, 'hierarchy-pink', '長期目標までの進捗')}
    <dl class="diet-goals">
      <dt>短期目標</dt><dd class="hierarchy-pink"><strong>${nextText}</strong><small>${note}</small></dd>
      <dt>中期目標</dt><dd>${mid != null ? weightLabel(mid) : middle.length ? '達成済み' : '未設定'}</dd>
      <dt>長期目標</dt><dd>${weightLabel(target)}${complete ? '<small class="hierarchy-green">達成済み</small>' : ''}</dd>
    </dl>
    <div class="row between goal-footer"><span class="muted">短期目標は${weightLabel(step)}刻み</span>
      <button class="edit-goals" data-action="adventure-goal-edit">${I('edit')} 目標の設定</button></div>
  </section>`;
}

function adventureHome() {
  const goal = dietGoal(state);
  const xp = total();
  const title = adventureTitles(state).find(([id, , available]) => available && state.adventures.title === id);
  return `${weightCard(goal)}
    <section class="level-strip" aria-label="プレイヤー">
      <strong class="gold">Lv. ${lv(xp, 200)}</strong>
      ${hierarchyMeter(Math.max(0, xp % 200) / 2, '', 'レベル進捗')}
      <span class="${xp < 0 ? 'xp-loss' : ''}">${xp < 0 ? '累計 ' + signedXp(xp) : xp % 200 + ' / 200 XP'}</span>
    </section>
    ${title ? `<span class="gold">${E(title[1])}</span>` : ''}
    ${dietTasks(goal)}`;
}
