'use strict';

function questTransaction(task) {
  const run = () => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) state = validate(JSON.parse(raw));
    } catch {
      toast('端末の保存データを読み込めませんでした。', false);
      return;
    }
    task();
  };
  if (navigator.locks?.request) {
    navigator.locks.request('lifequest-save', run).catch(() => toast('保存できませんでした。', false));
  } else run();
}

function adventureTitles(data) {
  const awards = data.adventures.awards;
  return [
    ['stage', '攻略の第一歩', awards.some(award => award.kind === 'stage')],
    ['keeper', '暮らしの守り手', awards.some(award => award.kind === 'goal')],
    ['three', '小さな積み重ね', data.log.some(entry => entry.occurrence?.startsWith?.('bonus:'))],
  ];
}

function setAdventureTitle(id) {
  if (id && !adventureTitles(state).some(([key, , available]) => key === id && available)) return;
  const next = { ...state, adventures: { ...state.adventures, title: id } };
  if (save(next)) { state = next; render(); }
}

function adventureAwardsHtml() {
  const titles = adventureTitles(state);
  const awards = state.adventures.awards.filter(a => a.goal === dietGoal(state).id && (a.target != null || a.kind === 'goal')).reverse();
  return `<div class="section"><h2>称号</h2></div>
    <section class="panel">
      <div class="field"><label for="adventure-title">装備する称号</label>
        <select id="adventure-title">
          <option value="">なし</option>
          ${titles.filter(([, , available]) => available).map(([id, name]) =>
            `<option value="${id}" ${state.adventures.title === id ? 'selected' : ''}>${name}</option>`).join('')}
        </select>
      </div>
    </section>
    <div class="section"><h2>体重目標の実績</h2></div>
    <section class="panel">${awards.length ? awards.map(award => `<div class="adventure-row">
      <div class="grow"><h3>${E(award.name)}</h3><p class="muted">${E(award.day)} · ${award.kind === 'goal' ? '長期目標' : '短期目標'}</p></div>
      <span class="tag gold">クリア</span></div>`).join('') : '<p class="muted">クリアした目標と日付が残ります。</p>'}</section>`;
}

function questReceipt(previous, next, label, statId, quick = false) {
  if (!save(next)) return;
  const oldLevel = lv(sum(previous.log), 200);
  const newLevel = lv(sum(next.log), 200);
  const xp = sum(next.log) - sum(previous.log);
  const oldStat = lv(sum(previous.log.filter(entry => !entry.playerOnly && entry.stat === statId)));
  const newStat = lv(sum(next.log.filter(entry => !entry.playerOnly && entry.stat === statId)));
  const awards = next.adventures.awards.filter(a => !previous.adventures.awards.some(old => old.id === a.id));
  const bonus = next.log.slice(previous.log.length).some(entry => entry.occurrence?.startsWith?.('bonus:'));
  const hasResult = xp > 0 || awards.length;
  state = next;
  closeSheet();
  render();
  if (xp < 0) {
    if (state.settings.effect !== 'off') toast(label + ' · ' + signedXp(xp), false);
    return;
  }
  if (!hasResult) {
    toast(label);
    return;
  }
  play();
  const nextLevel = newLevel > oldLevel || newStat > oldStat;
  const clear = awards.some(award => award.kind === 'goal') ? '長期目標クリア'
    : awards.length ? '短期目標クリア' : nextLevel ? 'LEVEL UP!' : 'QUEST CLEAR!';
  if (state.settings.effect === 'off') return;
  if (quick || state.settings.effect === 'simple') {
    toast(`${label}${xp ? ` · +${xp} XP` : ''}${awards.length || nextLevel ? ` · ${clear}` : ''}`);
    return;
  }
  openSheet('クエスト達成', `<div class="reward-content">
    <p class="gold"><strong>${clear}</strong></p>
    <h2>${xp ? `+${xp} XP` : '実績を獲得'}</h2>
    <p>${E(label)}</p>
    ${awards.map(award => `<p class="green">${E(award.name)}をクリア</p>`).join('')}
    ${bonus ? '<p class="green">デイリー3件達成ボーナス +5 XP</p>' : ''}
    ${newLevel > oldLevel ? `<p class="gold">プレイヤー Lv. ${oldLevel} → ${newLevel}</p>` : ''}
    ${newStat > oldStat ? `<p class="gold">${E(stat(statId).name)} Lv. ${oldStat} → ${newStat}</p>` : ''}
    <button class="btn primary wide" data-action="close">次へ</button>
  </div>`);
}

function completeCampaignQuest(button) {
  questTransaction(() => {
    const goal = dietGoal(state);
    const item = goal.routines.find(item => item.id === button.dataset.id);
    const next = copyAdventureState(state);
    if (!item || !completeAdventureItem(next, goal, item, date(), Date.now(), button.dataset.occurrence)) return;
    const sets = routineDetails(next, item, date()).sets;
    const label = adventureTaskName(goal, item) + (sets ? ' · ' + sets.count + 'セット目' : '');
    questReceipt(state, next, label, item.stat, Boolean(sets));
  });
}

function recordCampaignWeight(form) {
  const weight = storedWeight(Number(new FormData(form).get('weight')));
  if (weight === null) return;
  questTransaction(() => {
    const next = copyAdventureState(state);
    const goal = dietGoal(next);
    saveAdventureWeight(next, weight, date(), Date.now());
    const progress = weightProgress(next, goal);
    const label = weightLabel(weight) + ' を記録しました' +
      (progress.next == null ? '' : ' · 次の短期目標 ' + weightLabel(progress.next));
    questReceipt(state, next, label, goal.routines.find(item => item.rule === 'scale')?.stat ?? goal.stat);
  });
}

function canUndoQuestEntry(entry) {
  return entry.adventureKind !== 'reward';
}

function undoQuestCompletion(data, id) {
  const entryIndex = data.log.findIndex(item => item.id === id);
  const entry = data.log[entryIndex];
  if (!entry || !canUndoQuestEntry(entry)) return false;
  const bonus = `bonus:${entry.day}`;
  const hadDailyBonus = data.log.some(item => item.occurrence === bonus) && completedDailyCount(data, entry.day) >= 3;
  data.log = data.log.filter(item => item !== entry);
  if (hadDailyBonus && completedDailyCount(data, entry.day) < 3) {
    data.log = data.log.filter(item => item.occurrence !== bonus);
  }
  return true;
}

function undoQuestEntry(id, fromHistory = false) {
  if (fromHistory && !confirm('この記録を取り消し、XPを元に戻しますか？')) return;
  questTransaction(() => {
    const next = copyAdventureState(state);
    if (!undoQuestCompletion(next, id) || !save(next)) return;
    const delta = sum(next.log) - sum(state.log);
    state = next;
    render();
    toast('記録を取り消しました' + (delta ? ' · ' + signedXp(delta) : ''));
  });
}
