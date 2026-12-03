import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const code = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const questions = ['server-1.01', 'admin-1.01'].map(id => ({ id, source: id.split('-')[0], point: '1.01', correct: 0, prompt: `Вопрос ${id}?`, answers: ['Верный', 'Неверный', 'Вариант 3', 'Вариант 4'], explanation: `Полный текст ${id}` }));
const session = () => ({ id: 'test', items: questions.map(q => ({ id: q.id, order: [0, 1, 2, 3], choice: null })), index: 0, done: false, label: 'Тест' });
let stored = JSON.stringify({ version: 'test', selected: ['server'], size: 'all', history: [], session: session() });

function load(route = 'quiz') {
  const handlers = {};
  const element = { focus() {}, scrollIntoView() {} };
  const main = { innerHTML: '', focus() {}, addEventListener(type, fn) { handlers[type] = fn; }, querySelector() { return element; }, insertAdjacentHTML(_, html) { this.innerHTML += html; } };
  const location = { hash: `#${route}` };
  const context = {
    window: { QUIZ_DATA: { version: 'test', questions, sources: { server: { url: 'https://example.com' }, admin: { url: 'https://example.com' } } }, addEventListener(type, fn) { handlers[type] = fn; }, scrollTo() {} },
    document: { querySelector() { return main; }, querySelectorAll() { return []; } },
    localStorage: { getItem() { return stored; }, setItem(_, value) { stored = value; } },
    location, matchMedia: () => ({ matches: true }), setTimeout, clearTimeout,
  };
  vm.runInNewContext(code, context);
  return { main, click(dataset) { handlers.click({ target: { closest: () => ({ dataset }) } }); }, navigate(route) { location.hash = `#${route}`; handlers.hashchange(); } };
}
const state = () => JSON.parse(stored);
let app = load();
app.click({ action: 'reveal' });
assert.deepEqual(state().questionStats, {}, 'Revealing answers must not count as an attempt');
app.click({ answer: '1' });
assert.deepEqual(state().questionStats['server-1.01'], { attempts: 1, errors: 1 });
app.click({ answer: '1' });
assert.equal(state().questionStats['server-1.01'].attempts, 1, 'Duplicate clicks must not count');
app = load();
assert.deepEqual(state().questionStats['server-1.01'], { attempts: 1, errors: 1 }, 'Reload retains counters');
app.click({ action: 'next' });
app.click({ action: 'reveal' });
app.click({ answer: '0' });
assert.deepEqual(state().questionStats['admin-1.01'], { attempts: 1, errors: 0 });
app.navigate('mistakes');
assert.ok(app.main.innerHTML.includes('Полный текст server-1.01'));
assert.ok(!app.main.innerHTML.includes('Полный текст admin-1.01'), 'Correct-only questions are omitted');
assert.ok(app.main.innerHTML.includes('Ошибок: 1 из 1 ответов (100%)'));
// A new training keeps aggregate statistics and counts a new attempt.
stored = JSON.stringify({ ...state(), session: session() });
app = load();
app.click({ action: 'reveal' });
app.click({ answer: '0' });
assert.deepEqual(state().questionStats['server-1.01'], { attempts: 2, errors: 1 });
app.navigate('mistakes');
assert.ok(app.main.innerHTML.includes('Ошибок: 1 из 2 ответов (50%)'));
stored = JSON.stringify({ ...state(), questionStats: { 'server-1.01': { attempts: 5, errors: 2 }, 'admin-1.01': { attempts: 3, errors: 3 }, invalid: { attempts: 1, errors: 1 } } });
app = load('mistakes');
assert.ok(app.main.innerHTML.indexOf('Вопрос admin-1.01?') < app.main.innerHTML.indexOf('Вопрос server-1.01?'), 'Most errors first');
app.navigate('home');
assert.ok(app.main.innerHTML.indexOf('class="topics"') < app.main.innerHTML.indexOf('class="mistakes-link"'));
assert.ok(app.main.innerHTML.includes('Правил с ошибками: 2'));
console.log('Passed: immediate persistence, reload, duplicate protection, correct attempts, cumulative statistics, rule text, ranking, home entry.');
