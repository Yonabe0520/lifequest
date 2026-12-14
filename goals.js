'use strict';

const targetWeight = 75;
const mainGoals = {
  weight: {
    name: '75kg達成',
    icon: 'heart',
    stats: ['exercise', 'food', 'sleep', 'strength', 'health', 'rest'],
  },
  room: {
    name: '部屋をきれいにする',
    icon: 'home',
    stats: ['life'],
  },
};

function goalLevelSources(data, id) {
  const goal = mainGoals[id];
  return [
    { id: 'player', label: 'プレイヤー', xp: sum(data.log), unit: 200 },
    ...data.stats.filter(item => goal.stats.includes(item.id)).map(item => ({
      id: item.id,
      label: item.name,
      xp: sum(data.log.filter(entry => entry.stat === item.id)),
      unit: 100,
    })),
  ];
}

function goalLevels(data, id) {
  return Object.fromEntries(goalLevelSources(data, id)
    .map(source => [source.id, lv(source.xp, source.unit)]));
}

function storedWeight(value, minimum = 1) {
  return Number.isFinite(value) && value >= minimum && value <= 999.9
    && Math.round(value * 10) / 10 === value ? value : null;
}

function roomArea(value) {
  return typeof value === 'string' ? value.trim().slice(0, 40) : '';
}

function normalizeGoals(data) {
  const { weight, room } = data.mainGoals ?? {};
  const reviewLevels = (id, saved) => Object.fromEntries(
    Object.entries(goalLevels(data, id)).map(([source, current]) => {
      const level = saved?.[source];
      return [source, Number.isSafeInteger(level) && level > 0 ? level : current];
    }),
  );
  const completionDate = value => typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
  const reviewTime = value => Number.isSafeInteger(value) && value > 0 ? value : null;
  const areas = Array.isArray(room?.areas) ? room.areas.map(roomArea).filter(Boolean) : [];
  data.mainGoals = {
    weight: {
      current: storedWeight(weight?.current),
      previous: storedWeight(weight?.previous),
      next: storedWeight(weight?.next, targetWeight),
      cleared: completionDate(weight?.cleared),
      reviewed: reviewLevels('weight', weight?.reviewed),
      checkedAt: reviewTime(weight?.checkedAt),
    },
    room: {
      next: roomArea(room?.next ?? '床の通り道'),
      areas: [...new Set(areas)],
      cleared: completionDate(room?.cleared),
      reviewed: reviewLevels('room', room?.reviewed),
      checkedAt: reviewTime(room?.checkedAt),
    },
  };
  return data;
}

function goalReview(id) {
  const progress = state.mainGoals[id];
  if (progress.cleared) return null;
  return goalLevelSources(state, id).find(source =>
    lv(source.xp, source.unit) > (progress.reviewed[source.id] ?? 1));
}

function pendingGoals() {
  return Object.keys(mainGoals).filter(goalReview);
}

function goalReviewText(id) {
  const review = goalReview(id);
  if (review) return `${E(review.label)} Lv. ${lv(review.xp, review.unit)} に到達。次の目安を確認しましょう。`;
  const sources = goalLevelSources(state, id).map(source => ({
    label: source.label,
    remaining: source.unit - source.xp % source.unit,
  }));
  const closest = sources.reduce((best, source) => source.remaining < best.remaining ? source : best);
  return `${E(closest.label)}の次のレベルまであと ${closest.remaining} XP`;
}

function weightSummary(progress) {
  if (progress.current === null) return '体重を記録すると、75 kgまでの距離が表示されます。';
  if (progress.cleared) return `達成日 ${E(progress.cleared)} · 最新 ${progress.current} kg`;
  const remaining = Math.max(0, Math.round((progress.current - targetWeight) * 10) / 10);
  return `現在 ${progress.current} kg · あと ${remaining} kg`;
}

function nextWeightSummary(progress) {
  if (progress.next === null) return '';
  const reached = progress.current !== null && progress.current <= progress.next;
  return `次の目安 ${progress.next} kg${reached ? 'に到達' : ''}`;
}

function goalActivity(id) {
  const checkedAt = state.mainGoals[id].checkedAt;
  const checkedDay = checkedAt === null ? '' : date(new Date(checkedAt));
  const recent = state.log.filter(entry => !checkedDay ||
    (Number.isFinite(entry.time) ? entry.time > checkedAt : entry.day > checkedDay));
  const counts = state.stats.filter(item => mainGoals[id].stats.includes(item.id))
    .map(item => ({ label: item.name, count: recent.filter(entry => entry.stat === item.id).length }))
    .filter(item => item.count > 0);
  const summary = counts.map(item => `${E(item.label)} ${item.count}回`).join(' · ');
  return `<p class="muted">${checkedDay ? '前回の確認から' : 'これまでの達成'} · ${summary || '達成記録なし'}</p>`;
}

function goalCard(id) {
  const goal = mainGoals[id];
  const progress = state.mainGoals[id];
  const isWeight = id === 'weight';
  const pending = goalReview(id);
  const summary = isWeight ? weightSummary(progress)
    : progress.next ? `次に片づける場所 · ${E(progress.next)}` : '次に片づける場所を決めましょう。';
  const nextWeight = isWeight && progress.next !== null && !progress.cleared
    ? `<p class="muted">${nextWeightSummary(progress)}</p>` : '';
  const areas = !isWeight && progress.areas.length
    ? `<p class="muted">片づけ済み · ${progress.areas.map(E).join('、')}</p>` : '';
  return `<article class="panel goal-card${pending ? ' goal-pending' : ''}">
    <div class="row">
      <span class="iconbox gold">${I(goal.icon)}</span>
      <div class="grow"><h3>${goal.name}</h3>
        <p class="muted">${!isWeight && progress.cleared ? `達成日 ${E(progress.cleared)}` : summary}</p>
      </div>
    </div>
    ${nextWeight}${areas}
    ${progress.cleared ? '' : `<p class="goal-review ${pending ? 'gold' : 'muted'}">${goalReviewText(id)}</p>`}
    <button class="btn ${pending ? 'primary' : ''} wide" data-action="review-goal" data-id="${id}" aria-label="${goal.name}の進捗を確認">${progress.cleared ? '達成記録を見る' : '進捗を確認'}</button>
  </article>`;
}

function goalCards(view = 'all') {
  if (view === 'side') return '';
  const ids = Object.keys(mainGoals).filter(id => view !== 'done' || state.mainGoals[id].cleared);
  return ids.length ? `<section aria-label="メインクエスト">
    <div class="section"><h2>メインクエスト</h2></div>
    <div class="goal-grid">${ids.map(goalCard).join('')}</div>
  </section>` : '';
}

function goalReviewButton(className = 'btn wide') {
  return `<button class="${className}" data-action="review-goals">メインの進捗を確認</button>`;
}

function goalReviewForm(id) {
  const goal = mainGoals[id];
  if (!goal) return;
  const progress = state.mainGoals[id];
  const pending = goalReview(id);
  const fields = id === 'weight'
    ? `<p class="muted">${weightSummary(progress)}</p>
      ${progress.previous === null ? '' : `<p class="muted">前回の記録 ${progress.previous} kg</p>`}
      <div class="field"><label for="goal-weight">最新の体重（kg）</label>
        <input id="goal-weight" name="current" type="number" inputmode="decimal" min="1" max="999.9" step="0.1" value="${progress.current ?? ''}">
      </div>
      <div class="field"><label for="goal-weight-next">次に見る体重の目安（任意、kg）</label>
        <input id="goal-weight-next" name="next" type="number" inputmode="decimal" min="${targetWeight}" max="999.9" step="0.1" value="${progress.next ?? ''}" placeholder="例：77.5">
      </div>
      ${progress.cleared
        ? '<label class="goal-choice"><input type="checkbox" name="reopen">75kg達成の記録を取り消す</label>'
        : '<p class="muted">最新の体重が75 kg以下ならメイン達成になります。</p>'}`
    : `${progress.areas.length ? `<p class="muted">片づけ済み · ${progress.areas.map(E).join('、')}</p>` : ''}
      ${progress.next && !progress.areas.includes(progress.next)
        ? `<label class="goal-choice"><input type="checkbox" name="area-cleared">${E(progress.next)}を片づけた</label>` : ''}
      <div class="field"><label for="goal-area">次に片づける場所</label>
        <input id="goal-area" name="next" maxlength="40" value="${E(progress.next)}" placeholder="例：机の上">
      </div>
      <label class="goal-choice"><input type="checkbox" name="cleared" ${progress.cleared ? 'checked' : ''}>部屋全体の目標を達成した</label>`;
  openSheet(goal.name, `
    ${pending ? `<p class="gold">${goalReviewText(id)}</p>` : ''}
    ${goalActivity(id)}
    <form class="goal-form" id="goal-review-form" data-id="${id}">
      ${fields}
      <button class="btn primary wide" type="submit">${pending ? '確認して保存' : '進捗を保存'}</button>
    </form>`);
}

function updateGoalProgress(id, fields) {
  const saved = state.mainGoals[id];
  const progress = { ...saved, reviewed: goalLevels(state, id), checkedAt: Date.now() };
  if (id === 'weight') {
    const current = fields.get('current');
    const next = fields.get('next');
    progress.current = storedWeight(Number(current));
    progress.next = storedWeight(Number(next), targetWeight);
    if ((current && progress.current === null) || (next && progress.next === null)) return null;
    if (progress.current !== null && progress.current !== saved.current) progress.previous = saved.current;
    if (fields.has('reopen')) progress.cleared = null;
    else if (progress.current !== null && progress.current <= targetWeight) progress.cleared ||= date();
  } else {
    const next = roomArea(fields.get('next'));
    const areaCleared = Boolean(saved.next && fields.has('area-cleared'));
    if (areaCleared) progress.areas = [...new Set([...saved.areas, saved.next])];
    progress.next = areaCleared && next === saved.next ? '' : next;
    progress.cleared = fields.has('cleared') ? saved.cleared || date() : null;
  }
  return progress;
}

function saveGoalReview(form) {
  const id = form.dataset.id;
  if (!Object.keys(mainGoals).includes(id)) return;
  const progress = updateGoalProgress(id, new FormData(form));
  if (!progress) {
    toast('体重と次の目安を確認してください。', false);
    return;
  }
  const next = { ...state, mainGoals: { ...state.mainGoals, [id]: progress } };
  if (!save(next)) return;
  const justCleared = progress.cleared && !state.mainGoals[id].cleared;
  state = next;
  closeSheet();
  render();
  const cardButton = document.querySelector(`[data-action="review-goal"][data-id="${id}"]`);
  cardButton?.focus({ preventScroll: true });
  toast(justCleared ? `メイン達成 · ${mainGoals[id].name}` : 'メインの進捗を保存しました');
}
