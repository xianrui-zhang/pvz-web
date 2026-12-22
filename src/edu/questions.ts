/* Question engine + learning statistics (ported from pvz-edu/js/questions.js).
 * Pure logic: no DOM access, safe to run outside the browser for tests. */

import { BANKS, type CustomMathQuestion, type EnglishWord, type PinyinChar } from './banks';
import { localDB, type StatRecord } from './store';

export type EduSubject = 'pinyin' | 'english' | 'math';
export type AnswerMode = 'choice' | 'input';

export interface Question {
  text: string;
  sub: string;
  options: string[] | null;
  answer: string;
  tip: string;
  kp: string;
  input: boolean;
}

interface CustomBanks {
  pinyinChars: PinyinChar[];
  englishWords: EnglishWord[];
  mathQuestions: CustomMathQuestion[];
}

const SafeStore = {
  _mem: {} as Record<string, string>,
  get(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return this._mem[key] ?? null; }
  },
  set(key: string, value: string): void {
    try { localStorage.setItem(key, value); } catch { this._mem[key] = value; }
  },
  remove(key: string): void {
    try { localStorage.removeItem(key); } catch { delete this._mem[key]; }
  },
};

export class QuestionEngine {
  config: { subject: EduSubject; grade: number; answerMode: AnswerMode; battleSpeed: boolean } = {
    subject: 'pinyin', grade: 4, answerMode: 'choice', battleSpeed: true,
  };
  custom: CustomBanks = { pinyinChars: [], englishWords: [], mathQuestions: [] };
  ready: Promise<void> = Promise.resolve();

  constructor() {
    this.loadCustom();
  }

  private _rand<T>(arr: readonly T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
  private _ri(a: number, b: number): number { return a + Math.floor(Math.random() * (b - a + 1)); }
  private _shuffle<T>(arr: readonly T[]): T[] {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  private _choice(text: string, sub: string, correct: string | number, distractors: readonly (string | number)[], tip: string, kp: string): Question {
    const answer = String(correct);
    const options = this._shuffle([answer, ...distractors.map(String)]);
    return { text, sub, options, answer, tip: tip || '', kp, input: false };
  }
  private _input(text: string, sub: string, answer: string | number, tip: string, kp: string): Question {
    return { text, sub, options: null, answer: String(answer), tip: tip || '', kp, input: true };
  }

  // ==================== 拼音 ====================
  private _genPinyin(grade: number): Question {
    const P = BANKS.pinyin;
    const allYunmu = P.yunmu_single.concat(P.yunmu_compound);
    const types = ['char2p', 'p2char', 'classify', 'spell'];
    if (grade >= 2) types.push('zhengti', 'sanpin');
    if (grade >= 3) types.push('sanpin', 'biaodiao');
    const t = this._rand(types);

    if (t === 'char2p') {
      const pool = this.custom.pinyinChars.length && Math.random() < 0.5 ? this.custom.pinyinChars : P.chars;
      const w = this._rand(pool);
      const others = pool.filter(x => x.p !== w.p);
      const ds = this._shuffle(others).slice(0, 3).map(x => x.p);
      return this._choice(`" ${w.h} " 的正确拼音是？`, '给汉字选拼音', w.p, ds.length === 3 ? ds : P.chars.slice(0, 3).map(x => x.p), '', '拼音标注');
    }
    if (t === 'p2char') {
      const pool = this.custom.pinyinChars.length && Math.random() < 0.5 ? this.custom.pinyinChars : P.chars;
      const w = this._rand(pool);
      const ds = this._shuffle(pool.filter(x => x.h !== w.h)).slice(0, 3).map(x => x.h);
      return this._choice(`拼音" ${w.p} "对应的汉字是？`, '给拼音选汉字', w.h, ds, '', '拼音认读');
    }
    if (t === 'classify') {
      const items = [
        { v: this._rand(P.shengmu), c: '声母' },
        { v: this._rand(allYunmu), c: '韵母' },
        { v: this._rand(P.zhengti), c: '整体认读音节' },
      ];
      const it = this._rand(items);
      return this._choice(`" ${it.v} " 属于哪一类？`, '字母分类', it.c, ['声母', '韵母', '整体认读音节'].filter(x => x !== it.c), '整体认读音节要整体记忆，不用拼读。', '拼音分类');
    }
    if (t === 'spell') {
      const s = this._rand(P.shengmu.filter(x => x.length <= 1));
      const y = this._rand(allYunmu);
      const correct = s + y;
      const ds = [y + s, s + this._rand(allYunmu.filter(x => x !== y)), this._rand(P.zhengti)].filter(x => x !== correct);
      const two = P.yunmu_compound.includes(y);
      return this._choice(`声母" ${s} "和韵母" ${y} "拼在一起是？`, '拼音组合', correct, ds.slice(0, 3), two ? BANKS.pinyin.koujue.liangpin : '', '拼读组合');
    }
    if (t === 'zhengti') {
      const zt = this._rand(P.zhengti);
      const ds: string[] = [];
      let guard = 0;
      while (ds.length < 3 && guard++ < 200) {
        const s = this._rand(P.shengmu), y = this._rand(allYunmu);
        const c = s + y;
        if (c !== zt && !P.zhengti.includes(c) && !ds.includes(c)) ds.push(c);
      }
      return this._choice('下面哪一个是整体认读音节？', '整体认读', zt, ds, BANKS.pinyin.koujue.zhengti, '整体认读音节');
    }
    if (t === 'sanpin') {
      const san = ['guā','huá','xià','jiā','kuài','shuō','guǒ','huā','jiǎo','xióng','zuò','huài'];
      const liang = ['bā','mǔ','dà','tì','nǚ','lè','pó','fǎ','sì','bǐ','mǎ','tè'];
      const pickSan = Math.random() < 0.5;
      const correct = pickSan ? this._rand(san) : this._rand(liang);
      const ds = this._shuffle(pickSan ? liang : san).slice(0, 3);
      return this._choice('下面哪一个音节是' + (pickSan ? '三' : '两') + '拼音节？', '拼读判断', correct, ds, BANKS.pinyin.koujue.sanpin, '三拼音节');
    }
    const pairs = [['iu', 'u'], ['ui', 'i'], ['ao', 'a'], ['ou', 'o']];
    const pr = this._rand(pairs);
    return this._choice(`" ${pr[0]} " 两个字母并列时，声调应标在谁上面？`, '标调规则', pr[1], pr[0].split('').filter(x => x !== pr[1]), BANKS.pinyin.koujue.biaodiao, '标调规则');
  }

  // ==================== 英语 ====================
  private _genEnglish(grade: number): Question {
    let pool = BANKS.english.filter(w => w.grade <= grade);
    if (pool.length < 8) pool = BANKS.english.filter(w => w.grade <= grade + 1);
    const words = this.custom.englishWords.length ? this.custom.englishWords.concat(pool) : pool;

    if (this.config.answerMode === 'input' && Math.random() < 0.6) {
      const w = this._rand(words);
      return this._input(`请拼写：" ${w.zh} " 的英语单词`, '看中文拼英语', w.en, '', '英译拼写');
    }
    const t = Math.random() < 0.5 ? 'e2z' : 'z2e';
    const w = this._rand(words);
    const others = words.filter(x => x.zh !== w.zh && x.en !== w.en);
    const ds = this._shuffle(others).slice(0, 3);
    if (t === 'e2z') {
      return this._choice(`" ${w.en} " 的中文意思是？`, '看英文选中文', w.zh, ds.map(x => x.zh), '', '英译中');
    }
    return this._choice(`" ${w.zh} " 的英语是？`, '看中文选英语', w.en, ds.map(x => x.en), '', '中译英');
  }

  // ==================== 数学 ====================
  private _genMath(grade: number): Question {
    if (this.custom.mathQuestions.length && Math.random() < 0.5) {
      const q = this._rand(this.custom.mathQuestions);
      return { text: q.q, sub: '自定义题库', options: null, answer: String(q.a), tip: '', kp: q.kp || '自定义', input: true };
    }
    const g = grade;
    if (g === 1) {
      const t = Math.random() < 0.5 ? 'a10' : 'a20';
      if (t === 'a10') {
        const a = this._ri(1, 9), b = this._ri(1, 9 - a + 1);
        return Math.random() < 0.5
          ? this._input(`${a} + ${b} = ?`, '10以内加法', a + b, '', '10以内加减法')
          : this._input(`${a + b} - ${a} = ?`, '10以内减法', b, '', '10以内加减法');
      }
      const a = this._ri(5, 18), b = this._ri(2, 20 - a);
      return Math.random() < 0.5
        ? this._input(`${a} + ${b} = ?`, '20以内加法', a + b, '', '20以内加减法')
        : this._input(`${a + b} - ${b} = ?`, '20以内减法', a, '', '20以内加减法');
    }
    if (g === 2) {
      if (Math.random() < 0.5) {
        const a = this._ri(11, 89), b = this._ri(11, 99 - a);
        return Math.random() < 0.5
          ? this._input(`${a} + ${b} = ?`, '100以内加法', a + b, '', '100以内加减法')
          : this._input(`${a + b} - ${b} = ?`, '100以内减法', a, '', '100以内加减法');
      }
      const a = this._ri(2, 9), b = this._ri(2, 9);
      return this._input(`${a} × ${b} = ?`, '表内乘法', a * b, BANKS.math.koujue.chengfa, '表内乘法');
    }
    if (g === 3) {
      if (Math.random() < 0.5) {
        const a = this._ri(2, 9), b = this._ri(2, 9);
        return this._input(`${a * b} ÷ ${a} = ?`, '表内除法', b, BANKS.math.koujue.chufa, '表内除法');
      }
      const a = this._ri(2, 9), b = this._ri(2, 9), c = this._ri(2, 20);
      return this._input(`${a} × ${b} + ${c} = ?`, '两步混合运算', a * b + c, BANKS.math.koujue.yunsuan, '四则混合运算');
    }
    if (g === 4) {
      const t = Math.random();
      if (t < 0.06) {
        const a = this._ri(2, 15), b = this._ri(2, 15), c = this._ri(2, 6);
        return this._input(`(${a} + ${b}) × ${c} = ?`, '带括号混合运算', (a + b) * c, BANKS.math.koujue.yunsuan, '四则混合运算');
      }
      if (t < 0.12) {
        const d = this._ri(2, 6), c = d * this._ri(2, 6), a = this._ri(3, 9), b = this._ri(3, 9);
        return this._input(`${a} × ${b} − ${c} ÷ ${d} = ?`, '乘除混合运算', a * b - c / d, BANKS.math.koujue.yunsuan, '四则混合运算');
      }
      if (t < 0.16) {
        const p = this._ri(2, 6), q = this._ri(2, 6);
        return this._input(`果园里有 ${p} 棵桃树，梨树的棵数是桃树的 ${q} 倍，梨树有多少棵？`, '倍数应用题', p * q, '', '简单应用题');
      }
      if (t < 0.40) return this._genOpLaws();
      if (t < 0.58) return this._genBigNumbers();
      if (t < 0.72) return this._genAngles();
      if (t < 0.84) return this._genMul2();
      return this._genQuantity();
    }
    if (g === 5) {
      const a = (this._ri(10, 900) / 10).toFixed(1), b = (this._ri(10, 900) / 10).toFixed(1);
      const A = parseFloat(a), B = parseFloat(b);
      return Math.random() < 0.5
        ? this._input(`${a} + ${b} = ?`, '小数加法', +(A + B).toFixed(2), '', '小数加减法')
        : this._input(`${Math.max(A, B)} − ${Math.min(A, B)} = ?`, '小数减法', +Math.abs(A - B).toFixed(2), '', '小数加减法');
    }
    const t = Math.random();
    if (t < 0.4) {
      const a = this._ri(2, 20), b = this._ri(2, 9), c = this._ri(2, 9), d = this._ri(2, 5);
      return this._input(`${a} × ${b} + ${c} × ${d} = ?`, '多步混合运算', a * b + c * d, BANKS.math.koujue.yunsuan, '四则混合运算');
    }
    const v = this._ri(20, 60), h = this._ri(2, 5);
    return this._input(`一辆汽车每小时行驶 ${v} 千米，行驶了 ${h} 小时，一共行驶多少千米？`, '行程应用题', v * h, '', '简单应用题');
  }

  private _genOpLaws(): Question {
    const t = this._rand(['addNice', 'mulNice', 'distributive', 'minusNice', 'lawName', 'fillBlank']);
    if (t === 'addNice') {
      const p = this._ri(11, 88), q = 100 - p, c = this._ri(11, 89);
      return this._input(`${p} + ${c} + ${q} = ?`, '加法简便计算', 100 + c, '', '运算律·加法');
    }
    if (t === 'mulNice') {
      const pair = this._rand([[25, 4], [125, 8], [50, 2], [20, 5]]);
      const p = pair[0], q = pair[1], a = this._ri(2, 9);
      return this._input(`${a} × ${p} × ${q} = ?`, '乘法简便计算', a * p * q, '', '运算律·乘法');
    }
    if (t === 'distributive') {
      const c = this._rand([12, 15, 16, 24, 25, 35, 45]);
      const a = this._ri(11, 89), b = 100 - a;
      return this._input(`${a} × ${c} + ${b} × ${c} = ?`, '乘法分配律简便计算', 100 * c, '', '运算律·乘法分配律');
    }
    if (t === 'minusNice') {
      const b = this._ri(11, 89), c = 100 - b, a = this._ri(150, 500);
      return this._input(`${a} − ${b} − ${c} = ?`, '连减简便计算', a - 100, '', '运算律·减法性质');
    }
    if (t === 'lawName') {
      const laws: [string, string][] = [
        ['加法交换律', 'a + b = b + a'],
        ['加法结合律', '(a + b) + c = a + (b + c)'],
        ['乘法交换律', 'a × b = b × a'],
        ['乘法结合律', '(a × b) × c = a × (b × c)'],
        ['乘法分配律', '(a + b) × c = a × c + b × c'],
        ['减法的性质', 'a − b − c = a − (b + c)'],
      ];
      const law = this._rand(laws);
      const ds = this._shuffle(laws.filter(x => x[0] !== law[0])).slice(0, 3).map(x => x[0]);
      return this._choice(`等式「${law[1]}」运用的是什么运算律？`, '认识运算律', law[0], ds, '', '运算律·辨析');
    }
    const kind = this._rand(['addSwap', 'addAssoc', 'mulSwap', 'mulDist']);
    if (kind === 'addSwap') {
      const a = this._ri(11, 45), b = this._ri(46, 99 - a);
      return this._input(`根据加法交换律：${a} + ${b} = ${b} + ( )，( )里应填几？`, '运算律填空', a, '', '运算律·加法');
    }
    if (kind === 'addAssoc') {
      const a = this._ri(11, 60), b = this._ri(11, 60), c = this._ri(11, 60);
      return this._input(`根据加法结合律：(${a} + ${b}) + ${c} = ${a} + (${b} + ( ))，( )里应填几？`, '运算律填空', c, '', '运算律·加法');
    }
    if (kind === 'mulSwap') {
      const a = this._ri(2, 9);
      let b = this._ri(2, 9); if (b === a) b = a === 9 ? 1 : a + 1;
      return this._input(`根据乘法交换律：${a} × ${b} = ${b} × ( )，( )里应填几？`, '运算律填空', a, '', '运算律·乘法');
    }
    const a = this._ri(2, 9), c = this._ri(2, 9);
    let d = this._ri(2, 9); if (d === c) d = c === 9 ? 8 : c + 1;
    return this._input(`根据乘法分配律：${a} × (${c} + ${d}) = ${a} × ${c} + ${a} × ( )，( )里应填几？`, '运算律填空', d, '', '运算律·乘法分配律');
  }

  private _genBigNumbers(): Question {
    const t = this._rand(['wan', 'yi', 'round', 'compare', 'compose']);
    if (t === 'wan') {
      const w = this._ri(11, 999);
      return this._input(`${w * 10000} 改写成用「万」作单位的数是 ( ) 万。`, '大数改写', w, '', '大数·改写');
    }
    if (t === 'yi') {
      const y = this._ri(11, 99);
      return this._input(`${y * 100000000} 改写成用「亿」作单位的数是 ( ) 亿。`, '大数改写', y, '', '大数·改写');
    }
    if (t === 'round') {
      const base = this._ri(11, 98), extra = this._ri(1, 9999);
      const num = base * 10000 + extra;
      const ans = extra >= 5000 ? base + 1 : base;
      return this._input(`${num} 四舍五入到万位约是 ( ) 万。`, '求近似数', ans, '', '大数·近似数');
    }
    if (t === 'compare') {
      let a = this._ri(100, 999) * 10000 + this._ri(0, 9999);
      let b = this._ri(100, 999) * 10000 + this._ri(0, 9999);
      while (b === a) b = this._ri(100, 999) * 10000 + this._ri(0, 9999);
      const ans = a > b ? '>' : '<';
      return this._choice(`比较大小：${a} ○ ${b}，○ 里应填什么？`, '大数比较大小', ans, ['>', '<', '='].filter(x => x !== ans), '', '大数·比较大小');
    }
    const places: [number, string][] = [
      [10000000, '千万'], [1000000, '百万'], [100000, '十万'], [10000, '万'],
      [1000, '千'], [100, '百'], [10, '十'], [1, '个'],
    ];
    const picked = this._shuffle(places).slice(0, 3);
    const comps = picked.map(([v, name]) => ({ v, name, d: this._ri(1, 9) }));
    const correct = comps.reduce((s, c) => s + c.d * c.v, 0);
    const desc = comps.map(c => `${c.d} 个${c.name}`).join('、');
    const wrong = new Set<number>();
    let guard = 0;
    while (wrong.size < 3 && guard++ < 80) {
      const c = this._rand(comps);
      const nv = Math.random() < 0.5 ? c.v * 10 : Math.floor(c.v / 10);
      if (!nv) continue;
      const cand = correct - c.d * c.v + c.d * nv;
      if (cand > 0 && cand !== correct && !wrong.has(cand)) wrong.add(cand);
    }
    let k = 1;
    while (wrong.size < 3) {
      const cand = correct + k * 1000;
      if (cand !== correct && !wrong.has(cand)) wrong.add(cand);
      k++;
    }
    return this._choice(`一个数由 ${desc} 组成，这个数是？`, '数的组成', correct, [...wrong], '', '大数·数的组成');
  }

  private _genAngles(): Question {
    const t = this._rand(['complement', 'classify', 'triangle', 'concept']);
    if (t === 'complement') {
      const kind = this._rand(['right', 'straight', 'round']);
      if (kind === 'right') {
        const x = this._ri(10, 80);
        return this._input(`一个直角减去 ${x}° 的角，剩下的角是多少度？`, '角度计算', 90 - x, '', '线与角·角度计算');
      }
      if (kind === 'straight') {
        const x = this._ri(15, 165);
        return this._input(`一个平角减去 ${x}° 的角，剩下的角是多少度？`, '角度计算', 180 - x, '', '线与角·角度计算');
      }
      const x = this._ri(20, 340);
      return this._input(`一个周角减去 ${x}° 的角，剩下的角是多少度？`, '角度计算', 360 - x, '', '线与角·角度计算');
    }
    if (t === 'classify') {
      const kinds: [string, number][] = [
        ['锐角', this._ri(10, 80)], ['直角', 90], ['钝角', this._ri(100, 170)], ['平角', 180], ['周角', 360],
      ];
      const [name, deg] = this._rand(kinds);
      const ds = this._shuffle(['锐角', '直角', '钝角', '平角', '周角'].filter(x => x !== name)).slice(0, 3);
      return this._choice(`一个 ${deg}° 的角是什么角？`, '角的分类', name, ds, '', '线与角·角的分类');
    }
    if (t === 'triangle') {
      const pairs = [[30, 45], [45, 60], [45, 90], [30, 90], [60, 90], [90, 90]];
      const pr = this._rand(pairs);
      return this._input(`用一副三角板拼角：${pr[0]}° 的角和 ${pr[1]}° 的角拼在一起，是多少度？`, '三角板拼角', pr[0] + pr[1], '', '线与角·三角板');
    }
    const bank = [
      { q: '下面关于线段的说法，正确的是？', a: '线段有两个端点，可以量出长度',
        d: ['线段只有一个端点', '线段可以向两端无限延伸', '线段没有端点'] },
      { q: '下面关于射线的说法，正确的是？', a: '射线只有一个端点，可以向一端无限延伸',
        d: ['射线有两个端点', '射线可以向两端无限延伸', '射线没有端点'] },
      { q: '下面关于直线的说法，正确的是？', a: '直线没有端点，可以向两端无限延伸',
        d: ['直线只有一个端点', '直线有两个端点', '直线可以量出长度'] },
      { q: '下面关于垂直的说法，正确的是？', a: '两条直线相交成直角，这两条直线互相垂直',
        d: ['两条直线相交，就一定互相垂直', '两条直线互相垂直，它们一定不相交', '两条直线相交成锐角，这两条直线互相垂直'] },
      { q: '下面关于平行的说法，正确的是？', a: '同一平面内不相交的两条直线互相平行',
        d: ['两条直线相交，它们就互相平行', '两条互相平行的直线一定相交', '两条平行线之间的距离不相等'] },
    ];
    const item = this._rand(bank);
    return this._choice(item.q, '线的认识', item.a, item.d, '', '线与角·概念');
  }

  private _genMul2(): Question {
    const t = this._rand(['mul3x2', 'change', 'estimate', 'pattern']);
    if (t === 'mul3x2') {
      const a = this._ri(101, 999), b = this._ri(11, 99);
      return this._input(`${a} × ${b} = ?`, '三位数乘两位数', a * b, '', '整数乘法·三位数乘两位数');
    }
    if (t === 'change') {
      const a = this._ri(12, 49), b = this._ri(11, 49), k = this._rand([2, 3, 4, 5, 10]);
      return this._input(`已知 ${a} × ${b} = ${a * b}，那么 ${a * k} × ${b} = ?`, '积的变化规律', a * b * k, '', '整数乘法·积的变化规律');
    }
    if (t === 'estimate') {
      const a = this._ri(2, 9) * 100 + this._ri(-3, 3);
      const b = this._ri(2, 9) * 10 + this._ri(-2, 2);
      const ans = Math.round(a / 100) * 100 * (Math.round(b / 10) * 10);
      const ds = [ans * 10, Math.round(ans / 10), ans * 100].filter(x => x !== ans);
      return this._choice(`估算：${a} × ${b} 的积大约是？`, '乘法估算', ans, ds.slice(0, 3), '', '整数乘法·估算');
    }
    const pats: [string, string, number][] = [
      ['11 × 11 = 121，111 × 111 = 12321', '1111 × 1111', 1111 * 1111],
      ['9 × 9 = 81，99 × 99 = 9801', '999 × 999', 999 * 999],
      ['142857 × 1 = 142857，142857 × 2 = 285714', '142857 × 3', 142857 * 3],
      ['1 × 9 + 2 = 11，12 × 9 + 3 = 111', '123 × 9 + 4', 123 * 9 + 4],
    ];
    const pa = this._rand(pats);
    return this._input(`找规律：${pa[0]}，那么 ${pa[1]} = ?`, '找规律', pa[2], '', '整数乘法·找规律');
  }

  private _genQuantity(): Question {
    const t = this._rand(['totalPrice', 'price', 'count', 'distance', 'speed', 'time', 'meet', 'sumPart']);
    const items = [['笔记本', '本'], ['钢笔', '支'], ['故事书', '本'], ['铅笔', '支'], ['面包', '个'], ['苹果', '个']];
    if (t === 'totalPrice') {
      const it = this._rand(items), p = this._ri(3, 15), n = this._ri(2, 9);
      return this._input(`每${it[1]}${it[0]} ${p} 元，买 ${n} ${it[1]}一共需要多少元？`, '单价·数量·总价', p * n, '', '数量关系·单价数量总价');
    }
    if (t === 'price') {
      const it = this._rand(items), p = this._ri(3, 15), n = this._ri(2, 9);
      return this._input(`买 ${n} ${it[1]}${it[0]}一共用了 ${p * n} 元，每${it[1]}多少元？`, '单价·数量·总价', p, '', '数量关系·单价数量总价');
    }
    if (t === 'count') {
      const it = this._rand(items), p = this._ri(3, 15), n = this._ri(2, 9);
      return this._input(`用 ${p * n} 元买${it[0]}，每${it[1]} ${p} 元，可以买多少${it[1]}？`, '单价·数量·总价', n, '', '数量关系·单价数量总价');
    }
    const vh = this._rand(['汽车', '火车', '客车']);
    if (t === 'distance') {
      const v = this._ri(40, 120), h = this._ri(2, 8);
      return this._input(`一辆${vh}每小时行驶 ${v} 千米，${h} 小时行驶多少千米？`, '速度·时间·路程', v * h, '', '数量关系·速度时间路程');
    }
    if (t === 'speed') {
      const v = this._ri(40, 120), h = this._ri(2, 8);
      return this._input(`一辆${vh} ${h} 小时行驶了 ${v * h} 千米，它的速度是每小时多少千米？`, '速度·时间·路程', v, '', '数量关系·速度时间路程');
    }
    if (t === 'time') {
      const v = this._ri(40, 120), h = this._ri(2, 8);
      return this._input(`一辆${vh}每小时行驶 ${v} 千米，行驶 ${v * h} 千米需要多少小时？`, '速度·时间·路程', h, '', '数量关系·速度时间路程');
    }
    if (t === 'meet') {
      const v1 = this._ri(40, 80), v2 = this._ri(40, 80), h = this._ri(2, 6);
      return this._input(`甲、乙两车从两地同时出发相向而行，甲车每小时行 ${v1} 千米，乙车每小时行 ${v2} 千米，${h} 小时后相遇，两地相距多少千米？`, '相遇问题', (v1 + v2) * h, '', '数量关系·相遇问题');
    }
    if (Math.random() < 0.5) {
      const total = this._ri(80, 300), a = this._ri(10, Math.floor((total - 10) / 2)), b = this._ri(10, total - 10 - a);
      return this._input(`水果店有 ${total} 千克苹果，上午卖出 ${a} 千克，下午卖出 ${b} 千克，还剩多少千克？`, '总量与分量', total - a - b, '', '数量关系·总量与分量');
    }
    const a = this._ri(12, 60), b = this._ri(5, 40);
    return this._input(`第一小组摘了 ${a} 个桃子，第二小组比第一小组多摘 ${b} 个，两个小组一共摘了多少个？`, '总量与分量', a + (a + b), '', '数量关系·总量与分量');
  }

  gen(subject?: EduSubject, grade?: number, kp?: string): Question {
    const s = subject || this.config.subject;
    const g = grade || this.config.grade;
    const make = () => s === 'pinyin' ? this._genPinyin(g) : s === 'english' ? this._genEnglish(g) : this._genMath(g);
    if (!kp) return make();
    for (let i = 0; i < 60; i++) { const q = make(); if (q.kp === kp) return q; }
    return make();
  }

  toChoice(q: Question): Question {
    if (!q.input) return q;
    const ans = String(q.answer);
    let ds: string[] = [];
    const num = parseFloat(ans);
    if (!isNaN(num)) {
      let guard = 0;
      while (ds.length < 3 && guard++ < 200) {
        const d = num + this._ri(-10, 10);
        if (d !== num && d >= 0 && !ds.includes(String(d))) ds.push(String(d));
      }
    } else {
      const pool = BANKS.english.map(w => w.en).filter(e => e !== ans.toLowerCase());
      ds = this._shuffle(pool).slice(0, 3);
    }
    return { ...q, input: false, options: this._shuffle([ans, ...ds]) };
  }

  genPair(subject?: EduSubject, grade?: number): [Question, Question] {
    const s = subject || this.config.subject;
    const g = grade || this.config.grade;
    return [this.toChoice(this.gen(s, g)), this.toChoice(this.gen(s, g))];
  }

  // ---------- 自定义题库 ----------
  private loadCustom(): void {
    try {
      const raw = SafeStore.get('pvzEduCustomBanks');
      if (raw) this.custom = Object.assign(this.custom, JSON.parse(raw));
    } catch (error) { console.warn('自定义题库读取失败', error); }
    this.ready = localDB.ready.then(() => this._loadCustomFromDB());
  }
  private async _loadCustomFromDB(): Promise<void> {
    try {
      let data = await localDB.getKV('customBanks') as Partial<CustomBanks> | null;
      if (!data) {
        const raw = SafeStore.get('pvzEduCustomBanks');
        if (raw) {
          data = JSON.parse(raw) as Partial<CustomBanks>;
          await localDB.setKV('customBanks', data);
        }
      }
      if (data) {
        this.custom = Object.assign({ pinyinChars: [], englishWords: [], mathQuestions: [] }, data);
      }
    } catch (error) { console.warn('自定义题库(IndexedDB)读取失败', error); }
  }
  saveCustom(): void {
    const data = JSON.parse(JSON.stringify(this.custom)) as CustomBanks;
    SafeStore.set('pvzEduCustomBanks', JSON.stringify(data));
    localDB.setKV('customBanks', data).catch(error => console.warn('自定义题库写入失败', error));
  }
  importBank(subject: EduSubject, data: unknown): number {
    let added = 0;
    if (subject === 'pinyin') {
      if (!Array.isArray(data)) throw new Error('拼音题库应为数组，元素格式 {h:汉字, p:拼音}');
      (data as Partial<PinyinChar>[]).forEach(it => {
        if (it && it.h && it.p) { this.custom.pinyinChars.push({ h: String(it.h), p: String(it.p) }); added++; }
      });
    } else if (subject === 'english') {
      if (!Array.isArray(data)) throw new Error('英语题库应为数组，元素格式 {en:英文, zh:中文, grade:年级}');
      (data as Partial<EnglishWord>[]).forEach(it => {
        if (it && it.en && it.zh) { this.custom.englishWords.push({ en: String(it.en).trim().toLowerCase(), zh: String(it.zh), grade: Number(it.grade) || 3 }); added++; }
      });
    } else if (subject === 'math') {
      if (!Array.isArray(data)) throw new Error('数学题库应为数组，元素格式 {q:题目, a:答案, kp:知识点}');
      (data as Partial<CustomMathQuestion>[]).forEach(it => {
        if (it && it.q && it.a !== undefined) { this.custom.mathQuestions.push({ q: String(it.q), a: String(it.a), kp: it.kp || '自定义' }); added++; }
      });
    } else throw new Error('科目必须是 pinyin / english / math');
    this.saveCustom();
    return added;
  }
  clearCustom(subject: EduSubject): void {
    if (subject === 'pinyin') this.custom.pinyinChars = [];
    if (subject === 'english') this.custom.englishWords = [];
    if (subject === 'math') this.custom.mathQuestions = [];
    this.saveCustom();
  }
  customCount(): Record<EduSubject, number> {
    return { pinyin: this.custom.pinyinChars.length, english: this.custom.englishWords.length, math: this.custom.mathQuestions.length };
  }
}

export const questionEngine = new QuestionEngine();

// ---------- 学习数据统计 ----------
export interface StatCalc { total: number; right: number; acc: number; avgT: number }
export interface KpStat extends StatCalc { kp: string }
export interface GradeStat extends StatCalc { grade: number }
export interface DayStat { key: string; label: string; total: number; acc: number }
export interface StatsReport extends StatCalc {
  today: StatCalc;
  days: DayStat[];
  bySubject: Record<EduSubject, StatCalc>;
  byMode: { solo: StatCalc; battle: StatCalc };
  grades: GradeStat[];
  kps: KpStat[];
  weak: KpStat[];
  streakDays: number;
  recent: StatRecord[];
  storage: 'IndexedDB' | 'localStorage';
}

export class StatStore {
  KEY = 'pvzEduStats';
  MASTERED_KEY = 'wrongMastered';
  private _list: StatRecord[] = [];
  private _mastered: string[] = [];
  private _ready: Promise<this> | null = null;
  private _initialized = false;

  constructor() {
    this.init();
  }

  init(): Promise<this> {
    if (this._initialized) return this._ready!;
    this._initialized = true;
    this._ready = (async () => {
      await localDB.ready;
      let list: StatRecord[] = [];
      try { list = await localDB.loadStats(); } catch { list = []; }
      if (localDB.usingIDB() && (!list || !list.length)) {
        try {
          const raw = SafeStore.get(this.KEY);
          const legacy = raw ? ((JSON.parse(raw) as StatRecord[]) || []) : [];
          if (legacy.length) {
            for (const r of legacy) await localDB.addStat(r);
            SafeStore.remove(this.KEY);
            list = legacy;
          }
        } catch (error) { console.warn('旧版统计数据迁移失败', error); }
      }
      this._list = (Array.isArray(list) ? list : []).concat(this._list);
      if (this._list.length > 5000) this._list = this._list.slice(-5000);
      this._mastered = (await localDB.getKV(this.MASTERED_KEY) as string[] | null) || [];
      return this;
    })();
    return this._ready;
  }
  whenReady(): Promise<this> { return this._ready || this.init(); }

  record(q: Question, correct: boolean, seconds: number, mode?: string): void {
    try {
      const r: StatRecord = {
        kp: q.kp || '未分类',
        subject: questionEngine.config.subject,
        grade: questionEngine.config.grade,
        correct: !!correct,
        t: Math.round((seconds || 0) * 10) / 10,
        time: Date.now(),
        mode: mode || 'solo',
        text: (q.text || '').slice(0, 60),
      };
      if (!correct) {
        r.sub = q.sub;
        r.options = q.options ?? null;
        r.answer = q.answer;
        r.tip = q.tip;
        r.input = q.input;
      }
      this._list.push(r);
      if (this._list.length > 5000) this._list = this._list.slice(-5000);
      localDB.addStat(r).catch(error => console.warn('统计写入失败（不影响游戏）', error));
    } catch (error) { console.warn('统计记录失败（不影响游戏）', error); }
  }

  /** Recent unique wrong questions, newest first; mastered ones are excluded. */
  wrongQuestions(limit = 50): Question[] {
    const seen = new Set<string>();
    const out: Question[] = [];
    for (let i = this._list.length - 1; i >= 0 && out.length < limit; i--) {
      const r = this._list[i];
      if (r.correct || !r.answer || this._mastered.includes(r.text)) continue;
      if (seen.has(r.text)) continue;
      seen.add(r.text);
      out.push({ text: r.text, sub: r.sub || '', options: r.options ?? null, answer: r.answer, tip: r.tip || '', kp: r.kp, input: !!r.input });
    }
    return out;
  }

  masterWrong(text: string): void {
    const key = text.slice(0, 60);
    if (this._mastered.includes(key)) return;
    this._mastered.push(key);
    localDB.setKV(this.MASTERED_KEY, this._mastered).catch(error => console.warn('错题掌握标记写入失败', error));
  }

  all(): StatRecord[] { return this._list; }

  private calc(arr: StatRecord[]): StatCalc {
    const total = arr.length;
    const right = arr.filter(r => r.correct).length;
    const timeSum = arr.reduce((s, r) => s + (+r.t || 0), 0);
    return {
      total, right,
      acc: total ? Math.round(right / total * 100) : 0,
      avgT: total ? Math.round(timeSum / total * 10) / 10 : 0,
    };
  }

  report(): StatsReport {
    const all = this._list;
    const overall = this.calc(all);

    const byKp: Record<string, StatRecord[]> = {};
    all.forEach(r => { const k = r.kp || '未分类'; (byKp[k] = byKp[k] || []).push(r); });
    const kps: KpStat[] = Object.entries(byKp)
      .map(([kp, arr]) => ({ kp, ...this.calc(arr) }))
      .sort((a, b) => a.acc - b.acc || b.total - a.total);
    const weak = kps.filter(x => x.total >= 3 && x.acc < 70).slice(0, 6);

    const bySubject = {
      pinyin: this.calc(all.filter(r => r.subject === 'pinyin')),
      english: this.calc(all.filter(r => r.subject === 'english')),
      math: this.calc(all.filter(r => r.subject === 'math')),
    };
    const byMode = {
      solo: this.calc(all.filter(r => r.mode !== 'battle')),
      battle: this.calc(all.filter(r => r.mode === 'battle')),
    };
    const byGradeMap: Record<number, StatRecord[]> = {};
    all.forEach(r => { if (r.grade) (byGradeMap[r.grade] = byGradeMap[r.grade] || []).push(r); });
    const grades: GradeStat[] = Object.keys(byGradeMap)
      .map(g => ({ grade: +g, ...this.calc(byGradeMap[Number(g)]) }))
      .sort((a, b) => a.grade - b.grade);

    const dayKey = (ts: number) => {
      const d = new Date(ts);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const now = new Date();
    const todayKey = dayKey(Date.now());
    const today = this.calc(all.filter(r => dayKey(r.time) === todayKey));
    const days: DayStat[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = dayKey(d.getTime());
      const c = this.calc(all.filter(r => dayKey(r.time) === key));
      days.push({ key, label: `${d.getMonth() + 1}/${d.getDate()}`, total: c.total, acc: c.acc });
    }

    let streakDays = 0;
    for (let i = 0; i < 365; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const has = all.some(r => dayKey(r.time) === dayKey(d.getTime()));
      if (has) streakDays++;
      else if (i === 0) continue;
      else break;
    }

    return {
      ...overall, today, days, bySubject, byMode, grades, kps, weak, streakDays,
      recent: all.slice(-30).reverse(),
      storage: localDB.usingIDB() ? 'IndexedDB' : 'localStorage',
    };
  }

  async clear(): Promise<void> {
    this._list = [];
    this._mastered = [];
    try { SafeStore.remove(this.KEY); } catch { /* ignore */ }
    try { await localDB.removeKV(this.MASTERED_KEY); } catch { /* ignore */ }
    try { await localDB.clearStats(); } catch (error) { console.warn('清空统计数据失败', error); }
  }
}

export const statStore = new StatStore();
