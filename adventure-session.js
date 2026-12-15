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
  const awards = [...state.adventures.awards].reverse();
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
    <div class="section"><h2>大目標・中目標の実績</h2></div>
    <section class="panel">${awards.length ? awards.map(award => `<div class="adventure-row">
      <div class="grow"><h3>${E(award.name)}</h3><p class="muted">${E(award.day)} · ${award.kind === 'goal' ? '大目標' : '中目標'}</p></div>
      <span class="tag gold">クリア</span></div>`).join('') : '<p class="muted">クリアした目標と日付が残ります。</p>'}</section>`;
}

function questReceipt(previous, next, label, statId, backTo = '') {
  if (!save(next)) return;
  const oldLevel = lv(sum(previous.log), 200);
  const newLevel = lv(sum(next.log), 200);
  const xp = sum(next.log) - sum(previous.log);
  const oldStat = lv(sum(previous.log.filter(entry => !entry.playerOnly && entry.stat === statId)));
  const newStat = lv(sum(next.log.filter(entry => !entry.playerOnly && entry.stat === statId)));
  const awards = next.adventures.awards.slice(previous.adventures.awards.length);
  const bonus = next.log.slice(previous.log.length).some(entry => entry.occurrence?.startsWith?.('bonus:'));
  const hasResult = xp > 0 || awards.length;
  state = next;
  closeSheet();
  render();
  if (!hasResult) {
    if (backTo && page !== 'goal') openAdventureDetail(backTo);
    toast(label);
    return;
  }
  play();
  const nextLevel = newLevel > oldLevel || newStat > oldStat;
  const clear = awards.some(award => award.kind === 'goal') ? '大目標クリア · 維持フェーズへ'
    : awards.length ? (awards.some(award => award.target != null) ? '短期目標クリア' : '中目標クリア') : nextLevel ? 'LEVEL UP!' : 'QUEST CLEAR!';
  if (state.settings.effect === 'off') return;
  if (state.settings.effect === 'simple') {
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

function completeLegacyQuest(id, expected = '') {
  questTransaction(() => {
    const item = state.quests.find(quest => quest.id === id);
    const day = date();
    if (!item || (item.type === 'main' && main()?.id !== id)) return;
    const sets = squatSetDetails(state, item, day);
    const addSet = sets && expected === sets.expected;
    const occurrence = item.repeat === 'once' ? `legacy:${id}:once` : routineOccurrence(id, item.repeat, day);
    if (!addSet && (done(item) || (expected && expected !== occurrence))) { render(); return; }
    const next = copyAdventureState(state);
    const now = Date.now();
    const entry = adventureLogEntry(item, {
      quest: item.id, type: item.type, occurrence, period: item.repeat,
    }, day, now);
    if (addSet) entry.occurrence = `${occurrence}:set:${entry.id}`;
    next.log.push(entry);
    if (item.type === 'side') awardDailyBonus(next, day, now, item.stat);
    questReceipt(state, next, addSet ? `${item.name} · 今日 ${sets.count + 1}セット` : item.name, item.stat);
  });
}

function completeCampaignQuest(button) {
  questTransaction(() => {
    const goal = findAdventure(button.dataset.goal);
    if (!goal) return;
    const item = goal.routines.find(item => item.id === button.dataset.id)
      ?? goal.actions.find(item => item.id === button.dataset.id)
      ?? goal.stages.flatMap(stage => stage.actions).find(item => item.id === button.dataset.id);
    const next = copyAdventureState(state);
    if (!completeAdventureItem(next, goal.id, button.dataset.id, date(), Date.now(), button.dataset.occurrence)) return;
    questReceipt(state, next, item ? adventureTaskName(goal, item) : '中目標を達成', item?.stat ?? goal.stat);
  });
}

function recordCampaignWeight(form) {
  const weight = storedWeight(Number(new FormData(form).get('weight')));
  if (weight === null) return;
  const goalId = form.dataset.goal;
  questTransaction(() => {
    const goal = findAdventure(goalId);
    if (!goal || goal.kind !== 'weight') return;
    const next = copyAdventureState(state);
    saveAdventureWeight(next, weight, date(), Date.now());
    questReceipt(state, next, '体重を記録しました', goal.stat, goalId);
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
  const laterRewards = new Set(data.log.slice(entryIndex + 1).filter(item => item.adventureKind === 'reward').map(item => item.occurrence));
  data.log = data.log.filter(item => item !== entry);

  if (entry.adventureKind === 'action') {
    const goal = data.adventures.goals.find(item => item.id === entry.goal);
    const stage = goal?.stages.find(item => item.id === entry.stage);
    const actions = stage?.actions ?? (entry.stage ? [] : goal?.actions ?? []);
    if (actions.some(action => entry.occurrence === `action:${action.id}` && !adventureActionDone(data, action))) {
      const revoked = data.adventures.awards.filter(award => award.goal === goal.id && !award.imported && laterRewards.has(`reward:${award.id}`) && (
        (award.kind === 'stage' && award.stage === stage?.id && stage.target === null)
        || (award.kind === 'goal' && goal.kind !== 'weight')
      ));
      data.adventures.awards = data.adventures.awards.filter(award => !revoked.includes(award));
      const rewards = new Set(revoked.map(award => `reward:${award.id}`));
      data.log = data.log.filter(item => !rewards.has(item.occurrence));
    }
  }
  if (hadDailyBonus && completedDailyCount(data, entry.day) < 3) {
    data.log = data.log.filter(item => item.occurrence !== bonus);
  }
  return true;
}

function undoQuestEntry(id, fromHistory = false) {
  if (fromHistory && !confirm('この達成記録と獲得経験値を取り消しますか？')) return;
  questTransaction(() => {
    const next = copyAdventureState(state);
    if (!undoQuestCompletion(next, id) || !save(next)) return;
    state = next;
    render();
    toast('達成を取り消しました');
  });
}

function addCampaignTemplate(id) {
  if (!['cleaning', 'weight'].includes(id)) return;
  const result = createAdventureTemplate(state, id);
  saveAdventureDefinition(result.goal, result.stats, false);
}
