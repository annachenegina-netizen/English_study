// POST /api/practice — новые задания на перевод по теме грамматики (кнопка «Ещё 5 предложений»).
// В уроке всего 4 готовых перевода. Для интенсива (Влад, 23.12.2026) этого мало, поэтому
// ИИ каждый раз придумывает новые русские предложения под тему, а проверяет их как обычно /api/check.
import { checkAuth } from './_lib/auth.js';
import { askGemini } from './_lib/gemini.js';
import { TOPICS, TOPIC_NAMES_EN } from '../js/data/grammar.js';

const COUNT = 5;          // сколько предложений за раз
const MAX_SENTENCE = 160; // длиннее — уже не упражнение, а текст

const SYSTEM = `
Ты составляешь упражнения на перевод с русского на английский для русскоязычного ученика уровня A2.

Верни строго JSON: {"sentences": ["...", "...", "...", "...", "..."]} — ровно ${COUNT} предложений на русском.

Правила:
- Каждое предложение при переводе на английский ТРЕБУЕТ грамматику темы урока. Без неё перевести правильно нельзя.
- Короткие: 4-10 слов. Слова простые, бытовые.
- Разные: утверждение, «не», вопрос; разные люди (я, он, она, мы, они, ты).
- Темы — жизнь ученика: работа в маркетинге (письма, рассылки, клиенты, задачи, команда, созвоны, боты),
  его день, собака, жена, Армения, учёба английского, путешествия, еда.
- Русский — живой и естественный, как говорят люди («собаку кормят», а не «собака кормится»).
- Только понятный русский без двусмысленности. Если в русском время неочевидно — добавь слово-подсказку
  (уже, вчера, сейчас, с мая, два года).
- Не повторяй предложения, которые уже были (список ниже).
`.trim();

export default async function handler(req, res) {
  if (!checkAuth(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'Метод не поддерживается' });

  const topic = TOPICS.find((item) => item.id === req.body?.topic);
  if (!topic) return res.status(400).json({ error: 'Неизвестная тема' });

  // Что уже было: готовые задания урока и то, что ИИ давал раньше в этом уроке
  const seen = [...topic.translate, ...(Array.isArray(req.body.seen) ? req.body.seen : [])]
    .map((text) => String(text).slice(0, MAX_SENTENCE))
    .slice(0, 60);

  const task = [
    `Тема урока: ${TOPIC_NAMES_EN[topic.id]} («${topic.title}»).`,
    'Уже были:',
    ...seen.map((text) => `- ${text}`),
  ].join('\n');

  try {
    const result = await askGemini({
      system: SYSTEM,
      contents: [{ role: 'user', parts: [{ text: task }] }],
      temperature: 0.9, // повыше — чтобы предложения не повторялись от раза к разу
    });
    const sentences = (Array.isArray(result.sentences) ? result.sentences : [])
      .map((text) => String(text || '').trim())
      .filter((text) => text && text.length <= MAX_SENTENCE && !seen.includes(text))
      .slice(0, COUNT);
    if (!sentences.length) {
      return res.status(502).json({ error: 'ИИ не придумал задания. Нажми ещё раз.' });
    }
    return res.status(200).json({ sentences });
  } catch (error) {
    console.log('[practice] Задания не получились:', error.message);
    return res.status(error.status || 500).json({ error: error.message });
  }
}
