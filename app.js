(() => {
  'use strict';
  const data = window.QUIZ_DATA;
  const questions = data.questions;
  const byId = new Map(questions.map(q => [q.id, q]));
  const main = document.querySelector('#main');
  const KEY = 'po-pravilam-v1';
  const paths = {
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
    book: '<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Z"/><path d="M12 5v15M6 8h3m-3 4h3m6-4h3m-3 4h3"/>',
    chart: '<path d="M4 20V4m0 16h17M8 16v-5m5 5V6m5 10V9"/>',
    shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
    arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
    back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    cross: '<path d="m6 6 12 12M6 18 18 6"/>',
    shuffle: '<path d="M3 6h3c4 0 8 12 12 12h3m-4-4 4 4-4 4M3 18h3c1 0 2-1 3-2m6-8 3-2h3m-4-4 4 4-4 4"/>',
    bulb: '<path d="M8 17c0-3-3-3-3-7a7 7 0 0 1 14 0c0 4-3 4-3 7ZM9 21h6m-5-4v-6m4 6v-6"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-5L3 9m0-6v6h6M4 13a8 8 0 0 0 14 5l3-3m0 6v-6h-6"/>',
    search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
    external: '<path d="M14 3h7v7m0-7L10 14m0-10H4v16h16v-6"/>',
    trophy: '<path d="M8 3h8v6c0 4-2 6-4 6s-4-2-4-6V3ZM8 5H4v3c0 3 2 4 5 4m7-7h4v3c0 3-2 4-5 4m-3 3v6m-4 0h8"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  };
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.book}</svg>`;
  const esc = text => String(text).replace(/[—–]/g, '-').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const shuffle = values => { const a = [...values]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let state = { version: data.version, selected: ['server', 'admin'], size: 'all', session: null, history: [], questionStats: {} };
  let storageAvailable = true;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.questionStats && typeof saved.questionStats === 'object') {
      for (const [id, stats] of Object.entries(saved.questionStats)) {
        if (byId.has(id) && stats && Number.isSafeInteger(stats.attempts) && stats.attempts > 0 && Number.isSafeInteger(stats.errors) && stats.errors >= 0 && stats.errors <= stats.attempts) {
          state.questionStats[id] = { attempts: stats.attempts, errors: stats.errors };
        }
      }
    }
    if (saved?.version === data.version) {
      if (Array.isArray(saved.selected) && saved.selected.every(s => ['server','admin'].includes(s))) state.selected = [...new Set(saved.selected)];
      if (['all','10','20'].includes(saved.size)) state.size = saved.size;
      if (Array.isArray(saved.history)) state.history = saved.history.filter(h => Number.isInteger(h.total) && h.total > 0 && Number.isInteger(h.correct) && h.correct >= 0 && h.correct <= h.total && Number.isFinite(h.finishedAt) && typeof h.label === 'string').slice(0, 100);
      const s = saved.session;
      if (s && Array.isArray(s.items) && s.items.length > 0 && new Set(s.items.map(x => x.id)).size === s.items.length && s.items.every(x => byId.has(x.id) && Array.isArray(x.order) && x.order.length === 4 && [...x.order].sort().join() === '0,1,2,3' && (x.choice === null || Number.isInteger(x.choice) && x.choice >= 0 && x.choice < 4)) && Number.isInteger(s.index) && s.index >= 0 && s.index < s.items.length && s.items.every((x,i) => i < s.index ? x.choice !== null : i > s.index ? x.choice === null : true) && typeof s.done === 'boolean' && (!s.done || s.items.every(x => x.choice !== null))) state.session = s;
    }
  } catch { storageAvailable = false; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { storageAvailable = false; } }
  let toastTimer;
  function toast(text) { const el = document.querySelector('#toast'); el.textContent = text; el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3500); }
  const count = source => questions.filter(q => q.source === source).length;
  const totals = () => state.history.reduce((acc,h) => ({ total: acc.total + h.total, correct: acc.correct + h.correct }), {total:0,correct:0});
  const sourceName = name => name === 'server' ? 'Общие правила' : 'Администрация';
  const sessionScore = s => ({ answered: s.items.filter(x => x.choice !== null).length, correct: s.items.filter(x => x.choice === byId.get(x.id).correct).length });
  const sourceLink = q => `<a class="source-link" href="${esc(data.sources[q.source].url)}" target="_blank" rel="noopener noreferrer">Открыть источник ${icon('external')}</a>`;
  const details = q => `<details class="rule-details"><summary>Читать пункт ${esc(q.point)} целиком</summary><p class="rule-text">${esc(q.explanation)}</p>${sourceLink(q)}</details>`;
  const frequentErrors = () => Object.entries(state.questionStats)
    .filter(([, stats]) => stats.errors > 0)
    .map(([id, stats]) => ({ question: byId.get(id), ...stats }))
    .sort((a, b) => b.errors - a.errors || b.errors / b.attempts - a.errors / a.attempts || a.question.id.localeCompare(b.question.id));
  function mistakesLink() {
    return `<a class="mistakes-link" href="#mistakes">${icon('book')}<span><strong>Частые ошибки</strong><small>Правил с ошибками: ${frequentErrors().length}</small></span>${icon('arrow')}</a>`;
  }
  function go(route) { if (location.hash === '#' + route) render(); else location.hash = route; }
  function begin(ids, label) {
    const chosen = ids || questions.filter(q => state.selected.includes(q.source)).map(q => q.id);
    if (!chosen.length) return toast('Выбери хотя бы один раздел');
    const shuffled = shuffle(chosen);
    const limited = ids || state.size === 'all' ? shuffled : shuffled.slice(0, Number(state.size));
    state.session = { id: crypto.randomUUID?.() || String(Date.now()), items: limited.map(id => ({ id, order: shuffle([0,1,2,3]), choice: null })), index: 0, done: false, label: label || (state.selected.length === 2 ? 'Все разделы' : sourceName(state.selected[0])), startedAt: Date.now() };
    save(); go('quiz');
  }
  function complete() {
    const s = state.session;
    if (!s || s.done) return;
    s.done = true;
    const score = sessionScore(s);
    if (!state.history.some(h => h.id === s.id)) state.history.unshift({ id: s.id, total: s.items.length, correct: score.correct, label: s.label, finishedAt: Date.now() });
    state.history = state.history.slice(0,100); save(); go('result');
  }
  function home() {
    const sum = totals();
    const selectedCount = questions.filter(q => state.selected.includes(q.source)).length;
    const targetCount = state.size === 'all' ? selectedCount : Math.min(Number(state.size), selectedCount);
    const pending = state.session && !state.session.done;
    return `<section class="animate-in">
      <div class="intro"><h1>Тренировка</h1></div>
      ${pending ? `<div class="resume"><div><strong>Незавершённая тренировка</strong>Отвечено ${sessionScore(state.session).answered} из ${state.session.items.length}</div><button data-action="resume">Продолжить ${icon('arrow')}</button></div>` : ''}
      <div class="mini-stats"><div class="mini-stat">${icon('book')}<div><strong>${questions.length}</strong><span>вопроса в базе</span></div></div><div class="mini-stat">${icon('layers')}<div><strong>2</strong><span>раздела правил</span></div></div><div class="mini-stat">${icon('chart')}<div><strong>${sum.total ? Math.round(sum.correct / sum.total * 100) + '%' : 'Нет данных'}</strong><span>точность</span></div></div></div>
      <div class="section-heading"><h2>Разделы</h2><span>Можно выбрать оба раздела</span></div>
      <div class="topics">${['server','admin'].map(source => `<button class="topic ${state.selected.includes(source) ? 'selected' : ''}" data-source="${source}" aria-pressed="${state.selected.includes(source)}"><span class="topic-icon">${icon(source === 'server' ? 'book' : 'shield')}</span><span class="check-circle">${state.selected.includes(source) ? icon('check') : ''}</span><strong>${sourceName(source)}</strong><small>${count(source)} вопросов</small></button>`).join('')}</div>
      ${mistakesLink()}
      <div class="settings-row"><span class="settings-label">Вопросов за тренировку</span><div class="segmented" aria-label="Количество вопросов">${['10','20','all'].map(size => `<button data-size="${size}" aria-pressed="${state.size === size}" class="${state.size === size ? 'active' : ''}">${size === 'all' ? 'Все' : size}</button>`).join('')}</div></div>
      <button class="primary start-button" data-action="start" ${targetCount === 0 ? 'disabled' : ''}>Начать тренировку <span>· ${targetCount}</span> ${icon('arrow')}</button>
      <p class="quiet-note">${icon('shuffle')} Случайный порядок вопросов и ответов</p>
      ${!storageAvailable ? '<p class="storage-notice">Браузер не разрешает сохранение. Прогресс доступен, пока эта страница открыта.</p>' : ''}
    </section>`;
  }
  function quiz() {
    const s = state.session;
    if (!s) return home();
    if (s.done) return result();
    const item = s.items[s.index], q = byId.get(item.id), answered = item.choice !== null, correct = item.choice === q.correct;
    const score = sessionScore(s);
    const revealed = answered || item.revealed === true;
    return `<section class="animate-in"><div class="quiz-top"><button class="text-button" data-action="pause">${icon('back')} К тренировкам</button><span class="session-label">${icon('shuffle')} ${esc(s.label)}</span></div>
      <div class="progress-heading"><strong>Отвечено ${score.answered} из ${s.items.length}</strong><span>${Math.round(score.answered / s.items.length * 100)}%</span></div><div class="progress-track" role="progressbar" aria-label="Отвечено вопросов" aria-valuemin="0" aria-valuemax="${s.items.length}" aria-valuenow="${score.answered}"><div style="width:${score.answered / s.items.length * 100}%"></div></div>
      <div class="quiz-score"><span class="correct-count">${icon('check')} ${score.correct} верно</span><span class="wrong-count">${icon('cross')} ${score.answered - score.correct} с ошибкой</span><span>Вопрос ${s.index + 1} из ${s.items.length}</span></div>
      <article class="question-card"><div class="question-tags"><span class="source-tag">${sourceName(q.source)}</span><span class="point-tag">${esc(q.section)} · п. ${q.point}</span></div><h1 id="question-title">${esc(q.prompt)}</h1>${revealed && !answered ? '<p class="question-hint">Выберите один ответ</p>' : ''}
      ${revealed ? `<div class="answers" role="group" aria-labelledby="question-title">${item.order.map((answerIndex,i) => {
        const isCorrect = answered && answerIndex === q.correct;
        const isWrong = answered && answerIndex === item.choice && !correct;
        return `<button class="answer ${isCorrect ? 'correct' : isWrong ? 'wrong' : answered ? 'dimmed' : ''}" data-answer="${answerIndex}" ${answered ? 'disabled' : ''}><span class="answer-letter">${['А','Б','В','Г'][i]}</span><span>${esc(q.answers[answerIndex])}${isCorrect ? '<small class="answer-state">Правильный ответ</small>' : isWrong ? '<small class="answer-state">Твой ответ</small>' : ''}</span>${isCorrect ? icon('check') : isWrong ? icon('cross') : ''}</button>`;
      }).join('')}</div>` : `<button class="primary next-button" data-action="reveal">Показать варианты ответа ${icon('arrow')}</button>`}
      ${answered ? `<div class="feedback ${correct ? '' : 'error'}" role="status"><div class="feedback-title">${icon(correct ? 'check' : 'cross')}${correct ? 'Верно' : 'Неверно'}</div>${correct ? '' : `<p>Правильный ответ: <strong>${esc(q.answers[q.correct])}</strong></p>`}${details(q)}</div><button class="primary next-button" data-action="next">${s.index === s.items.length - 1 ? 'Результат' : 'Следующий вопрос'} ${icon('arrow')}</button>` : ''}</article>
      <p class="question-footnote">${storageAvailable ? 'Прогресс сохраняется автоматически.' : 'Сохранение недоступно в этом браузере.'}</p></section>`;
  }
  function result() {
    const s = state.session;
    if (!s) return home();
    if (!s.done) return quiz();
    const score = sessionScore(s), percent = Math.round(score.correct / s.items.length * 100);
    const wrong = s.items.filter(x => x.choice !== byId.get(x.id).correct);
    return `<section class="result animate-in"><h1>Результат</h1>
      <div class="result-card"><div class="result-ring" style="--score:${percent}"><div><strong>${percent}%</strong><span>правильных ответов</span></div></div><div class="result-numbers"><div><strong>${s.items.length}</strong><span>всего вопросов</span></div><div><strong class="green">${score.correct}</strong><span>правильно</span></div><div><strong class="red">${wrong.length}</strong><span>с ошибкой</span></div></div></div>
      <div class="button-stack">${wrong.length ? `<button class="primary" data-action="retry">${icon('refresh')} Повторить ошибки · ${wrong.length}</button>` : ''}<button class="${wrong.length ? 'secondary' : 'primary'}" data-action="again">${icon('shuffle')} Пройти этот набор ещё раз</button><button class="text-button" style="justify-content:center" data-action="home">К выбору тренировки ${icon('arrow')}</button></div>
      ${wrong.length ? `<div class="review"><div class="section-heading"><h2>Разбор ошибок</h2><span>${wrong.length} из ${s.items.length}</span></div>${wrong.map(item => {const q = byId.get(item.id);return `<details class="review-item"><summary><span class="rule-meta">${sourceName(q.source)} · пункт ${q.point}</span>${esc(q.prompt)}</summary><p class="red">Твой ответ: ${esc(q.answers[item.choice])}</p><p class="green">Правильный: ${esc(q.answers[q.correct])}</p><p class="rule-text">${esc(q.explanation)}</p>${sourceLink(q)}</details>`;}).join('')}</div>` : ''}</section>`;
  }
  function rules() {
    return `<section class="animate-in"><h1>Правила</h1><div class="search-box">${icon('search')}<input id="rule-search" type="search" placeholder="Поиск по тексту или номеру пункта" aria-label="Поиск правил"></div><div class="filters"><select id="rule-filter" aria-label="Раздел правил"><option value="all">Все разделы</option><option value="server">Общие правила</option><option value="admin">Администрация</option></select><span id="rule-count"></span></div><div id="rule-list"></div><div class="source-notice">Снимок правил от 29.11.2026. Изменения на форуме не загружаются автоматически.<br>${Object.values(data.sources).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>`).join(' · ')}<br>Вопросы охватывают все ${questions.length} нумерованных пункта. Ненумерованный словарь терминов не входит в набор.</div></section>`;
  }
  function updateRuleList() {
    const query = document.querySelector('#rule-search').value.toLocaleLowerCase('ru').trim();
    const filter = document.querySelector('#rule-filter').value;
    const found = questions.filter(q => (filter === 'all' || q.source === filter) && `${q.prompt} ${q.explanation}`.toLocaleLowerCase('ru').includes(query));
    document.querySelector('#rule-count').textContent = `Найдено: ${found.length}`;
    document.querySelector('#rule-list').innerHTML = found.map(q => `<details class="rule-item"><summary><span class="rule-meta">${sourceName(q.source)} · ${esc(q.section)} · пункт ${q.point}</span>${esc(q.prompt)}</summary><p class="rule-text">${esc(q.explanation)}</p>${sourceLink(q)}</details>`).join('') || `<div class="empty">${icon('search')}Ничего не найдено.<br>Попробуй другой запрос или раздел.</div>`;
  }
  function stats() {
    const sum = totals();
    return `<section class="animate-in"><h1>Статистика</h1><div class="stat-grid"><div class="stat-tile"><strong>${state.history.length}</strong><span>тренировок</span></div><div class="stat-tile"><strong>${sum.total}</strong><span>ответов</span></div><div class="stat-tile"><strong class="purple">${sum.total ? Math.round(sum.correct / sum.total * 100) + '%' : 'Нет данных'}</strong><span>точность</span></div></div><div class="section-heading"><h2>История тренировок</h2><span>Последние 100</span></div>${state.history.length ? state.history.map(h => `<div class="history-item"><div><strong>${esc(h.label)}</strong><small>${new Date(h.finishedAt).toLocaleString('ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})} · ${h.correct} из ${h.total} верно</small></div><span>${Math.round(h.correct / h.total * 100)}%</span></div>`).join('') : `<div class="empty">Нет завершённых тренировок</div><button class="primary start-button" data-action="home">Начать тренировку ${icon('arrow')}</button>`}<p class="quiet-note">История хранится в этом браузере на этом устройстве.</p></section>`;
  }
  function mistakes() {
    const entries = frequentErrors();
    return `<section class="animate-in"><button class="text-button" data-action="home">${icon('back')} К тренировкам</button><h1>Частые ошибки</h1><p class="lead">Сначала правила с наибольшим числом ошибок. Нажмите на вопрос, чтобы прочитать правило.</p>
      <div class="mistakes-list">${entries.map(({ question: q, attempts, errors }) => `<details class="rule-item"><summary><span class="rule-meta">${sourceName(q.source)} · пункт ${q.point}</span>${esc(q.prompt)}<span class="mistake-count">Ошибок: ${errors} из ${attempts} ответов (${Math.round(errors / attempts * 100)}%)</span></summary><p class="green">Правильный ответ: ${esc(q.answers[q.correct])}</p><p class="rule-text">${esc(q.explanation)}</p>${sourceLink(q)}</details>`).join('') || '<div class="empty">Ошибок пока нет. Правила появятся здесь после неверных ответов.</div>'}</div>
      <p class="question-footnote">Учитываются ответы с момента добавления этой функции, включая незавершённые тренировки и повтор ошибок. Предыдущие результаты не содержат статистики по отдельным вопросам.</p>
      <p class="question-footnote">Данные сохраняются для этого сайта в этом браузере на этом устройстве. После очистки данных сайта статистика удалится.</p>
      ${!storageAvailable ? '<p class="storage-notice">Сохранение недоступно. Статистика доступна только до закрытия страницы.</p>' : ''}</section>`;
  }
  function render({ scroll = true } = {}) {
    const route = location.hash.slice(1) || 'home';
    const views = {home,quiz,result,rules,stats,mistakes};
    main.innerHTML = (views[route] || home)();
    if (route === 'stats') main.insertAdjacentHTML('beforeend', mistakesLink());
    document.querySelectorAll('[data-nav]').forEach(a => { const active = a.dataset.nav === (['quiz','result','mistakes'].includes(route) ? 'home' : route); a.classList.toggle('active',active); if (active) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current'); });
    if (route === 'rules') updateRuleList();
    if (scroll) { window.scrollTo({top:0,behavior:'instant'}); main.focus({preventScroll:true}); }
  }
  main.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.dataset.source) {
      const source = button.dataset.source;
      state.selected = state.selected.includes(source) ? state.selected.filter(s => s !== source) : [...state.selected,source]; save(); render({scroll:false}); main.querySelector(`[data-source="${source}"]`).focus({preventScroll:true}); return;
    }
    if (button.dataset.size) { state.size = button.dataset.size; save(); render({scroll:false}); main.querySelector(`[data-size="${state.size}"]`).focus({preventScroll:true}); return; }
    if (button.dataset.answer !== undefined) {
      const s = state.session;
      if (!s || s.done || s.items[s.index].choice !== null || s.items[s.index].revealed !== true) return;
      const choice = Number(button.dataset.answer);
      if (!Number.isInteger(choice) || choice < 0 || choice >= 4) return;
      const item = s.items[s.index];
      item.choice = choice;
      const stats = state.questionStats[item.id] || { attempts: 0, errors: 0 };
      stats.attempts++;
      if (choice !== byId.get(item.id).correct) stats.errors++;
      state.questionStats[item.id] = stats;
      save(); render({scroll:false});
      const next = main.querySelector('[data-action="next"]'); next.focus({preventScroll:true});
      main.querySelector('.feedback').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',block:'nearest'});
      return;
    }
    switch (button.dataset.action) {
      case 'reveal': {
        const s = state.session;
        if (!s || s.done || s.items[s.index].choice !== null) return;
        s.items[s.index].revealed = true;
        save(); render({scroll:false});
        main.querySelector('.answer')?.focus({preventScroll:true});
        break;
      }
      case 'start': begin(); break;
      case 'resume': go('quiz'); break;
      case 'pause': go('home'); if (storageAvailable) toast('Прогресс сохранён'); break;
      case 'home': go('home'); break;
      case 'next': {
        const s = state.session;
        if (!s || s.done || s.items[s.index].choice === null) return;
        if (s.index === s.items.length - 1) complete(); else { s.index++; save(); render(); }
        break;
      }
      case 'retry': if (state.session?.done) begin(state.session.items.filter(x => x.choice !== byId.get(x.id).correct).map(x => x.id),'Работа над ошибками'); break;
      case 'again': if (state.session?.done) begin(state.session.items.map(x => x.id),state.session.label); break;
    }
  });
  main.addEventListener('input', event => { if (event.target.id === 'rule-search') updateRuleList(); });
  main.addEventListener('change', event => { if (event.target.id === 'rule-filter') updateRuleList(); });
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
  window.addEventListener('hashchange', () => render());
  render();
})();
