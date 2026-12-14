'use strict';

const planTiers = [
  { key: 'final', label: '最終ゴール', example: '例：体重65 kg、試験合格' },
  { key: 'middle', label: '中期目標', example: '例：75 kg、参考書を最後まで読む', period: '1〜2か月' },
  { key: 'short', label: '直近の目標', example: '例：77.5 kg、参考書の第1章を終える', period: '1〜2週間' },
];

function planText(value) {
  return typeof value === 'string' ? value.trim().slice(0, 80) : '';
}

function normalizePlans(data) {
  const saved = data.plans ?? {};
  const items = Array.isArray(saved.items) ? saved.items : [];
  const plan = (id, source, linked) => ({
    id,
    title: planText(source?.title),
    tiers: Object.fromEntries(planTiers.map(({ key }) => {
      const tier = source?.tiers?.[key];
      return [key, {
        text: planText(tier?.text),
        due: storedGoalDate(tier?.due),
        done: tier?.done === true,
      }];
    })),
    quests: Array.isArray(source?.quests)
      ? [...new Set(source.quests.filter(id => typeof id === 'string'))] : linked,
  });
  const defaults = [
    plan('weight', items.find(item => item?.id === 'weight'), data.quests
      .filter(q => q.type === 'side' && weightTrack(q.stat)).map(q => q.id)),
    plan('room', items.find(item => item?.id === 'room'), data.quests
      .filter(q => q.type === 'side' && q.stat === 'life').map(q => q.id)),
  ];
  const ids = new Set(defaults.map(item => item.id));
  for (const item of items) {
    if (typeof item?.id === 'string' && /^custom-[a-z0-9]+$/.test(item.id)
        && !ids.has(item.id) && planText(item.title)) {
      defaults.push(plan(item.id, item, []));
      ids.add(item.id);
    }
  }
  data.plans = { items: defaults, selected: ids.has(saved.selected) ? saved.selected : 'weight' };
  return data;
}

function planName(plan) {
  return plan.title || (plan.id === 'weight' ? '体重' : '片づけ');
}

function planCountdown(due) {
  if (!due) return '';
  const days = (Date.parse(due) - Date.parse(date())) / 86400000;
  const label = days === 0 ? '今日が期限' : days > 0 ? `あと ${days} 日` : `期限から ${-days} 日`;
  return `<span class="plan-due"><time datetime="${E(due)}">${E(due)}</time> · ${label}</span>`;
}

function planTier(plan, key) {
  const result = { ...plan.tiers[key] };
  if (key === 'final') return result;
  if (plan.id === 'weight') {
    const progress = state.mainGoals.weight;
    if (key === 'middle') return { ...result, text: `${progress.target} kgに到達`, done: Boolean(progress.cleared) };
    if (progress.next !== null) return { ...result, text: `${progress.next} kgに到達`, done: false };
    const latest = progress.checkpoints.at(-1);
    return { ...result, text: latest ? `${latest.target} kgに到達` : '', done: Boolean(latest) };
  }
  if (plan.id === 'room') {
    const progress = state.mainGoals.room;
    if (key === 'middle') return { ...result, text: '部屋をきれいにする', done: Boolean(progress.cleared) };
    const latest = progress.areas.at(-1);
    return { ...result, text: progress.next || latest || '', done: !progress.next && Boolean(latest) };
  }
  return result;
}

function homePlans(plan) {
  const tabs = state.plans.items.map(item =>
    `<button class="btn plan-tab" type="button" data-action="select-plan" data-id="${E(item.id)}"
      aria-pressed="${plan.id === item.id}">${E(planName(item))}${item.id === 'room' && goalReview('room') ? ' · 進捗確認' : ''}</button>`).join('');
  const tiers = planTiers.map(({ key, label, period }) => {
    const tier = planTier(plan, key);
    const detail = key === 'middle' && plan.id === 'weight' && state.mainGoals.weight.current !== null
      ? `<p class="muted">${weightSummary(state.mainGoals.weight)}</p>` : '';
    return `<li class="plan-tier ${key === 'final' ? 'plan-final' : ''}">
      <div class="plan-tier-heading"><span>${label}</span>${period ? `<span class="muted">${period}</span>` : ''}</div>
      <div class="row between"><strong>${E(tier.text || '未設定')}</strong>
        ${tier.done ? '<span class="tag green">達成</span>' : ''}</div>
      ${detail}${!tier.done ? planCountdown(tier.due) : ''}
    </li>`;
  }).join('');
  const progressButton = ['weight','room'].includes(plan.id)
    ? `<button class="btn plan-progress${plan.id === 'room' && goalReview('room') ? ' primary' : ''}" data-action="review-goal" data-id="${plan.id}">
      ${plan.id === 'weight' ? '体重を記録・次の目標' : '片づけの進捗を記録'}</button>` : '';
  return `<section aria-label="目標">
    <div class="row between plan-heading">
      <h1>目標</h1><button class="ghost" data-action="add-plan">目標を追加</button>
    </div>
    <div class="plan-tabs" aria-label="表示する目標">${tabs}</div>
    <section class="panel plan-panel">
      <ol class="plan-tiers">${tiers}</ol>
      <div class="plan-actions">${progressButton}
        <button class="ghost" data-action="edit-plan" data-id="${E(plan.id)}">目標を編集</button>
      </div>
    </section>
  </section>`;
}

function planEditor(id) {
  const plan = state.plans.items.find(item => item.id === id);
  const weight = state.mainGoals.weight;
  const fields = planTiers.map(({ key, label, example }) => {
    const tier = plan?.tiers[key];
    const tracked = key !== 'final' && ['weight', 'room'].includes(id);
    const targetField = id === 'weight' && key === 'middle'
      ? `<label for="plan-${key}">${label}の体重（kg）</label>
        <input id="plan-${key}" name="${key}" type="number" inputmode="decimal" min="1" max="999.9"
          step="0.1" value="${weight.target}" required>` : '';
    const linked = tracked && !targetField
      ? `<p class="muted">${label} · ${E(planTier(plan, key).text || '未設定')}</p>
        <p class="muted">${id === 'weight' ? '体重の記録画面で設定できます。' : '片づけの進捗画面で更新できます。'}</p>` : '';
    const titleField = targetField || linked || `<label for="plan-${key}">${label}</label>
      <input id="plan-${key}" name="${key}" maxlength="80" value="${E(tier?.text)}"
        placeholder="${E(example)}">`;
    const check = tracked ? '' : `<label class="goal-choice"><input type="checkbox" name="${key}-done"
      ${tier?.done ? 'checked' : ''}>${label}を達成した</label>`;
    return `<div class="field plan-fields">${titleField}
      <label for="plan-${key}-due">${label}の期限（任意）</label>
      <input id="plan-${key}-due" name="${key}-due" type="date" value="${E(tier?.due)}">${check}</div>`;
  }).join('');
  const quests = state.quests.filter(q => q.type === 'side');
  const links = quests.map(q => `<label class="goal-choice">
    <input type="checkbox" name="quest" value="${E(q.id)}" ${plan?.quests.includes(q.id) ? 'checked' : ''}>
    ${E(q.name)}
  </label>`).join('');
  openSheet(plan ? '目標を編集' : '目標を追加', `<form class="goal-form" id="plan-form" data-id="${E(id)}">
    <div class="field"><label for="plan-title">名前</label>
      <input id="plan-title" name="title" maxlength="80" value="${E(plan ? planName(plan) : '')}"
        placeholder="例：資格の勉強" required></div>
    ${fields}
    <details class="weight-section"><summary>関連するルーティンを選ぶ</summary>
      ${links || '<p class="muted">クエスト画面でサブを追加すると、ここで選べます。</p>'}
    </details>
    <button class="btn primary wide" type="submit">目標を保存</button>
  </form>`);
}

function savePlan(form) {
  const fields = new FormData(form);
  const title = planText(fields.get('title'));
  if (!title) {
    toast('目標の名前を入力してください。', false);
    return;
  }
  const id = form.dataset.id || `custom-${uid()}`;
  const tiers = Object.fromEntries(planTiers.map(({ key }) => {
    const text = planText(fields.get(key));
    return [key, {
      text,
      due: storedGoalDate(fields.get(`${key}-due`)),
      done: Boolean(text) && fields.has(`${key}-done`),
    }];
  }));
  const weight = state.mainGoals.weight;
  let nextWeight = weight;
  if (id === 'weight') {
    const target = storedWeight(Number(fields.get('middle')));
    if (target === null) return;
    if (target !== weight.target && weight.current !== null && target >= weight.current) {
      toast('中期目標は、最新の体重より小さい値にしてください。', false);
      return;
    }
    if (target !== weight.target) nextWeight = {
      ...weight, target, cleared: null, next: weight.next > target ? weight.next : null,
    };
  }
  const plan = { id, title, tiers, quests: fields.getAll('quest') };
  const items = state.plans.items.some(item => item.id === id)
    ? state.plans.items.map(item => item.id === id ? plan : item) : [...state.plans.items, plan];
  const updated = { ...state, mainGoals: { ...state.mainGoals, weight: nextWeight }, plans: { selected: id, items } };
  if (!save(updated)) return;
  state = updated;
  closeSheet();
  render();
  document.querySelector('[data-action="edit-plan"]')?.focus({ preventScroll: true });
}

function selectPlan(id) {
  if (!state.plans.items.some(plan => plan.id === id) || state.plans.selected === id) return;
  const next = { ...state, plans: { ...state.plans, selected: id } };
  if (!save(next)) return;
  state = next;
  render();
  document.querySelector('[data-action="select-plan"][aria-pressed="true"]')?.focus({ preventScroll: true });
}
