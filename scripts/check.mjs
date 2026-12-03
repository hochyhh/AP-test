import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const context = { window: {} };
vm.runInNewContext(await readFile(new URL('../questions.js', import.meta.url), 'utf8'), context);
const { questions } = context.window.QUIZ_DATA;
const ids = new Set(questions.map(q => q.id));
assert.equal(ids.size, questions.length, 'Duplicate questions');
for (const source of ['server', 'admin']) {
  const raw = JSON.parse(await readFile(new URL(`../sources/${source}.json`, import.meta.url), 'utf8'));
  const points = [...raw.text.matchAll(/^(\d+\.\d+)\.?\s+/gm)].map(m => m[1]);
  assert.equal(questions.filter(q => q.source === source).length, points.length);
  for (const point of points) assert.ok(ids.has(`${source}-${point}`), `Missing point ${source} ${point}`);
}
for (const q of questions) {
  assert.equal(q.answers.length, 4, q.id);
  assert.equal(new Set(q.answers.map(a => a.toLowerCase().trim())).size, 4, `Duplicate answers ${q.id}`);
  assert.ok(q.explanation.startsWith(q.point), `Wrong source ${q.id}`);
  assert.ok(q.correct >= 0 && q.correct < 4);
  assert.ok(q.prompt.endsWith('?'));
  assert.ok(!q.explanation.includes('Терминология'), 'Glossary leaked into point');
  for (const answer of q.answers) {
    const range = answer.match(/(\d+)\s*[-–]\s*(\d+)/);
    if (range) assert.ok(Number(range[1]) <= Number(range[2]), `Invalid duration range ${q.id}: ${answer}`);
  }
}
assert.equal(questions.find(q => q.id === 'server-2.18').answers[0], 'Mute 30 минут');
assert.equal(questions.find(q => q.id === 'admin-3.07').answers[0], '3 дня');
assert.ok(questions.find(q => q.id === 'admin-3.26').explanation.includes('90 дней'));
assert.ok(questions.find(q => q.id === 'server-2.19').explanation.includes('Исключение'));
console.log(`Passed: ${questions.length} questions, exact source coverage, four unique answers, source notes, MG and evidence retention.`);
