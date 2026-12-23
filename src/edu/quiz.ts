/* In-battle quiz overlay (adapted from pvz-edu/js/game.js _askSolo).
 * The game clock is paused by the caller while isEduQuizOpen() is true. */

import type { Question } from './questions';

export interface QuizResult { ok: boolean; seconds: number }

interface Pending {
  resolve: (result: QuizResult | null) => void;
  timer: number;
}

let root: HTMLDivElement | null = null;
let pending: Pending | null = null;

export function isEduQuizOpen(): boolean { return pending !== null; }

export function closeEduQuiz(): void {
  if (!pending) return;
  const current = pending;
  pending = null;
  window.clearTimeout(current.timer);
  if (root) root.hidden = true;
  current.resolve(null);
}

function eduEqual(a: string, b: string): boolean {
  const na = parseFloat(String(a).replace('×', '*').replace('÷', '/'));
  const nb = parseFloat(String(b));
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return Math.abs(na - nb) < 1e-6;
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

function isTouchQuiz(): boolean {
  return typeof matchMedia === 'function'
    && (matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches));
}

function ensureRoot(container: HTMLElement): HTMLDivElement {
  if (root?.isConnected) return root;
  const el = document.createElement('div');
  el.id = 'edu-quiz';
  el.className = 'edu-quiz';
  el.hidden = true;
  el.innerHTML = `
    <div class="edu-quiz-box" role="dialog" aria-modal="true" aria-labelledby="edu-quiz-question">
      <div class="edu-quiz-head"><span class="edu-purpose"></span><span class="edu-sub"></span></div>
      <div class="edu-passage" hidden></div>
      <div class="edu-question" id="edu-quiz-question"></div>
      <div class="edu-tip" hidden></div>
      <div class="edu-options"></div>
      <div class="edu-input-row" hidden>
        <input class="edu-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="请输入答案" aria-label="答案输入框"/>
        <button class="wood-button edu-submit" type="button">提交</button>
      </div>
      <div class="edu-keypad" hidden></div>
      <div class="edu-feedback" role="status" hidden></div>
    </div>`;
  container.append(el);
  root = el;
  return el;
}

export function askEduQuiz(container: HTMLElement, purpose: string, question: Question): Promise<QuizResult | null> {
  if (pending) closeEduQuiz();
  return new Promise<QuizResult | null>(resolve => {
    const el = ensureRoot(container);
    el.hidden = false;
    const purposeEl = el.querySelector<HTMLElement>('.edu-purpose')!;
    const subEl = el.querySelector<HTMLElement>('.edu-sub')!;
    const passageEl = el.querySelector<HTMLElement>('.edu-passage')!;
    const questionEl = el.querySelector<HTMLElement>('.edu-question')!;
    const tipEl = el.querySelector<HTMLElement>('.edu-tip')!;
    const optionsEl = el.querySelector<HTMLElement>('.edu-options')!;
    const inputRow = el.querySelector<HTMLElement>('.edu-input-row')!;
    const input = el.querySelector<HTMLInputElement>('.edu-input')!;
    const submit = el.querySelector<HTMLButtonElement>('.edu-submit')!;
    const keypad = el.querySelector<HTMLElement>('.edu-keypad')!;
    const feedback = el.querySelector<HTMLElement>('.edu-feedback')!;

    purposeEl.textContent = purpose;
    subEl.textContent = question.sub || '';
    subEl.hidden = !question.sub;
    passageEl.hidden = !question.passage;
    passageEl.textContent = question.passage || '';
    questionEl.textContent = question.text;
    tipEl.hidden = !question.tip;
    tipEl.textContent = question.tip ? `提示：${question.tip}` : '';
    optionsEl.innerHTML = '';
    keypad.innerHTML = '';
    keypad.hidden = true;
    keypad.classList.remove('is-letter');
    feedback.hidden = true;
    feedback.textContent = '';
    feedback.classList.remove('ok', 'no');
    optionsEl.hidden = !!question.input;
    inputRow.hidden = !question.input;

    let answered = false;
    let seconds = 0;
    const started = performance.now();
    const current: Pending = {
      timer: 0,
      resolve: result => resolve(result),
    };

    const complete = (ok: boolean) => {
      if (answered) return;
      answered = true;
      seconds = Math.max(0, (performance.now() - started) / 1000);
      const wait = ok ? 600 : 1400;
      current.timer = window.setTimeout(() => {
        if (pending === current) pending = null;
        el.hidden = true;
        resolve({ ok, seconds });
      }, wait);
    };
    const showFeedback = (ok: boolean) => {
      feedback.hidden = false;
      feedback.classList.toggle('ok', ok);
      feedback.classList.toggle('no', !ok);
      feedback.textContent = ok
        ? '回答正确！'
        : `正确答案：${question.answer}${question.tip ? ` · 提示：${question.tip}` : ''}`;
      complete(ok);
    };

    if (!question.input) {
      for (const option of question.options ?? []) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'edu-option';
        button.textContent = option;
        button.onclick = () => {
          if (answered) return;
          const ok = option === question.answer;
          optionsEl.querySelectorAll<HTMLButtonElement>('.edu-option').forEach(other => {
            other.disabled = true;
            if (other.textContent === question.answer) other.classList.add('right');
          });
          if (!ok) button.classList.add('wrong');
          showFeedback(ok);
        };
        optionsEl.append(button);
      }
    } else {
      const touch = isTouchQuiz();
      const numeric = !Number.isNaN(parseFloat(question.answer));
      input.value = '';
      input.disabled = false;
      input.readOnly = touch;
      input.inputMode = touch ? 'none' : 'text';
      submit.disabled = false;
      const submitAnswer = () => {
        if (answered) return;
        const ok = input.value.trim() !== '' && eduEqual(input.value, question.answer);
        input.disabled = true;
        submit.disabled = true;
        showFeedback(ok);
      };
      submit.onclick = submitAnswer;
      input.onkeydown = event => {
        if (event.key === 'Enter') { event.preventDefault(); submitAnswer(); }
      };
      if (numeric || touch) {
        const keys = numeric
          ? ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', '⌫']
          : ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', 'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'z', 'x', 'c', 'v', 'b', 'n', 'm', '⌫'];
        keypad.hidden = false;
        keypad.classList.toggle('is-letter', !numeric);
        for (const key of keys) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'edu-key';
          button.textContent = key;
          button.onclick = () => {
            if (answered) return;
            if (key === '⌫') input.value = input.value.slice(0, -1);
            else if (key === '.') { if (!input.value.includes('.')) input.value += '.'; }
            else input.value += key;
            if (!touch) input.focus();
          };
          keypad.append(button);
        }
      }
      if (touch) input.blur();
      else window.setTimeout(() => { if (!answered) input.focus(); }, 40);
    }

    pending = current;
  });
}
