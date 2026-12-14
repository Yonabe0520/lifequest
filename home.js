'use strict';

const roomSymbols = [
  ['リビング', '<path d="M5 12V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5M3 18h18v-6a2 2 0 0 0-4 0v2H7v-2a2 2 0 0 0-4 0zM5 18v3m14-3v3"/>'],
  ['キッチン', '<path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM2 10h20M7 7h10M10 4h4M12 4v3M2 13h2m16 0h2"/>'],
  ['デスク', '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-5 0h10"/>'],
  ['トイレ', '<path d="M3 12h18v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM5 12V5a2 2 0 0 1 4 0v1M7 20v2m10-2v2"/>'],
  ['寝室', '<path d="M3 18V5m18 13v-7a2 2 0 0 0-2-2h-7v9M3 14h18M3 18h18M6 14V9h4v5m-7 4v3m18-3v3"/>'],
];

function homeCardHeading(goal, subtitle, theme, icon, action = 'adventure-open') {
  return `<button class="home-card-heading ${theme}" type="button" data-action="${action}" data-goal="${E(goal.id)}"
    aria-label="${E(goal.name)}を開く">
    <span class="home-symbol">${I(icon)}</span>
    <span class="home-card-title"><strong>${E(goal.name)}</strong><small>${E(subtitle)}</small></span>
    <span class="home-chevron" aria-hidden="true">›</span>
  </button>`;
}

function homeProgress(value, max, label) {
  const percent = max ? Math.min(100, value / max * 100) : 0;
  return `<div class="home-meter" role="progressbar" aria-label="${E(label)}" aria-valuenow="${value}" aria-valuemax="${max || 1}">
    <i style="width:${percent}%"></i></div>`;
}

function homeNextAction(goal, stage, action = null) {
  const choices = stage?.actions.filter(item => !adventureActionDone(state, item)) ?? [];
  const next = action ?? [...choices].sort((a, b) => (a.due ?? '9999-12-31').localeCompare(b.due ?? '9999-12-31')
    || a.priority - b.priority)[0];
  const candidate = next ?? (stage?.target === null && !stage.actions.length ? {
    id: stage.id, name: `${stage.name}を達成`, xp: 25,
  } : null);
  if (!candidate) return '';
  const detail = candidate.desc || (candidate.due ? `期限 ${candidate.due}` : '');
  return `<button class="home-inset home-next" type="button" data-action="${goal ? 'adventure-complete' : 'complete'}"
    data-id="${E(candidate.id)}" data-goal="${E(goal?.id)}" aria-label="${E(`達成 ${candidate.name}`)}">
    <small>次のアクション</small>
    <strong>${E(candidate.name)}</strong>
    <span class="home-next-foot"><small>${E(detail)}</small><span class="gold">+${candidate.xp} XP</span></span>
  </button>`;
}

function homeRooms(goal, current) {
  return `<ul class="home-rooms" aria-label="部屋の攻略状況">${goal.stages.map(stage => {
    const room = roomSymbols.find(([label]) => stage.name.startsWith(label));
    const clear = stageCleared(state, goal, stage);
    const status = clear ? 'clear' : stage.id === current?.id ? 'current' : '';
    const icon = room ? `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${room[1]}</svg>` : I('home');
    return `<li class="${status}">
      <span class="home-room-icon">${icon}</span>
      <span>${E(room?.[0] ?? stage.name)}</span>
      <small>${clear ? 'CLEAR' : status ? '攻略中' : '未攻略'}</small>
    </li>`;
  }).join('')}</ul>`;
}

function homeActionCard(goal) {
  const current = currentAdventureStage(state, goal);
  const cleared = goal.stages.filter(stage => stageCleared(state, goal, stage)).length;
  const cleaning = goal.template === 'cleaning';
  const label = cleaning ? 'エリアクリア' : '中目標クリア';
  return `<article class="home-card home-cleaning">
    ${homeCardHeading(goal, `攻略フェーズ · ${cleared} / ${goal.stages.length} ${label}`, 'home-mint', cleaning ? 'home' : 'quest')}
    ${homeProgress(cleared, goal.stages.length, label)}
    ${cleaning && goal.stages.length ? homeRooms(goal, current) : ''}
    ${homeNextAction(goal, current) || '<p class="home-empty">中目標とアクションを追加できます。</p>'}
  </article>`;
}

function homeWeightMap(goal, active) {
  const milestones = [{ weight: goal.weight.start, clear: true }, ...goal.stages
    .filter(stage => stage.target !== null).map(stage => ({
      weight: stage.target, clear: stageCleared(state, goal, stage), next: stage.id === active?.id,
    }))];
  const lastClear = milestones.reduce((last, item, index) => item.clear ? index : last, 0);
  const gap = 100 / milestones.length;
  return `<div class="home-map-scroll"><ol class="home-weight-map" aria-label="体重ステージマップ"
      style="--nodes:${milestones.length};--inset:${gap / 2}%;--cleared-length:${Math.max(0, lastClear) * gap}%">
    ${milestones.map(item => `<li class="${item.next ? 'current' : item.clear ? 'clear' : ''}" ${item.next ? 'aria-current="step"' : ''}>
      <span class="home-dot" aria-hidden="true"></span><span>${item.weight}</span>
      ${item.next ? '<span class="home-map-next">NEXT</span>' : item.clear ? '<span class="sr">達成済み</span>' : ''}
    </li>`).join('')}
  </ol></div>`;
}

function homeGrowthRoutines(goal, day, displayed) {
  const dayRoutines = activeAdventureRoutines(state, goal).filter(item => item.repeat === 'daily');
  const preferred = [
    dayRoutines.find(item => item.rule === 'scale'),
    dayRoutines.find(item => item.legacy === 'food-log'),
    dayRoutines.find(item => item.rule === 'walking'),
  ].filter(Boolean);
  const items = [...new Set([...preferred, ...dayRoutines])].slice(0, 3);
  if (!items.length) return '';
  return `<div class="home-inset home-growth"><small>今日の成長クエスト</small>
    ${items.map(item => {
      const details = routineDetails(state, item, day);
      displayed.add(details.occurrence);
      const name = item.rule === 'walking' && item.name === 'ウォーキングをする'
        ? `${goal.weight.walkMinutes}分間ウォーキングする`
        : item.rule === 'scale' && item.name === '朝の体重を測定する' ? '体重を測定する' : item.name;
      const action = item.rule === 'scale' ? 'adventure-weigh' : 'adventure-complete';
      const available = item.rule === 'scale' || routineReady(state, item, day);
      return details.done
        ? `<div class="home-growth-task done"><span aria-label="達成済み">✓</span><span>${E(name)}</span></div>`
        : `<button class="home-growth-task" type="button" data-action="${action}" data-goal="${E(goal.id)}"
          data-id="${E(item.id)}" data-occurrence="${E(details.occurrence)}" ${!available ? 'disabled' : ''}
          aria-label="${E(action === 'adventure-weigh' ? '体重を記録' : `達成 ${name}`)}"><span aria-hidden="true">○</span><span>${E(name)}</span></button>`;
    }).join('')}
  </div>`;
}

function homeWeightCard(goal, day, displayed) {
  const current = currentAdventureStage(state, goal);
  const average = weightAverage(state.adventures.weights, day);
  const rest = current?.target != null && average.value !== null
    ? Math.max(0, average.value - current.target) : null;
  const stage = current ? ` · Stage ${goal.stages.indexOf(current) + 1}` : '';
  return `<article class="home-card home-weight">
    ${homeCardHeading(goal, `成長フェーズ${stage}`, 'home-pink', 'heart')}
    <div class="home-weight-values">
      <div><small>現在の平均体重</small>
        ${average.value === null ? `<p class="home-weight-empty">記録 ${average.days} / 7 日</p>`
          : `<p class="home-weight-number">${average.value.toFixed(1)} <small>kg</small></p>`}
      </div>
      <div><small>次の中目標</small>
        <p class="home-weight-target gold">${current?.target != null ? `${current.target.toFixed(1)} kg` : E(current?.name || '未設定')}</p>
        ${rest === null ? '' : `<small>あと ${rest.toFixed(1)} kg</small>`}
      </div>
    </div>
    ${homeWeightMap(goal, current)}
    ${homeNextAction(goal, current)}
    ${homeGrowthRoutines(goal, day, displayed)}
  </article>`;
}

function homeMaintenanceCard(goal, day, displayed) {
  const routines = activeAdventureRoutines(state, goal);
  const daily = routines.filter(item => item.repeat === 'daily');
  const current = daily.length ? daily : routines;
  const occurrences = new Map(routines.map(item => [item.id, routineDetails(state, item, day)]));
  for (const details of occurrences.values()) displayed.add(details.occurrence);
  const done = current.filter(item => occurrences.get(item.id).done).length;
  const period = daily.length ? '今日の達成状況' : '今週の達成状況';
  return `<article class="home-card home-maintenance">
    ${homeCardHeading(goal, current.length ? `${period} ${done} / ${current.length}` : '維持ルーティンを追加できます', 'home-purple', 'moon')}
    ${current.length ? homeProgress(done, current.length, period) : ''}
  </article>`;
}

function adventureHome() {
  const day = date();
  const xp = total();
  const levelXp = xp % 200;
  const goals = state.adventures.goals;
  const growth = goals.filter(goal => adventurePhase(state, goal) === 'growth');
  const keeping = goals.filter(goal => adventurePhase(state, goal) === 'keep');
  const displayed = new Set();
  const mainCards = growth.map(goal => goal.kind === 'weight'
    ? homeWeightCard(goal, day, displayed) : homeActionCard(goal));
  const older = main();
  if (older) mainCards.push(`<article class="home-card">${homeCardHeading(older, '従来のメインクエスト', 'home-mint', 'quest', 'home-legacy')}
    ${homeNextAction(null, null, older)}</article>`);
  const maintenanceCards = keeping.map(goal => homeMaintenanceCard(goal, day, displayed));
  const others = routineCandidates(state, day).filter(item => !displayed.has(item.occurrence));
  return `<section class="home-card home-player" aria-label="プレイヤー">
    <div class="home-player-line"><strong>Lv. ${lv(xp, 200)}</strong><b class="gold">${levelXp} / 200 XP</b></div>
    ${homeProgress(levelXp, 200, 'レベル進捗')}<small>次のレベルまで ${200 - levelXp} XP</small>
    <span class="sr">累積 ${xp} XP</span>
    ${adventureTitles(state).filter(([id, , available]) => available && id === state.adventures.title).map(([, name]) => `<p class="gold">${name}</p>`).join('')}
  </section>
  <section aria-labelledby="home-main-heading">
    <div class="home-heading"><h2 id="home-main-heading">メインクエスト</h2></div>
    ${mainCards.join('') || `<div class="home-card"><p class="home-empty">${goals.length ? '攻略中のメインクエストはありません。' : '掃除やダイエットのテンプレートから始められます。'}</p>
      <button class="btn primary home-start" data-action="adventure-add">大目標を追加</button></div>`}
  </section>
  <section aria-labelledby="home-maintenance-heading">
    <div class="home-heading"><h2 id="home-maintenance-heading">維持クエスト</h2></div>
    ${maintenanceCards.join('') || '<div class="home-card"><p class="home-empty">メインクエストをクリアすると維持フェーズに移ります。</p></div>'}
  </section>
  ${homeRoutinePanel('その他のデイリークエスト', others.filter(item => item.item.repeat === 'daily'), 'その他のデイリーはありません。')}
  ${homeRoutinePanel('その他のウィークリークエスト', others.filter(item => item.item.repeat === 'weekly'), 'その他のウィークリーはありません。')}
  <div class="section"><h2>分野別ステータス</h2><button class="ghost" data-action="stats">編集</button></div>
  <section class="home-card">${state.stats.map(statRow).join('') || '<p class="home-empty">ステータスを追加できます。</p>'}</section>`;
}
