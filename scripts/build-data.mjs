import { readFile, writeFile } from 'node:fs/promises';
import { custom, punishmentTopics } from './content.mjs';

export function parseRules(text) {
  const clean = text.replace(/[\u200b\u00a0]/g, ' ');
  const matches = [...clean.matchAll(/^(\d+\.\d+)\.?\s+(.+)/gm)];
  return matches.map((match, i) => {
    let full = clean.slice(match.index, matches[i + 1]?.index ?? clean.length).trim();
    // Section titles and the unnumbered glossary are not part of a numbered rule.
    full = full.split(/\n\s*(?:Терминология|Правила игрового процесса|Игровые чаты|Правила игровых аккаунтов|Игровое имущество|Основные правила|Твинки)\s*\n/)[0].trim();
    return { point: match[1], main: match[2].trim(), full };
  });
}

function distractors(answer) {
  if (/\d/.test(answer)) {
    // Change only the first duration, preserving qualifiers and repeat-offence conditions.
    const n = Number(answer.match(/\d+/)[0]);
    const candidates = n >= 30 ? [n + 30, n + 60, n === 30 ? 15 : n - 30] : [n + 3, n + 7, n + 10];
    const range = answer.match(/(\d+)\s*([-–])\s*(\d+)/);
    if (range && range.index === answer.search(/\d/)) {
      const ranges = [[3, 7], [7, 15], [15, 30], [30, 60]].filter(([low, high]) => low !== n || high !== Number(range[3]));
      return ranges.slice(0, 3).map(([low, high]) => answer.replace(range[0], `${low} ${range[2]} ${high}`));
    }
    return candidates.map(value => answer.replace(/\d+/, String(value)));
  }
  const cases = {
    'Kick': ['Mute 30 минут', 'Jail 30 минут', 'Warn'],
    'PermBan': ['Ban 30 дней', 'Ban 15 дней', 'Warn / Ban 7 дней'],
    'PermBan + ЧС проекта': ['Ban 30 дней + ЧС проекта', 'PermBan без внесения в ЧС проекта', 'Ban 15 дней + обнуление аккаунта'],
    'PermBan с обнулением аккаунта + ЧС проекта': ['PermBan без обнуления аккаунта + ЧС проекта', 'Ban 30 дней с обнулением аккаунта', 'PermBan с обнулением аккаунта без ЧС проекта'],
    'Устное замечание + смена игрового никнейма': ['Mute 30 минут + смена игрового никнейма', 'Warn + смена игрового никнейма', 'Ban 3 дня + смена игрового никнейма'],
    'Устное замечание + смена игрового никнейма / PermBan': ['Warn + смена игрового никнейма / Ban 30 дней', 'Mute 60 минут + смена игрового никнейма', 'Jail 30 минут + смена игрового никнейма'],
    'Обнуление твинк аккаунта': ['Обнуление основного аккаунта', 'Ban 30 дней без обнуления', 'Warn без обнуления'],
    'Обнуление компании без компенсации': ['Обнуление компании с полной компенсацией', 'Ban 7 дней с сохранением компании', 'Warn с сохранением компании'],
  };
  if (!cases[answer]) throw new Error('Missing distractors: ' + answer);
  return cases[answer];
}

const questions = [];
const sources = {};
for (const name of ['server', 'admin']) {
  const source = JSON.parse(await readFile(new URL(`../sources/${name}.json`, import.meta.url), 'utf8'));
  sources[name] = { title: name === 'server' ? 'Общие правила серверов' : 'Правила и обязанности администрации', url: source.url, capturedAt: source.capturedAt };
  const manual = new Map(custom[name].map(([point, prompt, ...answers]) => [point, { prompt, answers }]));
  for (const rule of parseRules(source.text)) {
    let content = manual.get(rule.point);
    if (!content) {
      const topic = punishmentTopics[rule.point];
      if (name !== 'server' || !topic || !rule.main.includes('|')) throw new Error(`Missing question: ${name} ${rule.point}`);
      let answer = rule.main.split('|').slice(1).join('|').trim().replace(/\.$/, '');
      if (rule.point === '2.05') answer = 'Ban ' + answer;
      content = { prompt: `Какое наказание предусмотрено за ${topic}?`, answers: [answer, ...distractors(answer)] };
    }
    const sections = name === 'server' ? ['Общие положения', 'Игровой процесс', 'Игровые чаты', 'Игровые аккаунты'] : ['Общие положения', 'Игровое имущество', 'Основные правила', 'Твинк-аккаунты'];
    questions.push({ id: `${name}-${rule.point}`, source: name, point: rule.point, section: sections[Number(rule.point[0]) - 1], ...content, correct: 0, explanation: rule.full });
  }
}
const data = { version: '2026-11-29-1', sources, questions };
await writeFile(new URL('../questions.js', import.meta.url), '/* Generated from saved forum sources. Run npm run build to rebuild. */\nwindow.QUIZ_DATA = ' + JSON.stringify(data, null, 2) + ';\n');
console.log(`Built ${questions.length} questions: ${questions.filter(q => q.source === 'server').length} server + ${questions.filter(q => q.source === 'admin').length} admin.`);
