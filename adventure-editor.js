'use strict';

function adventureField(id, label, value, options = '') {
  return `<div class="field"><label for="adv-${id}">${label}</label>
    <input id="adv-${id}" name="${id}" value="${E(value)}" ${options}></div>`;
}

function adventureSelect(id, label, options, selected) {
  return `<div class="field"><label for="adv-${id}">${label}</label>
    <select id="adv-${id}" name="${id}">${options.map(([value, name]) =>
      `<option value="${E(value)}" ${value === selected ? 'selected' : ''}>${E(name)}</option>`).join('')}</select></div>`;
}

function openAdventureGoalEditor() {
  const weight = dietGoal(state).weight;
  const kg = 'type="number" inputmode="decimal" min="1" max="999.9" step="0.1"';
  openSheet('体重目標の設定', `
    <form id="adventure-goal-form" class="goal-form">
      ${adventureField('step', '短期目標の間隔（kg）', weight.step,
        'type="number" inputmode="decimal" min="0.1" max="999.9" step="0.1" required')}
      <p class="muted">開始体重から指定した間隔で目標を作ります。0.5 kg刻みなら、77.0 kgを下回ると次は76.5 kgです。</p>
      ${adventureField('middle', '中期目標（kg・任意）', weight.middle.filter(value => value > weight.target && (weight.start === null || value < weight.start)).join(', '), 'placeholder="例：75, 70"')}
      <p class="muted">複数の場合はカンマで区切ってください。</p>
      ${adventureField('target', '長期目標（kg）', weight.target, kg + ' required')}
      ${adventureField('start', '開始体重（kg）', weight.start, kg + ' placeholder="初回の測定値を使用"')}
      <button class="btn primary wide" type="submit">目標を保存</button>
    </form>`);
}

function openAdventureItemEditor(id, repeat) {
  const goal = dietGoal(state);
  const item = goal.routines.find(item => item.id === id);
  const periods = [['daily', '毎日'], ['weekly', '毎週']];
  const fixed = item?.rule;
  const setMode = item?.setMode === true;
  const period = item?.repeat ?? repeat;
  openSheet(item ? 'タスクを編集' : 'タスクを追加', `
    <form id="adventure-item-form" data-item="${E(id)}" class="goal-form">
      ${adventureField('name', 'タスク名', item?.name, 'required maxlength="100"')}
      ${fixed ? '' : adventureSelect('repeat', '繰り返し', periods, period)}
      ${adventureSelect('mode', '記録方法', [['check', 'チェック（期間内に1回）'], ['sets', 'セット（何回でも）'],
        ['linked', '今日のタスクと連動']], item?.weekly ? 'linked' : setMode ? 'sets' : 'check')}
      ${weeklyFields(goal, item?.weekly)}
      <div id="set-options" ${setMode ? '' : 'hidden'}>
        <div class="grid2">
          ${adventureField('size', '1セットの量', item?.setSize ?? 1, 'type="number" min="1" max="1000000" step="1" required inputmode="numeric"')}
          ${adventureField('unit', '単位（任意）', item?.setUnit, 'maxlength="8" placeholder="歩、回、分など"')}
        </div>
        <p class="muted">例　量を1000、単位を「歩」にすると、＋1セットで1,000歩を記録します。</p>
      </div>
      <div class="field">
        <label for="adv-xp">${setMode ? '1セットのXP' : '記録時のXP'}</label>
        <div class="xp-controls">
          <div class="xp-sign" role="radiogroup" aria-label="XPの増減">
            <label><input type="radio" name="sign" value="add" ${item?.xp < 0 ? '' : 'checked'}><span>＋ 加算</span></label>
            <label><input type="radio" name="sign" value="subtract" ${item?.xp < 0 ? 'checked' : ''}><span>− 減算</span></label>
          </div>
          <input id="adv-xp" type="number" inputmode="numeric" name="xp" required
            min="-${taskXpLimit}" max="${taskXpLimit}" step="1" value="${Math.abs(item?.xp ?? 10)}">
        </div>
        <small class="muted" id="xp-hint" aria-live="polite"></small>
      </div>
      ${item?.rule === 'walking' ? adventureField('minutes', 'ウォーキング時間（分）', walkingMinutes(goal, item),
        'type="number" min="1" max="720" inputmode="numeric" required') : ''}
      ${adventureSelect('stat', 'XPの分野', state.stats.filter(s => s.id !== 'life' || s.id === item?.stat)
        .map(s => [s.id, s.name]), item?.stat ?? goal.stat)}
      ${adventureField('desc', 'メモ（任意）', item?.desc, 'maxlength="300"')}
      <button class="btn primary wide" type="submit">タスクを保存</button>
    </form>
    ${item ? `<div class="adventure-tools">
      <button class="btn" data-action="adventure-copy" data-id="${item.id}">複製</button>
      <button class="btn danger" data-action="adventure-delete" data-id="${item.id}">削除</button>
    </div>` : ''}`);
  const form = document.getElementById('adventure-item-form');
  const updateMode = () => {
    updateWeeklyFields(form, goal, (form.elements.repeat?.value ?? period) === 'weekly');
    const sets = form.elements.mode.value === 'sets';
    form.querySelector('#set-options').hidden = !sets;
    form.elements.size.disabled = !sets;
    form.querySelector('label[for="adv-xp"]').textContent = form.elements.mode.value === 'linked'
      ? '週間タスクのXP（週1回）' : sets ? '1セットのXP' : '記録時のXP';
    preview();
  };
  const { xp, sign } = form.elements;
  const preview = () => {
    if (xp.valueAsNumber < 0) sign.value = 'subtract';
    const value = Math.abs(xp.valueAsNumber) * (sign.value === 'subtract' ? -1 : 1);
    form.querySelector('#xp-hint').textContent = validTaskXp(value)
      ? form.elements.mode.value === 'linked' ? '達成後にボタンを押すと ' + signedXp(value) + '。自動では反映されません。'
        : '次の記録から ' + signedXp(value) + (value < 0 ? '。デイリー3件の対象外です。' : '。')
      : '0〜10,000の整数を入力してください。';
  };
  const magnitude = () => {
    if (xp.valueAsNumber < 0) xp.value = Math.abs(xp.valueAsNumber);
    preview();
  };
  xp.addEventListener('input', preview);
  xp.addEventListener('change', magnitude);
  form.querySelector('.xp-sign').addEventListener('change', magnitude);
  form.elements.mode.addEventListener('change', updateMode);
  form.elements.repeat?.addEventListener('change', updateMode);
  form.querySelector('#weekly-options').addEventListener('input', updateMode);
  updateMode();
}

function saveDietChange(change) {
  questTransaction(() => {
    const next = copyAdventureState(state);
    if (!change(dietGoal(next), next)) return;
    if (!save(next)) return;
    state = next;
    closeSheet();
    render();
    toast('保存しました');
  });
}

function saveAdventureEditor(form) {
  const fields = new FormData(form);
  if (form.id === 'adventure-goal-form') {
    const target = storedWeight(Number(fields.get('target')));
    const step = storedWeight(Number(fields.get('step')), 0.1);
    const middle = fields.get('middle').split(/[,，、\s]+/).filter(Boolean).map(value => storedWeight(Number(value)));
    const first = Object.entries(state.adventures.weights).sort()[0]?.[1];
    const start = fields.get('start') ? storedWeight(Number(fields.get('start'))) : first ?? null;
    if (step === null || target === null || (start !== null && start <= target)) {
      return toast('開始体重より小さい長期目標を設定してください。', false);
    }
    if (middle.some(value => value === null || value <= target || (start !== null && value >= start))) {
      return toast('中期目標は開始体重と長期目標の間に設定してください。', false);
    }
    saveDietChange((goal, next) => {
      goal.weight = { ...goal.weight, start, target, step, middle: weightTargets(middle) };
      reconcileWeight(next, goal, date());
      return true;
    });
    return;
  }
  const name = questText(fields.get('name'));
  const amount = Number(fields.get('xp'));
  const xp = fields.get('sign') === 'subtract' ? -Math.abs(amount) : amount;
  if (!name || !validTaskXp(xp)) return toast('タスク名とXPを確認してください。', false);
  saveDietChange(goal => {
    const previous = goal.routines.find(item => item.id === form.dataset.item);
    const repeat = fields.get('repeat') ?? previous?.repeat;
    const linked = repeat === 'weekly' && fields.get('mode') === 'linked';
    const { link, error } = linked ? weeklySelection(goal, fields) : {};
    if (error) return toast(error, false);
    const item = makeAdventureItem({ ...previous, name, xp, stat: fields.get('stat'), desc: fields.get('desc'),
      setMode: fields.get('mode') === 'sets',
      setSize: fields.has('size') ? Number(fields.get('size')) : previous?.setSize,
      setUnit: fields.get('unit'),
      repeat, weekly: link ?? null, phase: 'both',
      ...(previous?.rule === 'walking' ? { walkMinutes: Number(fields.get('minutes')) } : {}),
    }, goal.stat);
    goal.routines = previous ? goal.routines.map(entry => entry === previous ? item : entry) : [...goal.routines, item];
    return true;
  });
}

function mutateAdventureDefinition(action, id) {
  const remove = action === 'adventure-delete';
  if (remove && !confirm('このタスクを削除しますか？ 過去の達成とXPは履歴に残ります。')) return;
  saveDietChange(goal => {
    const item = goal.routines.find(entry => entry.id === id);
    if (!item) return false;
    goal.routines = remove ? goal.routines.filter(entry => entry !== item)
      : [...goal.routines, { ...item, id: makeAdventureId(), legacy: '', rule: '', name: item.name.slice(0, 94) + '（コピー）' }];
    return true;
  });
}
