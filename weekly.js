'use strict';

function normalizeWeekly(raw) {
  if (!raw || !['days', 'records', 'quantity'].includes(raw.metric) ||
      !Array.isArray(raw.sources) || !Number.isSafeInteger(raw.target) || raw.target < 1 ||
      raw.target > (raw.metric === 'days' ? 7 : 999999999)) return null;
  return {
    metric: raw.metric, target: raw.target,
    sources: [...new Set(raw.sources.map(itemId).filter(Boolean))],
    unit: raw.metric === 'quantity' ? questText(raw.unit, 8) : '',
  };
}

// The strength rule only supplies the initial selection for older saves and the starter template.
function prepareWeeklyLinks(goal) {
  const daily = goal.routines.filter(r => r.repeat === 'daily');
  for (const task of goal.routines) {
    if (task.repeat !== 'weekly') continue;
    if (task.rule === 'strength') {
      task.rule = '';
      task.weekly ??= {
        metric: 'days', target: 3, unit: '',
        sources: daily.filter(r => r.rule === 'training' || ['bodyweight-squat','gym-lift'].includes(r.legacy))
          .map(r => r.id),
      };
    }
    if (task.weekly) task.setMode = false;
  }
}

function weeklySources(goal, link) {
  return goal.routines.filter(r => r.repeat === 'daily' && link.sources.includes(r.id));
}

function weeklyProgress(data, goal, link, day) {
  const start = tokyoWeek(day);
  const sources = weeklySources(goal, link);
  const ids = new Set(sources.flatMap(r => [r.id, r.legacy].filter(Boolean)));
  const records = data.log.filter(e => e.day >= start && e.day <= day &&
    e.adventureKind !== 'reward' && (!e.period || e.period === 'daily') && ids.has(e.quest));
  let count;
  if (link.metric === 'days') count = new Set(records.map(e => e.day)).size;
  else if (link.metric === 'quantity') {
    count = records.reduce((total, e) => {
      if (e.setUnit === link.unit && Number.isSafeInteger(e.setSize) && e.setSize > 0) return total + e.setSize;
      if (e.setSize == null && e.quest === 'bodyweight-squat' && e.name === '自重スクワット10回' && link.unit === '回') return total + 10;
      return total;
    }, 0);
  } else count = records.length;
  const unit = link.metric === 'days' ? '日' : link.metric === 'records' ? '回' : link.unit;
  const missing = !sources.length || sources.length !== link.sources.length ||
    (link.metric === 'quantity' && sources.some(r => !r.setMode || r.setUnit !== unit));
  const label = { days: '記録した日数', records: '記録回数', quantity: 'セットの合計量' }[link.metric];
  return { count, target: link.target, unit, sources, label, missing, met: count >= link.target };
}

function weeklyFields(goal, link) {
  const selected = new Set(link?.sources);
  const options = goal.routines.filter(r => r.repeat === 'daily')
    .sort((a,b) => Number(selected.has(b.id)) - Number(selected.has(a.id)));
  return `<fieldset id="weekly-options" hidden disabled>
    <legend>今日のタスクと連動</legend>
    ${adventureSelect('metric', '集計方法', [
      ['days','記録した日数'], ['records','チェック・セットの回数'], ['quantity','セットの合計量（歩・分など）'],
    ], link?.metric ?? 'days')}
    <p class="muted" id="weekly-help"></p>
    ${adventureField('weekly-target','週の目標',link?.target ?? 3, 'type="number" inputmode="numeric" step="1" min="1" required')}
    <div class="row between"><strong>集計するタスク</strong><span class="muted" id="source-count"></span></div>
    <div class="weekly-sources">${options.map(r =>
      `<label><input type="checkbox" name="source" value="${E(r.id)}" ${selected.has(r.id) ? 'checked' : ''}>
        <span>${E(adventureTaskName(goal, r))}${r.setMode && r.setUnit ? `<small> · ${r.setSize}${E(r.setUnit)} / セット</small>` : ''}</span></label>`
    ).join('') || '<p class="muted">先に今日のタスクを追加してください。</p>'}</div>
    <p id="weekly-preview" aria-live="polite"></p>
  </fieldset>`;
}

function weeklySelection(goal, fields) {
  const sources = fields.getAll('source');
  const metric = fields.get('metric');
  const tasks = weeklySources(goal, { sources });
  if (!tasks.length || tasks.length !== sources.length) return { error: '今日のタスクを1件以上選んでください。' };
  const unit = tasks[0].setUnit;
  if (metric === 'quantity' && (!unit || tasks.some(t => !t.setMode || t.setUnit !== unit))) {
    return { error: '合計量には、同じ単位を設定したセット形式のタスクを選んでください。' };
  }
  const link = normalizeWeekly({ sources, metric, unit, target: Number(fields.get('weekly-target')) });
  return link ? { link } : { error: '週の目標を確認してください。' };
}

function updateWeeklyFields(form, goal, weekly) {
  const mode = form.elements.mode;
  const choice = mode.querySelector('[value="linked"]');
  choice.hidden = choice.disabled = !weekly;
  if (!weekly && mode.value === 'linked') mode.value = 'check';
  const section = form.querySelector('#weekly-options');
  section.hidden = section.disabled = mode.value !== 'linked';
  if (section.hidden) return;
  const metric = form.elements.metric.value;
  const target = form.elements['weekly-target'];
  target.max = metric === 'days' ? '7' : '999999999';
  section.querySelector('#weekly-help').textContent = {
    days: '選んだタスクのどれかを記録した日を数えます。同じ日に何回記録しても1日です。',
    records: 'チェック1件、または1セットを1回として合計します。',
    quantity: '同じ単位のセットを合計します。1,000歩を3セット記録すると3,000歩です。',
  }[metric];
  const fields = new FormData(form);
  const { link, error } = weeklySelection(goal, fields);
  const unit = metric === 'days' ? '日' : metric === 'records' ? '回' : link?.unit || '合計量';
  section.querySelector('label[for="adv-weekly-target"]').textContent = '週の目標（' + unit + '）';
  section.querySelector('#source-count').textContent = fields.getAll('source').length + '件選択中';
  const preview = section.querySelector('#weekly-preview');
  if (error) preview.textContent = error;
  else {
    const progress = weeklyProgress(state, goal, link, date());
    preview.textContent = '今週の記録　' + weeklyFraction(progress) + (progress.met ? '　達成済み' : '');
  }
}

function weeklyFraction(progress) {
  return progress.count.toLocaleString('ja-JP') + ' / ' + progress.target.toLocaleString('ja-JP') + ' ' + progress.unit;
}
