import { bindBattlePointer } from './platform/battle-pointer';
import { bindSeedInspection } from './platform/seed-inspection';
import { PlayerProfile, SHOP, type ShopItem } from './platform/profile';
import { resetProgress, type ProgressReset } from './platform/save-management';
import { DIALOGUE, adventureDialogue, bossHint, tutorialHighlight, tutorialHint } from './game/dialogue';
import './campaign.css';
import { PLANT_DESCRIPTIONS } from './game/plant-descriptions';
import './style.css';
import './ui.css';
import './mobile.css';
import './hud-skin.css';
import './interaction.css';
import './edu.css';
import './widescreen.css';
import './mobile-battle.css';
import './display-hd.css';
import './pickers.css';
import './version-switch.css';
import { registerPwa, showPwa } from './platform/pwa';
void registerPwa();
import { ZOMBIE_NAMES } from './game/survival';
import { GameClock, type GameSpeed } from './game/clock';
import { Hud } from './rendering/hud';
import type { Scene } from './rendering/scene';
import type { BattleDisplayMode } from './rendering/viewport';
import { isUpgrade, BOARD, SURVIVAL_MODES, SURVIVAL_MODE_NAMES, type SurvivalMode, SURVIVAL_SCENES, SCENE_NAMES, isNight, type SurvivalScene, LEVEL_IDS, LEVELS, PLANTS, type LevelId, type PlantKind } from './game/config';
import { Game } from './game/model';
import { GameAudio } from './platform/audio';
import { GameMusic, battleMusic } from './platform/music';
import { clearSurvival, loadSurvival, saveSurvival, completeLevel, allLevelsEnabled, setAllLevelsEnabled } from './platform/storage';

import { ACHIEVEMENTS, Achievements } from './platform/achievements';
import { questionEngine, statStore, type EduSubject, type Question } from './edu/questions';
import { BANK_TEMPLATE } from './edu/banks';
import { DEFAULT_EDU_SETTINGS, EduSession, type EduSettings } from './edu/session';
import { EDU_BASE_LEVEL, eduLevelConfig } from './edu/config';
import { BATTLE_RULES, EduBattle, type BattlePlayerId, type BattleResult } from './edu/battle';
import { EDU_UNLOCK, loadAdventureUnlocked, loadEduGamesCompleted, loadTeacherMode, markEduGameCompleted, resolveEduUnlock, saveAdventureUnlocked, saveTeacherMode, type EduUnlockState } from './edu/progress';
import { askEduQuiz, closeEduQuiz, isEduQuizOpen } from './edu/quiz';
import { clearAvatar, clearBackground, fileToDataURL, loadPersonalization, saveAvatar, saveBackground, type Personalization } from './platform/personalize';

const asset = (file: string) => `${import.meta.env.BASE_URL}assets/runtime/hd4/original/${file.replace(/\.png$/, ".webp")}`;
const isWeChatBrowser = /MicroMessenger/i.test(navigator.userAgent);
const lastLevel = LEVEL_IDS[LEVEL_IDS.length - 1];
// Composed packets use the original empty packet and plant portrait; prices stay crisp in the DOM.
const composedPacket = (kind: PlantKind) => isUpgrade(kind) || kind==='imitater' || ['wintermelon','gatlingpea','twinsunflower','fumeshroom','gravebuster','iceshroom','doomshroom','lilypad','squash','threepeater','plantern','tanglekelp','jalapeno','spikeweed','torchwood','tallnut','seashroom','cactus','blover','splitpea','starfruit','pumpkin','magnetshroom','cabbagepult','flowerpot','kernelpult','coffeebean','garlic','umbrella','marigold','melonpult'].includes(kind);
const seedImage = (kind: PlantKind, cost: number = PLANTS[kind].cost) =>
  `<span class="packet-art"><img loading="lazy" src="${asset('seed-packet.png')}" alt=""/><img loading="lazy" class="packet-portrait" src="${asset(`${kind}.png`)}" alt=""/><b class="packet-price">${cost}</b></span>`;
const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
// Local diagnostics: preserve the browser's normal error reporting and failure behavior.
const diagnostics = document.createElement('details');
diagnostics.hidden = true; diagnostics.open = true;
diagnostics.style.cssText = 'position:fixed;z-index:1000;left:2vw;bottom:2vh;width:min(640px,96vw);max-height:45dvh;overflow:auto;background:#241712;color:#fff0c5;border:2px solid #d3a864;padding:10px;border-radius:8px;font:13px/1.5 monospace;';
const diagnosticSummary = document.createElement('summary');
diagnosticSummary.textContent = '游戏运行错误（展开后可长按复制）';
const diagnosticText = document.createElement('textarea');
diagnosticText.readOnly = true; diagnosticText.setAttribute('aria-label', '游戏错误详情');
diagnosticText.style.cssText = 'box-sizing:border-box;width:100%;height:25dvh;margin-top:8px;background:#130e0b;color:#fff0c5;font:12px/1.5 monospace;user-select:text;';
diagnostics.append(diagnosticSummary, diagnosticText); document.body.append(diagnostics);
function showDiagnostic(error: unknown) {
  const message = error instanceof Error ? `${error.name}: ${error.message}\n${error.stack}` : String(error);
  diagnosticText.value += `${navigator.userAgent}\nViewport ${innerWidth}×${innerHeight}, DPR ${devicePixelRatio}\n${message}\n\n`;
  diagnostics.hidden = false;
}
window.addEventListener('error', event => showDiagnostic(event.error ?? event.message));
window.addEventListener('unhandledrejection', event => showDiagnostic(event.reason));

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<main class="page"><div class="page-top"><span>植物大战僵尸</span><span>WEB · 冒险与生存</span></div>
<section id="game-frame" class="game-frame" aria-label="植物大战僵尸游戏">
  <div id="canvas-host"><div id="planting-feedback" class="planting-feedback" role="status" hidden></div></div>
  <div id="battle-hud" hidden>
    <div class="seed-bank"><div id="conveyor-belt"></div><strong id="sun-total">150</strong><div id="seed-cards"></div></div>
    <button id="shovel" class="shovel-button" hidden title="铲除植物（不返还阳光）" aria-label="铲子" aria-pressed="false"><img loading="lazy" src="${asset('shovel.png')}" alt=""/></button>
    <div class="battle-controls"><img id="player-avatar" class="player-avatar" alt="玩家头像" hidden/><label class="auto-sun"><input id="auto-sun" type="checkbox"/><span>自动收集<br class="mobile-hud-break"/>阳光</span></label><button id="speed" class="wood-button" title="切换游戏速度：1× / 2× / 4×" aria-label="游戏速度 1 倍">1×</button><button id="pause" class="wood-button">菜单</button></div>
    <div id="advice" class="advice" role="status"></div><button id="cancel-action" class="wood-button action-cancel" hidden>取消</button>
    <div class="level-caption" id="level-label"></div>
    <div class="wave-hud"><span id="wave-label"></span><div class="wave-meter"><div id="wave-fill"></div><img loading="lazy" class="meter-flag" src="${asset('meter-flag.png')}" alt="最终波次"/><img loading="lazy" id="meter-head" src="${asset('meter-head.png')}" alt=""/></div></div>
  </div>
  <div id="menu" class="main-menu">
    <img class="game-logo" src="${asset('logo.png')}" alt="Plants vs. Zombies"/>
    <div class="garden-sign"><span>欢迎回到</span><b>苒苒妞的庭院</b></div>
    <div class="garden-defenders" aria-hidden="true"><img class="defender-sunflower" src="${asset('sunflower.png')}" alt=""/><img class="defender-pea" src="${asset('peashooter.png')}" alt=""/><img class="defender-wallnut" src="${asset('wallnut.png')}" alt=""/></div>
    <nav class="menu-modes" aria-label="游戏模式">
      <button id="edu" class="mode-button mode-edu"><img src="${asset('sunflower.png')}" alt=""/><span><strong>教育模式</strong><small>答题种植物 · 学习统计</small></span></button>
      <button id="adventure" class="mode-button mode-adventure mode-locked" aria-label="开始冒险"><span class="mode-eyebrow">守住你的草坪</span><strong>冒险模式</strong><span class="mode-detail">种下第一道防线 <b aria-hidden="true">▶</b></span></button>
      <button id="endless" class="mode-button mode-endless" disabled aria-disabled="true"><span class="menu-trophy" aria-hidden="true"></span><span><strong>生存模式</strong><small>普通 · 困难 · 无尽挑战</small></span></button>
    </nav>
    <button id="almanac" class="almanac-menu"><img src="${asset('seed-packet.png')}" alt=""/><img class="almanac-portrait" src="${asset('peashooter.png')}" alt=""/><span>庭院图鉴<small>植物与僵尸 · 知己知彼</small></span></button>
    <div class="menu-tools"><button id="shop" class="wood-button">苒苒妞商店</button><button id="achievements" class="wood-button">成就</button><button id="settings" class="wood-button">设置</button><button id="help" class="wood-button">帮助</button></div>
    <span class="version-switch version-switch-disabled" aria-disabled="true" title="暂未开放">植物大战僵尸 2 · 前往埃及 ↗</span>
    <span class="garden-note">点击屏幕开启音乐</span>
  </div>
  <div id="achievement-toast" class="achievement-toast" role="status" hidden></div>
  <div id="overlay" class="overlay"><div class="paper-panel"><h2>正在准备庭院…</h2></div></div>
</section>
<footer><span>点击选卡、种植与收集阳光</span><span><kbd>1</kbd>–<kbd>6</kbd> 选卡　<kbd>Esc</kbd> 取消 / 暂停</span></footer>
</main>`;
document.body.insertAdjacentHTML('beforeend', isWeChatBrowser
  ? '<div class="rotate-hint rotate-hint-wechat" role="status" aria-live="polite"><div><b>微信内无法自动横屏</b><span>可竖屏继续玩；如需横屏请点右上角 ··· 选择「在浏览器打开」</span></div><button type="button" class="rotate-hint-close" aria-label="关闭横屏提示">×</button></div>'
  : '<div class="rotate-hint" role="status" aria-live="polite"><div><b>建议横屏游玩</b><span>横屏视野更宽体验更好，竖屏也可以继续玩</span></div><button type="button" class="rotate-hint-close" aria-label="关闭横屏提示">×</button></div>');
{
  const hint = document.querySelector<HTMLElement>('.rotate-hint')!;
  let hintTimer = 0;
  const dismissHint = () => {
    window.clearTimeout(hintTimer);
    hint.hidden = true;
  };
  hint.querySelector<HTMLButtonElement>('.rotate-hint-close')!.onclick = dismissHint;
  hintTimer = window.setTimeout(dismissHint, 60_000);
}
const overlay = $('#overlay'); const audio = new GameAudio();
let achievements = new Achievements(localStorage);
let profile = new PlayerProfile(localStorage);
let dialogueAdvance: (() => void) | null = null;
let introShown = false;
let personalization: Personalization | null = null;
function applyAvatar() {
  const img = $('#player-avatar') as HTMLImageElement;
  img.hidden = !personalization?.avatar;
  if (personalization?.avatar) img.src = personalization.avatar;
}
loadPersonalization().then(p => { personalization = p; applyAvatar(); });
let tutorialTarget: string | null = null;
let achievementToastTimer: ReturnType<typeof setTimeout>;
const music = new GameMusic(import.meta.env.BASE_URL);
let scene: Scene;
let showZombieHealth = false;
let battleDisplayMode: BattleDisplayMode = localStorage.getItem('pvz-battle-display') === 'fill' ? 'fill' : 'contain';
$('.page').classList.toggle('battle-fill', battleDisplayMode === 'fill');
let sceneLoading: Promise<void> | undefined;
let game = new Game(1, Date.now());
let screen: 'menu' | 'loading' | 'battle' = 'menu';
const clock = new GameClock();
const hud = new Hud($('#battle-hud'));
let packetKey = '';
let lastPhase = ''; let messageUntil = 0;
let feedbackTimer: ReturnType<typeof setTimeout>;
let eduMode = false;
let eduStarting = false;
let eduSettings: EduSettings = { ...DEFAULT_EDU_SETTINGS };
let eduGameRecorded = false;
let eduBattle: EduBattle | null = null;
let battleHud: HTMLElement | null = null;
let eduBattleReported = false;
const eduSession = new EduSession();
function clearEduBattleHud() {
  battleHud?.remove(); battleHud = null;
  document.querySelector('.page')?.classList.remove('edu-battle-mode');
}
function clearEduBattle() {
  eduBattle = null; eduBattleReported = false;
  clearEduBattleHud();
}
const EDU_SUBJECT_NAMES: Record<EduSubject, string> = { pinyin: '拼音', english: '英语', math: '数学', chinese: '语文' };
function clearPlacementFeedback() {
  clearTimeout(feedbackTimer); $('#planting-feedback').hidden = true;
}
function placementFeedback(message: string, x: number, y: number) {
  const tip = $('#planting-feedback');
  clearTimeout(feedbackTimer);
  tip.textContent = message;
  const position = scene.toScreen(x,y), host = $('#canvas-host');
  tip.style.left = `${Math.max(17,Math.min(83,position.x/host.clientWidth*100))}%`;
  tip.style.top = `${Math.max(20,Math.min(88,position.y/host.clientHeight*100-12))}%`;
  tip.hidden = false;
  feedbackTimer = setTimeout(clearPlacementFeedback, 1600);
  if (message === '阳光不足' && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    $('#sun-total').animate([{color:'#a12c18',transform:'scale(1.15)'},{color:'#17160c',transform:'scale(1)'}], {duration:350});
}
const backLabel = () => game.isSurvival && game.phase !== 'lost' && game.phase !== 'won' ? '保存退出' : '返回主菜单';

function showMenu() {
  clearPlacementFeedback();
  clearEduBattle();
  eduMode = false; closeEduQuiz();
  $('.page').classList.remove('in-battle', 'endless-game');
  bankCoins(); dialogueAdvance=null; game.pause(); screen = 'menu'; clock.reset(); if (scene) void scene.release();
  $('#menu').hidden = false; $('#battle-hud').hidden = true; overlay.hidden = true;
  updateAdventureEntry();
  void statStore.whenReady().then(() => { if (screen === 'menu') updateAdventureEntry(); });
  updateMusic();
}
function updateMusic() {
  music.setTrack(screen === 'menu' ? 'menu' : screen === 'loading' || game.phase === 'ready' || game.phase === 'intermission' ? 'choose' : game.phase === 'won' || game.phase === 'lost' ? null : battleMusic(game));
  music.setPaused(document.hidden || screen === 'battle' && game.phase === 'paused');
}
function panel(content: string, className = 'paper-panel') {
  overlay.classList.remove('chooser-overlay', 'almanac-overlay'); $('#battle-hud').classList.remove('choosing');
  overlay.hidden = false; overlay.innerHTML = `<div class="${className}">${content}</div>`;
}
function closeMenuPanel() { overlay.hidden = true; overlay.classList.remove('almanac-overlay'); }
function levelPicker() {
  panel(`<header class="picker-header"><div><h2>选择你的庭院</h2><small>第 ${profile.data.run} 周目 · 50 关 · 进度自动保存</small></div><button id="close" class="wood-button">返回</button></header><div class="level-toolbar"><label class="all-levels-toggle"><input id="all-levels" type="checkbox" ${allLevelsEnabled() ? 'checked' : ''}/>开启全部关卡</label><p id="level-access"></p></div>
    <div class="level-grid">${LEVEL_IDS.map(level => `<button class="level-card" data-level="${level}"><b>${LEVELS[level].label}</b><img loading="lazy" src="${asset(`${LEVELS[level].seeds.at(-1)}.png`)}" alt=""/><strong>${LEVELS[level].title}</strong><small>${level === 50 ? '僵王博士 · 传送带决战' : level === 35 ? '三轮砸罐子' : `${LEVELS[level].rows.length} 条草坪 · ${LEVELS[level].waveCount} 波`}</small></button>`).join('')}</div>`, 'paper-panel wide-panel level-panel picker-panel');
  document.querySelectorAll<HTMLButtonElement>('[data-level]').forEach(button => button.onclick = () => setLevel(Number(button.dataset.level) as LevelId));
  const updateAccess = () => {
    const all = allLevelsEnabled();
    const nextLevel = profile.data.nextLevel;
    document.querySelectorAll<HTMLButtonElement>('[data-level]').forEach(button => {
      button.disabled = !all && Number(button.dataset.level) > nextLevel;
    });
    $('#level-access').textContent = all ? '全部 50 关可直接挑战，不影响通关记录和成就。' : '按通关进度开放，完成当前关卡后解锁下一关。';
  };
  $<HTMLInputElement>('#all-levels').onchange = event => { setAllLevelsEnabled((event.currentTarget as HTMLInputElement).checked); updateAccess(); };
  updateAccess();
  $('#close').onclick = closeMenuPanel;
}
function bankCoins() {
  if(game.campaign?.sawYeti&&!profile.data.sawYeti){profile.data.sawYeti=true;profile.save();}
  const amount=game.money-game.bankedMoney;
  if (amount!==0) { profile.addMoney(amount); game.bankedMoney=game.money; }
}
function showDialogue(start: number, complete: () => void) {
  let index=start;
  const show = () => {
    const line=DIALOGUE[String(index)];
    const text=line.text.replaceAll('{PLAYER_NAME}','邻居').replaceAll('{MONEY}',`$${profile.data.money}`).replaceAll('{UPGRADE_COST}',`$${profile.price('slots')}`);
    const offer=index===1503||index===1553;
    panel(`<img class="dave-portrait" src="${asset('crazy-dave.webp')}" alt="苒苒妞"/><div class="dave-speech"><h2>苒苒妞</h2><p id="dave-line"></p>${offer?'<button id="offer-buy" class="wood-button">购买卡槽</button><button id="offer-no" class="wood-button">下次再说</button>':'<button id="dialogue-next" class="wood-button">继续 ▶</button>'}</div>`, 'dave-dialogue');
    $('#dave-line').textContent=text;
    const next=()=>{
      dialogueAdvance=null;
      if(index===2406) { game.beginShovelLesson(); void scene.prepareActors(game,()=>{}).then(()=>{lastPhase='';updateHud();}); return; }
      index++;
      if(index===603&&!profile.data.tacoReceived){profile.addMoney(1000);profile.data.tacoReceived=true;profile.data.tacoPending=false;profile.save();}
      if(DIALOGUE[String(index)]) show(); else { overlay.hidden=true; complete(); }
    };
    if(offer) {
      dialogueAdvance=null;
      $('#offer-buy').onclick=()=>{ profile.buy('slots',true); game.campaign!.slots=6+profile.data.purchases.slots;$('.page').classList.add('endless-game'); index=index===1503?1510:1560; show(); };
      $('#offer-no').onclick=()=>{profile.data.declinedSlots++;profile.save();index=index===1503?1520:1570;show();};
    } else { dialogueAdvance=next; $('#dialogue-next').onclick=next; }
  };
  show();
}
function shopPanel(close: () => void, education = false) {
  dialogueAdvance=null;
  if(!education&&profile.storeOpen&&!profile.data.storeIntroduced){showDialogue(301,()=>{profile.data.storeIntroduced=true;profile.save();shopPanel(close);});return;}
  if(!education&&profile.data.tacoPending){showDialogue(601,()=>shopPanel(close));return;}
  let page=0;
  const render=()=>{
    panel(`<header class="shop-heading"><h2>苒苒妞的小商店</h2><b>金币 $${profile.data.money.toLocaleString()}</b></header><p class="shop-message">${education?'教育模式商店已开放，答题对局中获得的金币可购买道具。':profile.storeOpen?'欢迎光临！点击商品查看说明，再决定购买。':'完成 3–4、取得车钥匙后，商店正式营业。'}</p><div class="shop-shelves">${SHOP.slice(page*8,page*8+8).map(item=>{const sold=profile.soldOut(item.id), unlocked=education||profile.available(item.id);return `<button class="shop-item" data-shop="${item.id}" ${!unlocked||sold?'disabled':''}><img loading="lazy" src="${asset(item.icon+'.webp')}" alt=""/><strong>${item.id==='slots'?`${Math.min(10,7+profile.data.purchases.slots)} 格种子卡槽`:item.name}</strong><span>${sold?'已购买':!unlocked?item.level===51?'通关冒险后开放':`${LEVELS[item.level as LevelId].label} 开放`:`$${profile.price(item.id).toLocaleString()}`}</span></button>`;}).join('')}</div><div id="shop-detail" class="shop-detail">${education?'购买后会存入庭院进度；冒险模式可用，教育模式中可用的道具会自动生效。':profile.storeOpen?'种好植物、守住庭院，把赚到的金币花在需要的装备上。':'可以先在冒险中收集金币。'}</div><footer class="shop-footer"><button id="shop-page" class="wood-button">${page===0?'下一页 ▶':'◀ 上一页'}</button><button id="shop-close" class="wood-button">返回</button></footer>`, 'shop-panel');
    $('#shop-close').onclick=close;
    $('#shop-page').onclick=()=>{page=1-page;render();};
    document.querySelectorAll<HTMLButtonElement>('[data-shop]').forEach(button=>button.onclick=()=>{
      const id=button.dataset.shop as ShopItem,item=SHOP.find(item=>item.id===id)!,cost=profile.price(id);
      $('#shop-detail').innerHTML=`<h3>${item.name} · $${cost.toLocaleString()}</h3><p>${item.description}</p><button id="buy-item" class="wood-button" ${profile.data.money<cost?'disabled':''}>${profile.data.money<cost?'金币不足':'确认购买'}</button><button id="cancel-buy" class="wood-button">再看看</button>`;
      $('#buy-item').onclick=()=>{profile.buy(id, false, education);render();}; $('#cancel-buy').onclick=render;
    });
  };
  render();
}
function eduEscape(text: string): string {
  return String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
}
function eduSubjectName(subject: EduSubject): string { return EDU_SUBJECT_NAMES[subject]; }
const isTouchLayout = () => matchMedia('(pointer: coarse)').matches;
const supportsWebGL = () => {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
  } catch { return false; }
};
function showBrowserUnsupported() {
  panel(`<h2>${isWeChatBrowser ? '请在系统浏览器中打开' : '当前浏览器不支持游戏渲染'}</h2>
    <p>${isWeChatBrowser ? '微信内置浏览器无法加载游戏画面。请点击右上角「···」选择「在浏览器打开」，然后继续游玩。' : '需要支持 WebGL 的现代浏览器，请使用 Chrome、Safari 或 Edge 打开本页面。'}</p>
    <button class="wood-button large" id="compat-retry">重试</button>
    <button class="text-button back-menu">返回主菜单</button>`, 'paper-panel wide-panel');
  $<HTMLButtonElement>('#compat-retry').onclick = () => { closeMenuPanel(); location.reload(); };
  document.querySelectorAll<HTMLButtonElement>('.back-menu').forEach(button => button.onclick = closeMenuPanel);
}
async function preferMobileLandscape() {
  if (!isTouchLayout() || isWeChatBrowser) return;
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
  } catch { /* fullscreen may be denied; the rotate hint still prompts landscape */ }
  try {
    const orientation = window.screen.orientation as ScreenOrientation & { lock?: (orientation: 'landscape') => Promise<void> };
    await orientation?.lock?.('landscape');
  } catch { /* orientation lock needs browser support and fullscreen */ }
}

function currentAdventureUnlock(): EduUnlockState {
  const rep = statStore.report();
  const stored = loadAdventureUnlocked();
  const state = resolveEduUnlock({ total: rep.total, right: rep.right }, loadEduGamesCompleted(), loadTeacherMode(), stored);
  if (state.qualifies && !stored) saveAdventureUnlocked();
  return state;
}

function updateAdventureEntry() {
  const button = document.querySelector<HTMLButtonElement>('#adventure');
  if (!button) return;
  const state = currentAdventureUnlock();
  const detail = button.querySelector<HTMLElement>('.mode-detail');
  const progress = `答对 ${Math.min(state.right, EDU_UNLOCK.correctAnswers)}/${EDU_UNLOCK.correctAnswers} 题 · 正确率 ${state.accuracy}%（需≥${EDU_UNLOCK.accuracyPercent}%）`;
  button.disabled = false;
  button.classList.toggle('mode-locked', !state.unlocked);
  button.setAttribute('aria-disabled', String(!state.unlocked));
  button.setAttribute('aria-label', state.unlocked ? '开始冒险' : `冒险模式未解锁：${progress}`);
  if (detail) {
    detail.textContent = state.unlocked
      ? `第 ${profile.data.run} 周目 · ${LEVELS[profile.data.nextLevel].label} 继续冒险 ▶`
      : `未解锁 · ${progress}`;
  }
}

function adventureUnlockPanel(state: EduUnlockState = currentAdventureUnlock()) {
  const mark = (ok: boolean) => `<b class="edu-unlock-state ${ok ? 'edu-good' : 'edu-low'}">${ok ? '已达成' : '未达成'}</b>`;
  panel(`<header class="picker-header"><div><h2>冒险模式未解锁</h2><small>通过教育模式答题获得通行证</small></div><button id="adventure-lock-back" class="wood-button">返回</button></header>
    <div class="edu-unlock-panel">
      <p class="edu-summary">完成以下学习任务即可永久解锁冒险模式，解锁后不会因后续正确率波动而收回：</p>
      <div class="edu-unlock-list">
        <div class="edu-unlock-item"><span>累计答对 ${EDU_UNLOCK.correctAnswers} 题</span><em>${Math.min(state.right, EDU_UNLOCK.correctAnswers)} / ${EDU_UNLOCK.correctAnswers}</em>${mark(state.correctMet)}</div>
        <div class="edu-unlock-item"><span>总正确率不低于 ${EDU_UNLOCK.accuracyPercent}%</span><em>${state.accuracy}%</em>${mark(state.accuracyMet)}</div>
        <div class="edu-unlock-item"><span>完成至少 ${EDU_UNLOCK.completedGames} 局教育模式</span><em>${Math.min(state.completedGames, EDU_UNLOCK.completedGames)} / ${EDU_UNLOCK.completedGames}</em>${mark(state.finishedMet)}</div>
      </div>
      <div class="edu-actions"><button id="adventure-go-learn" class="wood-button large">去答题</button><button class="text-button back-menu">返回菜单</button></div>
    </div>`, 'paper-panel wide-panel edu-panel edu-unlock-panel picker-panel');
  $<HTMLButtonElement>('#adventure-lock-back').onclick = closeMenuPanel;
  $<HTMLButtonElement>('#adventure-go-learn').onclick = () => eduPanel();
  document.querySelectorAll<HTMLButtonElement>('.edu-unlock-panel .back-menu').forEach(button => button.onclick = closeMenuPanel);
}

function eduPanel(mode: EduSettings['mode'] = eduSettings.mode) {
  if (eduSettings.mode !== mode) eduSettings.mode = mode;
  const seg = (key: keyof EduSettings, options: [string, string][]) =>
    `<div class="edu-seg" data-edu-seg="${key}">${options.map(([value, label]) => `<button type="button" data-v="${value}" aria-pressed="${String(eduSettings[key]) === value}">${label}</button>`).join('')}</div>`;
  panel(`<header class="picker-header"><div><h2>教育模式</h2><small>答题种植物 · 大波强化 / 双人同屏竞速</small></div><button id="edu-close" class="wood-button">返回</button></header>
    <div class="edu-config">
      <div class="edu-row"><span class="edu-label">游戏模式</span>${seg('mode', [['solo', '单人生存'], ['battle', '双人对战']])}</div>
      <div class="edu-row"><span class="edu-label">学习科目</span>${seg('subject', [['pinyin', '拼音'], ['english', '英语'], ['math', '数学'], ['chinese', '语文']])}</div>
      <div class="edu-row"><span class="edu-label">年级难度</span>${seg('grade', [['1', '一年级'], ['2', '二年级'], ['3', '三年级'], ['4', '四年级'], ['5', '五年级'], ['6', '六年级']])}</div>
      <div class="edu-row"><span class="edu-label">教材册别</span>${seg('volume', [['', '不限'], ['up', '上册'], ['down', '下册']])}</div>
      <div class="edu-row" id="edu-answer-row"><span class="edu-label">英语答题形式</span>${seg('answerMode', [['choice', '四选一'], ['input', '拼写输入']])}</div>
      <div class="edu-row"><span class="edu-label">僵尸速度</span>${seg('zombieSpeedMul', [['0.8', '慢'], ['1', '标准'], ['1.35', '快']])}</div>
      <div class="edu-row"><span class="edu-label">植物攻击力</span>${seg('plantPowerMul', [['0.8', '弱'], ['1', '标准'], ['1.3', '强']])}</div>
    </div>
    <div class="edu-rules" id="edu-solo-rules"><b>玩法规则 · 单人生存</b>种植前答题：答对才能种下植物（无额外奖励），答错该植物冷却 3 秒 · 大波僵尸来袭前答题：答对植物攻击提升 20 秒，答错停火 8 秒 · 正确率越高僵尸越快，答错较多会略微减速（最多上下浮动 15%） · 击败僵尸有概率掉落金币，可在苒苒妞商店购买道具</div>
    <div class="edu-rules" id="edu-battle-rules" hidden><b>玩法规则 · 双人对战</b>玩家1（植物方）与玩家2（僵尸方）同屏分区答题，每 7 秒同题竞速 · 先答对者获得 10 秒战场优势（己方单位强化 30%）并锁定对手 3 秒 · 答对自动召唤单位：植物方 2 连击双发射手、4 连击机枪射手；僵尸方 3 连击路障僵尸、5 连击铁桶僵尸 · 答错锁定 5 秒，未答 20 秒自动换题 · 倒计时 180 秒，基地 5 血，结束时基地有血则植物方胜 · 击败的僵尸有概率掉落金币</div>
    <p id="edu-summary" class="edu-summary">正在读取学习记录…</p>
    <div class="edu-actions"><button id="edu-start" class="wood-button large edu-start">开始游戏</button><button id="edu-stats" class="wood-button">学习统计</button><button id="edu-bank" class="wood-button">题库管理</button><button id="edu-shop" class="wood-button">苒苒妞商店</button><button class="text-button back-menu">返回主菜单</button></div>`,
    'paper-panel wide-panel edu-panel picker-panel');
  const refresh = () => {
    document.querySelectorAll<HTMLElement>('[data-edu-seg]').forEach(group => {
      const key = group.dataset.eduSeg as keyof EduSettings;
      const current = String(eduSettings[key]);
      group.querySelectorAll<HTMLButtonElement>('button').forEach(button => {
        const active = button.dataset.v === current;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
    });
    const battleMode = eduSettings.mode === 'battle';
    $<HTMLElement>('#edu-answer-row').hidden = battleMode || eduSettings.subject !== 'english';
    $<HTMLElement>('#edu-solo-rules').hidden = battleMode;
    $<HTMLElement>('#edu-battle-rules').hidden = !battleMode;
    $<HTMLButtonElement>('#edu-start').textContent = battleMode ? '开始对战' : '开始游戏';
  };
  document.querySelectorAll<HTMLButtonElement>('[data-edu-seg] button').forEach(button => {
    button.onclick = () => {
      const key = (button.closest<HTMLElement>('[data-edu-seg]')!.dataset.eduSeg) as keyof EduSettings;
      const raw = button.dataset.v!;
      if (key === 'grade') eduSettings.grade = Number(raw);
      else if (key === 'volume') eduSettings.volume = raw as EduSettings['volume'];
      else if (key === 'zombieSpeedMul') eduSettings.zombieSpeedMul = Number(raw);
      else if (key === 'plantPowerMul') eduSettings.plantPowerMul = Number(raw);
      else if (key === 'subject') eduSettings.subject = raw as EduSubject;
      else if (key === 'mode') eduSettings.mode = raw as EduSettings['mode'];
      else eduSettings.answerMode = raw as EduSettings['answerMode'];
      refresh();
    };
  });
  refresh();
  $<HTMLButtonElement>('#edu-close').onclick = closeMenuPanel;
  $<HTMLButtonElement>('#edu-start').onclick = () => { if (eduSettings.mode === 'battle') void startEduBattle(); else void startEduGame(); };
  $<HTMLButtonElement>('#edu-stats').onclick = () => { void eduStatsPanel(); };
  $<HTMLButtonElement>('#edu-bank').onclick = () => { eduBankPanel(); };
  $<HTMLButtonElement>('#edu-shop').onclick = () => shopPanel(() => eduPanel(), true);
  document.querySelectorAll<HTMLButtonElement>('.edu-panel .back-menu').forEach(button => button.onclick = closeMenuPanel);
  void statStore.whenReady().then(() => {
    const summary = document.getElementById('edu-summary');
    if (!summary) return;
    const rep = statStore.report();
    const unlock = currentAdventureUnlock();
    const unlockText = unlock.unlocked
      ? `冒险模式已解锁${unlock.teacherMode && !unlock.permanentlyUnlocked && !unlock.qualifies ? '（教师模式）' : ''}`
      : `冒险模式解锁进度：答对 ${Math.min(unlock.right, EDU_UNLOCK.correctAnswers)}/${EDU_UNLOCK.correctAnswers} 题 · 正确率 ${unlock.accuracy}%（需≥${EDU_UNLOCK.accuracyPercent}%）· 完成对局 ${Math.min(unlock.completedGames, EDU_UNLOCK.completedGames)}/${EDU_UNLOCK.completedGames}`;
    summary.textContent = `${rep.total ? `学习记录：累计答题 ${rep.total} 题 · 正确率 ${rep.acc}% · 今日 ${rep.today.total} 题 · 连续学习 ${rep.streakDays} 天` : '还没有答题记录，开始第一局教育模式吧！'} · ${unlockText}`;
  });
}

function eduBankPanel(subject: EduSubject = 'pinyin') {
  const subjects: EduSubject[] = ['pinyin', 'english', 'math', 'chinese'];
  const counts = questionEngine.customCount();
  const template = BANK_TEMPLATE[subject];
  panel(`<header class="picker-header"><div><h2>题库管理</h2><small>教师自定义题目 · 自动与内置题库混合出题</small></div><button id="edu-bank-back" class="wood-button">返回</button></header>
    <div class="edu-bank">
      <div class="edu-row"><span class="edu-label">选择科目</span><div class="edu-seg">${subjects.map(key => `<button type="button" data-bank-subject="${key}" class="${key === subject ? 'active' : ''}" aria-pressed="${key === subject}">${eduSubjectName(key)}</button>`).join('')}</div></div>
      <p class="edu-summary" id="edu-bank-count">当前自定义题量：${subjects.map(key => `${eduSubjectName(key)} ${counts[key]} 条`).join(' · ')}</p>
      <div class="edu-bank-template"><b>${eduEscape(template.desc)}</b><pre>${eduEscape(JSON.stringify(template.example, null, 2))}</pre></div>
      <textarea id="edu-bank-text" class="edu-bank-text" rows="6" placeholder="${eduEscape('粘贴 JSON 数组，例如：' + JSON.stringify(template.example))}" aria-label="自定义题库 JSON"></textarea>
      <div class="edu-bank-row"><label class="edu-file-button">选择 JSON 文件<input type="file" id="edu-bank-file" accept=".json,application/json" hidden/></label><span id="edu-bank-status" class="edu-summary" role="status"></span></div>
      <div class="edu-actions"><button id="edu-bank-import" class="wood-button large">导入题库</button><button id="edu-bank-clear" class="wood-button">清空${eduSubjectName(subject)}自定义题</button></div>
    </div>`, 'paper-panel wide-panel edu-panel edu-bank-panel picker-panel');
  $<HTMLButtonElement>('#edu-bank-back').onclick = () => eduPanel();
  document.querySelectorAll<HTMLButtonElement>('[data-bank-subject]').forEach(button => {
    button.onclick = () => eduBankPanel(button.dataset.bankSubject as EduSubject);
  });
  const text = $<HTMLTextAreaElement>('#edu-bank-text');
  const status = $<HTMLElement>('#edu-bank-status');
  const refreshCount = () => {
    const current = questionEngine.customCount();
    $<HTMLElement>('#edu-bank-count').textContent = `当前自定义题量：${subjects.map(key => `${eduSubjectName(key)} ${current[key]} 条`).join(' · ')}`;
  };
  $<HTMLInputElement>('#edu-bank-file').onchange = event => {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      text.value = String(reader.result ?? '');
      status.textContent = `已读取文件：${file.name}`;
      status.classList.remove('edu-bad');
    };
    reader.readAsText(file, 'utf-8');
  };
  $<HTMLButtonElement>('#edu-bank-import').onclick = () => {
    const raw = text.value.trim();
    if (!raw) {
      status.textContent = '请先选择 JSON 文件或粘贴题库内容';
      status.classList.add('edu-bad');
      return;
    }
    try {
      const added = questionEngine.importBank(subject, JSON.parse(raw));
      text.value = '';
      status.classList.remove('edu-bad');
      status.textContent = `导入成功：${eduSubjectName(subject)}题库新增 ${added} 条`;
      refreshCount();
    } catch (error) {
      status.classList.add('edu-bad');
      status.textContent = `导入失败：${error instanceof Error ? error.message : String(error)}`;
    }
  };
  $<HTMLButtonElement>('#edu-bank-clear').onclick = () => {
    if (!window.confirm(`确定清空${eduSubjectName(subject)}的自定义题库吗？内置题库不受影响。`)) return;
    questionEngine.clearCustom(subject);
    status.classList.remove('edu-bad');
    status.textContent = `已清空${eduSubjectName(subject)}自定义题库`;
    refreshCount();
  };
}

async function eduStatsPanel() {
  panel('<header class="picker-header"><div><h2>学习统计</h2><small>教育模式 · 本地保存学习记录</small></div><button id="edu-stats-back" class="wood-button">返回</button></header><p class="edu-summary">正在读取本地学习记录…</p>', 'paper-panel wide-panel edu-panel stats-panel picker-panel');
  $<HTMLButtonElement>('#edu-stats-back').onclick = () => eduPanel();
  await statStore.whenReady();
  if (!document.getElementById('edu-stats-back')) return;
  const rep = statStore.report();
  const wrong = statStore.wrongQuestions();
  const stat = (value: string | number, label: string) => `<div class="edu-stat"><b>${value}</b><span>${label}</span></div>`;
  const maxDay = Math.max(1, ...rep.days.map(day => day.total));
  const fmtTime = (ts: number) => {
    const d = new Date(ts);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const modeText = `单人生存 ${rep.byMode.solo.total} 题（${rep.byMode.solo.total ? rep.byMode.solo.acc + '%' : '-'}） · 双人对战 ${rep.byMode.battle.total} 题（${rep.byMode.battle.total ? rep.byMode.battle.acc + '%' : '-'}）`;
  const gradeText = rep.grades.map(g => `${g.grade} 年级 ${g.total} 题（${g.acc}%）`).join(' · ');
  panel(`<header class="picker-header"><div><h2>学习统计</h2><small>教育模式 · 本地保存学习记录</small></div><button id="edu-stats-back" class="wood-button">返回</button></header>
    ${rep.total ? `<div class="edu-stat-cards">${stat(rep.total, '累计答题')}${stat(rep.acc + '%', '总正确率')}${stat(rep.today.total, rep.today.total ? '今日答题（' + rep.today.acc + '%）' : '今日答题')}${stat(rep.avgT + 's', '平均用时')}${stat(rep.streakDays, '连续学习天数')}</div>
    <div class="edu-subj-grid">${(['pinyin', 'english', 'math', 'chinese'] as EduSubject[]).map(subject => {
      const v = rep.bySubject[subject];
      return `<div class="edu-subj"><div><b>${eduSubjectName(subject)}</b><span>${v.total ? v.acc + '%' : '暂无数据'}</span></div><i><em style="width:${v.total ? v.acc : 0}%"></em></i><small>答题 ${v.total} 次${v.total ? ` · 正确 ${v.right} 次 · 平均 ${v.avgT} 秒` : ''}</small></div>`;
    }).join('')}</div>
    <div class="edu-days">${rep.days.map(day => `<div class="edu-day"><span>${day.total || ''}</span><i style="height:${day.total ? Math.max(6, Math.round(day.total / maxDay * 46)) : 2}px"></i><b>${day.label}</b></div>`).join('')}</div>
    <p class="edu-weak"><b>${rep.weak.length ? '薄弱知识点（正确率低于 70%）· 点击即练' : '暂无明显薄弱知识点'}</b>${rep.weak.length ? '：' + rep.weak.map(w => `<button type="button" class="edu-weak-tag" data-kp="${eduEscape(w.kp)}">${eduEscape(w.kp)}（${w.acc}%，${w.total} 题）</button>`).join('') : '，继续加油！'}</p>
    <p class="edu-summary">模式累计：${modeText}${gradeText ? ` · 年级累计：${gradeText}` : ''}</p>
    <h3 class="edu-h">知识点明细</h3>
    <div class="edu-table-wrap"><table class="edu-table"><thead><tr><th>知识点</th><th>答题数</th><th>正确率</th><th>平均用时</th></tr></thead><tbody>${rep.kps.map(k => `<tr><td>${eduEscape(k.kp)}</td><td>${k.total}</td><td class="${k.acc >= 80 ? 'edu-good' : k.acc >= 60 ? 'edu-mid' : 'edu-low'}">${k.acc}%</td><td>${k.avgT} 秒</td></tr>`).join('')}</tbody></table></div>
    <h3 class="edu-h">最近答题记录（最近 30 条）</h3>
    <div class="edu-recent">${rep.recent.map(r => `<div class="edu-recent-item"><span>${fmtTime(r.time)}</span><b>${eduSubjectName(r.subject as EduSubject)}</b><span>${eduEscape(r.kp)}</span><em class="${r.correct ? 'edu-good' : 'edu-low'}">${r.correct ? '正确' : '错误'}</em><span>${r.t} 秒</span><span>${r.mode === 'battle' ? '对战' : '单人'}</span></div>`).join('')}</div>
    ` : '<p class="edu-summary">还没有答题记录，快去玩一局教育模式吧！</p>'}
    <div class="edu-actions"><button id="edu-wrong-book" class="wood-button" ${wrong.length ? '' : 'disabled'}>错题本（${wrong.length}）</button><button id="edu-weak-drill" class="wood-button" ${rep.weak.length ? '' : 'disabled'}>薄弱知识点训练</button><button id="edu-stats-clear" class="wood-button" ${rep.total ? '' : 'disabled'}>清空统计数据</button><button class="text-button" id="edu-stats-back2">返回</button></div>`,
    'paper-panel wide-panel edu-panel stats-panel picker-panel');
  $<HTMLButtonElement>('#edu-stats-back').onclick = () => eduPanel();
  $<HTMLButtonElement>('#edu-stats-back2').onclick = () => eduPanel();
  $<HTMLButtonElement>('#edu-wrong-book').onclick = () => eduWrongPanel();
  $<HTMLButtonElement>('#edu-weak-drill').onclick = () => { void eduDrillPanel('weak'); };
  document.querySelectorAll<HTMLButtonElement>('.edu-weak-tag').forEach(button => {
    button.onclick = () => { void eduDrillPanel('weak', button.dataset.kp); };
  });
  $<HTMLButtonElement>('#edu-stats-clear').onclick = async () => {
    if (!window.confirm('确定清空所有学习统计数据吗？')) return;
    await statStore.clear();
    await eduStatsPanel();
  };
}

function eduWrongPanel() {
  const wrong = statStore.wrongQuestions();
  panel(`<header class="picker-header"><div><h2>错题本</h2><small>最近 ${wrong.length} 道错题 · 答对移出错题本</small></div><button id="edu-wrong-back" class="wood-button">返回统计</button></header>
    ${wrong.length ? `<div class="edu-recent edu-wrong-list">${wrong.map(q => `<div class="edu-recent-item"><span>${eduEscape(q.kp)}</span><span>${eduEscape(q.text)}</span><em class="edu-good">${eduEscape(q.answer)}</em><button type="button" class="edu-wrong-redo" data-text="${eduEscape(q.text)}">重做</button></div>`).join('')}</div>` : '<p class="edu-summary">还没有错题，继续保持！</p>'}
    <div class="edu-actions"><button id="edu-wrong-drill" class="wood-button large" ${wrong.length ? '' : 'disabled'}>开始错题训练（10 题）</button><button class="text-button" id="edu-wrong-back2">返回统计</button></div>`,
    'paper-panel wide-panel edu-panel edu-wrong-panel picker-panel');
  $<HTMLButtonElement>('#edu-wrong-back').onclick = () => { void eduStatsPanel(); };
  $<HTMLButtonElement>('#edu-wrong-back2').onclick = () => { void eduStatsPanel(); };
  $<HTMLButtonElement>('#edu-wrong-drill').onclick = () => { void eduDrillPanel('wrong'); };
  document.querySelectorAll<HTMLButtonElement>('.edu-wrong-redo').forEach(button => {
    button.onclick = () => { void eduDrillPanel('wrong', undefined, button.dataset.text!); };
  });
}

async function eduDrillPanel(kind: 'wrong' | 'weak', kp?: string, singleText?: string) {
  const rep = statStore.report();
  let queue: Question[];
  if (singleText) queue = statStore.wrongQuestions().filter(q => q.text === singleText);
  else if (kind === 'wrong') queue = statStore.wrongQuestions(10);
  else {
    const kps = kp ? [kp] : rep.weak.flatMap(w => Array.from({ length: Math.max(1, 100 - w.acc) }, () => w.kp));
    const all = statStore.all();
    queue = Array.from({ length: 10 }, () => {
      const target = kps[Math.floor(Math.random() * kps.length)];
      const rec = all.find(r => r.kp === target);
      const subject = (rec?.subject as EduSubject) || eduSettings.subject;
      const grade = rec?.grade || eduSettings.grade;
      questionEngine.config.subject = subject;
      questionEngine.config.grade = grade;
      questionEngine.config.volume = '';
      return questionEngine.gen(subject, grade, target);
    });
  }
  if (!queue.length) return;
  const title = kind === 'wrong' ? '错题重做' : kp ? `薄弱训练 · ${kp}` : '薄弱知识点训练';
  let right = 0, timeSum = 0;
  for (let i = 0; i < queue.length; i++) {
    const q = queue[i];
    const result = await askEduQuiz($('#game-frame'), `${title} · ${i + 1}/${queue.length}`, q);
    if (!result) break;
    statStore.record(q, result.ok, result.seconds, 'drill');
    if (result.ok) { right++; timeSum += result.seconds; if (kind === 'wrong') statStore.masterWrong(q.text); }
  }
  const total = queue.length;
  const stat = (value: string | number, label: string) => `<div class="edu-stat"><b>${value}</b><span>${label}</span></div>`;
  panel(`<header class="picker-header"><div><h2>${eduEscape(title)}</h2><small>专项训练完成</small></div><button id="edu-drill-close" class="wood-button">返回统计</button></header>
    <div class="edu-stat-cards">${stat(total, '本次题数')}${stat(right, '答对')}${stat(Math.round(right / total * 100) + '%', '正确率')}${stat(Math.round(timeSum / total * 10) / 10 + 's', '平均用时')}</div>
    <div class="edu-actions"><button id="edu-drill-again" class="wood-button large">再来一轮</button><button class="text-button" id="edu-drill-back2">返回统计</button></div>`,
    'paper-panel wide-panel edu-panel stats-panel picker-panel');
  $<HTMLButtonElement>('#edu-drill-close').onclick = () => { void eduStatsPanel(); };
  $<HTMLButtonElement>('#edu-drill-back2').onclick = () => { void eduStatsPanel(); };
  $<HTMLButtonElement>('#edu-drill-again').onclick = () => { void eduDrillPanel(kind, kp); };
}

async function startEduGame() {
  if (eduStarting) return;
  eduStarting = true;
  try {
    clearEduBattle();
    void preferMobileLandscape();
    const timeout = new Promise<void>(resolve => { setTimeout(resolve, 800); });
    await Promise.race([Promise.all([questionEngine.ready, statStore.whenReady()]).then(() => {}), timeout]);
    overlay.hidden = true;
    eduMode = true;
    eduSettings.mode = 'solo';
    questionEngine.config.subject = eduSettings.subject;
    questionEngine.config.grade = eduSettings.grade;
    questionEngine.config.volume = eduSettings.volume;
    questionEngine.config.answerMode = eduSettings.answerMode;
    eduSession.reset(eduSettings);
    eduGameRecorded = false;
    bankCoins();
    const campaignRules = { ...profile.rules(), run: 1, tutorial: false };
    const upgrades = campaignRules.upgrades.filter(kind => kind === 'gatlingpea' || kind === 'twinsunflower');
    game = new Game(EDU_BASE_LEVEL, Date.now(), 'adventure', 'day', campaignRules, eduLevelConfig(upgrades));
    game.coinDrops = true;
    eduSession.applyBaseModifiers(game);
    game.autoCollectSun = $<HTMLInputElement>('#auto-sun').checked;
    introShown = false;
    await mountGame();
  } finally {
    eduStarting = false;
  }
}

async function handleEduPlant(kind: PlantKind, column: number, row: number, x: number, y: number) {
  clearPlacementFeedback();
  const target = game;
  const question = questionEngine.gen();
  const result = await askEduQuiz($('#game-frame'), `种植 ${PLANTS[kind].name}`, question);
  if (target !== game) return;
  if (!result) { target.cancelSelection(); updateHud(); return; }
  eduSession.answer(result.ok, result.seconds);
  statStore.record(question, result.ok, result.seconds, 'solo');
  if (target.phase === 'playing') eduSession.adaptDifficulty(target);
  if (result.ok) {
    if (target.phase === 'playing' && target.plant(column, row)) {
      placementFeedback(`答对啦！${PLANTS[kind].name}已种下`, x, y);
    }
  } else if (target.phase === 'playing') {
    eduSession.penalizePlant(target, kind);
    placementFeedback(`答错了，${PLANTS[kind].name}冷却 3 秒`, x, y);
  }
  if (target === game) target.cancelSelection();
  updateHud();
}

async function handleEduWave() {
  if (!eduMode || screen !== 'battle' || game.phase !== 'playing') return;
  const target = game;
  const question = questionEngine.gen();
  const result = await askEduQuiz($('#game-frame'), '大波僵尸来袭！答对可强化植物', question);
  if (target !== game) return;
  if (!result) { updateHud(); return; }
  eduSession.answer(result.ok, result.seconds);
  statStore.record(question, result.ok, result.seconds, 'solo');
  if (target.phase === 'playing') {
    eduSession.resolveWave(target, result.ok);
    if (result.ok) placementFeedback('答对！植物攻击提升 20 秒', 400, 280);
    else placementFeedback('答错了，植物停火 8 秒', 400, 280);
  }
  updateHud();
}

function formatBattleTime(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

function battleStatusText(id: BattlePlayerId): string {
  if (!eduBattle) return '';
  const player = eduBattle.player(id);
  if (eduBattle.finished) return '对局结束';
  const now = game.ticks;
  const status: string[] = [];
  if (player.buffUntil > now) status.push(`${id === 'p1' ? '攻击提升 30%' : '僵尸加速 30%'} · 剩余 ${Math.ceil((player.buffUntil - now) / 100)} 秒`);
  if (player.lockUntil > now) status.push(`锁定 ${Math.ceil((player.lockUntil - now) / 100)} 秒`);
  if (player.question) status.push('答题中');
  else if (player.lockUntil <= now) status.push('等待出题…');
  return status.join(' · ');
}

function ensureBattleHud(): HTMLElement {
  if (!battleHud || !battleHud.isConnected) {
    battleHud = document.createElement('div');
    battleHud.id = 'edu-battle-hud';
    battleHud.className = 'edu-battle-hud';
    battleHud.innerHTML = `<div class="edu-battle-top"><span class="edu-battle-timer" data-battle-timer>03:00</span><span class="edu-battle-base">植物基地 <b data-battle-base>${BATTLE_RULES.baseHp}</b> / ${BATTLE_RULES.baseHp}</span><span class="edu-battle-hint">答对召唤单位 · 先答对获 10 秒优势并锁定对手 3 秒</span></div><div class="edu-battle-panels"><section class="edu-battle-panel p1" data-battle-panel="p1"></section><section class="edu-battle-panel p2" data-battle-panel="p2"></section></div>`;
    $('#game-frame').append(battleHud);
    battleHud.addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-battle-answer]');
      if (!button || !eduBattle) return;
      const id = button.dataset.battleAnswer as BattlePlayerId;
      const result = eduBattle.answer(id, button.dataset.v ?? '', game);
      if (result === 'ignored') return;
      renderBattleHud();
      updateHud();
    });
  }
  return battleHud;
}

function renderBattleHud() {
  if (!eduBattle) return;
  const hud = ensureBattleHud();
  const now = game.ticks;
  const timer = hud.querySelector<HTMLElement>('[data-battle-timer]');
  const base = hud.querySelector<HTMLElement>('[data-battle-base]');
  if (timer) timer.textContent = formatBattleTime(eduBattle.remainingSeconds());
  if (base) base.textContent = String(game.duelBaseHp);
  for (const id of ['p1', 'p2'] as const) {
    const player = eduBattle.player(id);
    const panelEl = hud.querySelector<HTMLElement>(`[data-battle-panel="${id}"]`);
    if (!panelEl) continue;
    const question = player.question;
    const optionsHtml = (question?.options ?? []).map(option =>
      `<button type="button" class="edu-battle-option" data-battle-answer="${id}" data-v="${eduEscape(option)}">${eduEscape(option)}</button>`).join('');
    const questionHtml = question
      ? `${eduEscape(question.text)}${question.sub ? `<small>${eduEscape(question.sub)}</small>` : ''}`
      : `<span class="edu-battle-empty">${player.lockUntil > now ? '暂时锁定，稍后自动出新题' : '等待下一题…'}</span>`;
    panelEl.innerHTML = `<header class="edu-battle-panel-head"><b>${id === 'p1' ? '玩家1 · 植物方' : '玩家2 · 僵尸方'}</b><div class="edu-battle-meta"><span>得分 <strong>${player.score}</strong></span><span>连击 ×${player.streak}</span></div></header>
      <div class="edu-battle-status" data-battle-status="${id}">${battleStatusText(id)}</div>
      <div class="edu-battle-question">${questionHtml}</div>
      ${question ? `<div class="edu-battle-options">${optionsHtml}</div>` : ''}
      <div class="edu-battle-message ${player.messageKind}">${eduEscape(player.message)}</div>`;
  }
}

function updateBattleHudLive() {
  if (!eduBattle || !battleHud) return;
  const timer = battleHud.querySelector<HTMLElement>('[data-battle-timer]');
  if (timer) timer.textContent = formatBattleTime(eduBattle.remainingSeconds());
  const base = battleHud.querySelector<HTMLElement>('[data-battle-base]');
  if (base) base.textContent = String(game.duelBaseHp);
  for (const id of ['p1', 'p2'] as const) {
    const status = battleHud.querySelector<HTMLElement>(`[data-battle-status="${id}"]`);
    if (!status) continue;
    const text = battleStatusText(id);
    if (status.textContent !== text) status.textContent = text;
  }
}

async function startEduBattle() {
  if (eduStarting) return;
  eduStarting = true;
  try {
    void preferMobileLandscape();
    const timeout = new Promise<void>(resolve => { setTimeout(resolve, 800); });
    await Promise.race([Promise.all([questionEngine.ready, statStore.whenReady()]).then(() => {}), timeout]);
    clearEduBattle();
    overlay.hidden = true;
    eduMode = true;
    eduSettings.mode = 'battle';
    questionEngine.config.subject = eduSettings.subject;
    questionEngine.config.grade = eduSettings.grade;
    questionEngine.config.volume = eduSettings.volume;
    questionEngine.config.answerMode = 'choice';
    eduGameRecorded = false;
    eduBattleReported = false;
    bankCoins();
    game = new Game(EDU_BASE_LEVEL, Date.now(), 'adventure', 'day', null, eduLevelConfig());
    game.coinDrops = true;
    game.startDuel(BATTLE_RULES.baseHp);
    eduBattle = new EduBattle({
      subject: eduSettings.subject,
      grade: eduSettings.grade,
      zombieSpeedMul: eduSettings.zombieSpeedMul,
      plantPowerMul: eduSettings.plantPowerMul,
    });
    eduBattle.start(game);
    document.querySelector('.page')?.classList.add('edu-battle-mode');
    introShown = false;
    await mountGame();
    $('footer').innerHTML = '玩家1答题种植物 · 玩家2答题召唤僵尸 <span><kbd>Esc</kbd> 暂停</span>';
    renderBattleHud();
  } finally {
    eduStarting = false;
  }
}

function eduBattleReportPanel(battle: EduBattle = eduBattle!) {
  if (!battle) return;
  clearEduBattleHud();
  if (!eduGameRecorded) {
    eduGameRecorded = true;
    markEduGameCompleted();
    updateAdventureEntry();
  }
  const rep = battle.report();
  const { p1, p2 } = rep;
  panel(`<span class="kicker">双人对战 · 对局报告</span><h2>${rep.winner === 'p1' ? '玩家1（植物方）获胜！' : '玩家2（僵尸方）获胜！'}</h2>
    <p>${eduSubjectName(rep.subject)} · ${rep.grade} 年级 · 时长 ${Math.floor(rep.duration / 60)} 分 ${rep.duration % 60} 秒 · 植物基地剩余 ${rep.baseHp} / ${BATTLE_RULES.baseHp}</p>
    <div class="edu-table-wrap edu-battle-report"><table class="edu-table"><thead><tr><th></th><th>玩家1 · 植物方</th><th>玩家2 · 僵尸方</th></tr></thead><tbody>
      <tr><td>得分</td><td>${p1.score}</td><td>${p2.score}</td></tr>
      <tr><td>答题数</td><td>${p1.total}</td><td>${p2.total}</td></tr>
      <tr><td>正确率</td><td>${p1.acc}%</td><td>${p2.acc}%</td></tr>
      <tr><td>平均答题用时</td><td>${p1.avgT} 秒</td><td>${p2.avgT} 秒</td></tr>
      <tr><td>召唤单位</td><td>${p1.summons} 株植物</td><td>${p2.summons} 只僵尸</td></tr>
    </tbody></table></div>
    <div class="edu-actions"><button id="edu-battle-again" class="wood-button large">再来一局</button><button class="text-button back-menu">返回主菜单</button></div>`, 'paper-panel wide-panel edu-panel edu-report edu-battle-report-panel picker-panel');
  $<HTMLButtonElement>('#edu-battle-again').onclick = () => { void startEduBattle(); };
}

function eduReportPanel(won: boolean) {
  if (!eduGameRecorded) {
    eduGameRecorded = true;
    markEduGameCompleted();
    updateAdventureEntry();
  }
  const rep = eduSession.report();
  const weak = statStore.report().weak.slice(0, 3);
  const stat = (value: string | number, label: string) => `<div class="edu-stat"><b>${value}</b><span>${label}</span></div>`;
  panel(`<span class="kicker">教育模式 · 对局报告</span><h2>${won ? '守住草坪啦！' : '僵尸吃掉了你的脑子！'}</h2>
    <p>${won ? '答题与防线都稳住了，继续加油！' : '再试一次，答对题目就能扭转战局。'}</p>
    <div class="facts">${eduSubjectName(rep.subject)} · ${rep.grade} 年级 · 击败 ${game.kills} 只僵尸 · 使用 ${game.planted} 株植物</div>
    <div class="edu-stat-cards">${stat(rep.total, '答题总数')}${stat(rep.right, '答对题数')}${stat(rep.acc + '%', '正确率')}${stat(rep.avgT + 's', '平均用时')}${stat('×' + rep.bestStreak, '最高连击')}</div>
    <p class="edu-weak"><b>${weak.length ? '薄弱知识点' : '学习表现'}</b>：${weak.length ? weak.map(w => `${eduEscape(w.kp)}（${w.acc}%）`).join(' · ') : '暂无明显薄弱知识点，继续保持！'}</p>
    <button id="edu-again" class="wood-button large">再来一局</button>
    <button class="text-button back-menu">返回主菜单</button>`, 'paper-panel wide-panel reward-panel edu-report');
  $<HTMLButtonElement>('#edu-again').onclick = () => { void startEduGame(); };
}

function restartBattle() {
  if (eduMode) {
    if (eduBattle) void startEduBattle();
    else void startEduGame();
    return;
  }
  if (game.isSurvival) clearSurvival(game.survivalScene, game.scenario);
  setLevel(game.level, game.scenario, game.survivalScene);
}

function setLevel(level: LevelId, scenario: Game['scenario'] = 'adventure', survivalScene: SurvivalScene = 'day') {
  clearPlacementFeedback();
  clearEduBattle();
  eduMode = false; closeEduQuiz();
  game = new Game(level, Date.now(), scenario, survivalScene, scenario === 'adventure' ? profile.rules() : null);
  introShown=false;
  game.autoCollectSun = $<HTMLInputElement>('#auto-sun').checked;
  mountGame();
}
async function mountGame() {
  $('.page').classList.remove('in-battle');
  $('.page').classList.toggle('endless-game', game.isSurvival || game.seedCapacity>6);
  screen = 'loading'; scene?.app.stop(); $('#battle-hud').hidden = true; updateMusic();
  panel('<h2>正在准备庭院…</h2><p id="loading-status" role="status">准备画面</p>');
  const progress = (done: number, total: number) => { $('#loading-status').textContent = `加载资源 ${done} / ${total}`; };
  await ensureScene();
  await scene.prepareBoard(game, progress);
  scene.setLevel(game);
  if (game.phase !== 'ready' || game.plants.length || game.zombies.length || game.suns.length || game.rollers.length || game.peas.length || game.craters.length) await scene.prepareActors(game, progress);
  screen = 'battle'; $('#menu').hidden = true; $('#battle-hud').hidden = false;
  clock.reset(); messageUntil = 0; lastPhase = '';
  $<HTMLInputElement>('#auto-sun').checked = game.autoCollectSun;
  $('#speed').textContent = `${clock.speed}×`; $('#speed').setAttribute('aria-label', `游戏速度 ${clock.speed} 倍`);
  $('#canvas-host').classList.toggle('whack-field', game.config.mode === 'whack' || game.config.mode === 'vase');
  $('.seed-bank').classList.toggle('conveyor-bank', game.hasConveyor);
  $('footer').innerHTML = game.isSurvival ? '点击选卡、种植与收集阳光 <span><kbd>1</kbd>–<kbd>9</kbd> / <kbd>0</kbd> 选卡　<kbd>Esc</kbd> 取消 / 暂停</span>' : '点击选卡、种植与收集阳光 <span><kbd>1</kbd>–<kbd>6</kbd> 选卡　<kbd>Esc</kbd> 取消 / 暂停</span>';
  $('#shovel').hidden = game.scenario === 'adventure' && game.level < 5 && !game.repeatAdventure;
  document.querySelectorAll('.meter-flag').forEach(flag => flag.remove());
  $('.wave-meter').insertAdjacentHTML('beforeend', game.waves.map((_, index) => game.isFlagWave(index) ? `<img loading="lazy" class="meter-flag" style="left:${(1 - (index + 1) / game.config.waveCount) * 84}%" src="${asset('meter-flag.png')}" alt="第 ${index + 1} 波旗帜"/>` : '').join(''));
  packetKey = '';
  renderSeedBank(); updateConveyor(); scene.render(game); scene.app.render(); updateHud();
}
function renderSeedBank() {
  $('#seed-cards').innerHTML = (!game.hasConveyor && game.config.mode !== 'vase' ? game.seeds : []).map((kind, index) => `<button class="seed-card" data-plant="${kind}" title="${PLANTS[kind].name} · ${game.plantCost(kind)} 阳光 · 快捷键 ${(index + 1) % 10}" aria-label="${PLANTS[kind].name}，${game.plantCost(kind)} 阳光">${seedImage(kind, game.plantCost(kind))}<span class="cooldown-cover"></span><span class="cooldown-number"></span></button>`).join('');
  document.querySelectorAll<HTMLButtonElement>('#seed-cards [data-plant]').forEach(button => button.onclick = () => { clearPlacementFeedback(); game.select(button.dataset.plant as PlantKind); updateHud(); });
  hud.bindSeeds(); tutorialTarget=null;
}
function seedChooser() {
  const enemies = [...new Set(game.isSurvival ? game.survivalEnemies : game.waves.flat())];
  panel(`<div id="chosen-seeds" class="chosen-seeds" aria-label="${game.seedCapacity} 个植物槽位"></div>
    <section class="chooser-catalog" aria-label="植物卡册"><h2>选择你的植物</h2>
      <div class="seed-options">${game.config.seeds.map(kind => `<button class="seed-option" data-choice="${kind}" title="${PLANTS[kind].name} · ${game.plantCost(kind)} 阳光" aria-label="选择${PLANTS[kind].name}" aria-pressed="false">${seedImage(kind, game.plantCost(kind))}</button>`).join('')}${Array.from({ length: Math.max(0, 48 - game.config.seeds.length) }, () => '<span class="seed-silhouette" aria-hidden="true"></span>').join('')}</div>
      <div class="chooser-footer"><button id="clear-seeds" class="text-button">清空选卡</button><span id="choice-count" role="status"></span><button id="start" class="seed-start" disabled>一起摇滚吧！</button></div>
    </section>
    <aside class="chooser-details"><span class="kicker">${game.isSurvival ? `生存 · ${SURVIVAL_MODE_NAMES[game.scenario as SurvivalMode]} · 第 ${game.survivalStage + 1} 轮` : eduMode ? '教育模式 · 答题守护' : `冒险模式 ${game.config.label}`}</span><h3>${game.config.title}</h3><p>${game.isSurvival ? `已守住 ${game.survivalFlags} 旗 · ${game.sun} 阳光` : SCENE_NAMES[game.config.environment]}</p><div class="chooser-enemies"><h4>${game.isSurvival ? '本轮僵尸' : '本关僵尸'}</h4><p>${enemies.map(kind => ZOMBIE_NAMES[kind]).join(' · ')}</p></div><p class="chooser-tip">${game.isSurvival ? '可携带 6–10 张植物卡' : `可携带 ${game.seedCapacity} 张植物卡${game.repeatAdventure?' · 苒苒妞指定三张':''}`}<br/>点击上方卡片，再选新卡替换；再点一次放回</p>${game.campaign&&profile.storeOpen?'<button id="chooser-shop" class="wood-button">苒苒妞商店</button>':''}<div id="plant-detail" class="plant-detail"><h4>了解你的植物</h4><p>悬停或长按卡片查看；点击选入。选满后仍可查看。</p></div></aside>
    <button class="wood-button chooser-back back-menu">${backLabel()}</button>`, 'seed-chooser');
  if(game.campaign&&profile.storeOpen)$('#chooser-shop').onclick=()=>shopPanel(()=>{game.applyPurchases(profile.rules());$('.page').classList.toggle('endless-game',game.seedCapacity>6);phasePanel();});
  overlay.classList.add('chooser-overlay'); $('#battle-hud').classList.add('choosing');
  const chosen = $('#chosen-seeds');
  const chosenCards = new Map<PlantKind, HTMLButtonElement>();
  let replacing: PlantKind | null = null;
  const emptySlots = Array.from({ length: game.seedCapacity }, (_, index) => {
    const slot = document.createElement('span'); slot.className = 'empty-seed';
    slot.setAttribute('aria-label', `空槽位 ${index + 1}`); return slot;
  });
  const update = () => {
    // Keep decoded images and in-flight animations on cards already selected.
    for (const [kind, card] of chosenCards) if (!game.seeds.includes(kind)) {
      card.remove(); chosenCards.delete(kind);
    }
    const slots = Array.from({ length: game.seedCapacity }, (_, index) => {
      const kind = game.seeds[index];
      if (!kind) return emptySlots[index];
      let card = chosenCards.get(kind);
      if (!card) {
        card = document.createElement('button'); card.className = 'chosen-seed';
        card.dataset.remove = kind; card.setAttribute('aria-label', `放回${PLANTS[kind].name}`);
        card.innerHTML = seedImage(kind==='imitater'?game.imitaterTarget!:kind, game.plantCost(kind));
        if(kind==='imitater')card.classList.add('imitater-card');
        // Selected cards are visible immediately and may fly from below the viewport.
        card.querySelectorAll('img').forEach(image => { image.loading = 'eager'; });
        card.disabled=game.davePicks.includes(kind);
        if (card.disabled) { card.classList.add('dave-picked'); card.title='苒苒妞为你选择的植物，不能放回'; }
        card.onclick = () => {
          if (replacing === kind) { game.chooseSeed(kind); replacing = null; }
          else replacing = kind;
          update();
        }; chosenCards.set(kind, card);
      }
      card.classList.toggle('replace-target', replacing === kind);
      card.setAttribute('aria-pressed', String(replacing === kind));
      card.setAttribute('aria-label', `${PLANTS[kind].name}，${replacing === kind ? '再次点击放回' : '点击选择替换'}`);
      return card;
    });
    slots.forEach((slot, index) => {
      if (chosen.children[index] !== slot) chosen.insertBefore(slot, chosen.children[index] ?? null);
    });
    while (chosen.children.length > slots.length) chosen.lastElementChild!.remove();
    document.querySelectorAll<HTMLButtonElement>('[data-choice]').forEach(button => {
      const selected = game.seeds.includes(button.dataset.choice as PlantKind);
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('dave-picked', game.davePicks.includes(button.dataset.choice as PlantKind));
    });
    $('#choice-count').textContent = replacing ? `正在替换${PLANTS[replacing].name} · 请选择新卡` : game.canStart ? `准备出发！已选 ${game.seeds.length} / ${game.seedCapacity}` : `选择植物 ${game.seeds.length} / ${game.seedCapacity} · ${game.campaign?'请填满卡槽':'至少 6 张'}`;
    $<HTMLButtonElement>('#clear-seeds').disabled = game.seeds.length === game.davePicks.length;
    $<HTMLButtonElement>('#start').disabled = !game.canStart;
    renderSeedBank(); hud.update(game, '');
  };
  const choose = (kind: PlantKind) => {
    if (game.davePicks.includes(kind)) return;
    if (!game.seeds.includes(kind) && game.seeds.length === game.seedCapacity && replacing === null) { $('#choice-count').textContent='卡槽已满 · 点击上方卡片选择替换'; return; }
    if(kind==='imitater'&&!game.seeds.includes(kind)){
      $('#plant-detail').innerHTML=`<h4>模仿哪一种植物？</h4><div class=imitater-options>${game.config.seeds.filter(k=>!isUpgrade(k)&&k!=='imitater').map(k=>`<button class=text-button data-imitate="${k}">${PLANTS[k].name}</button>`).join('')}</div>`;
      document.querySelectorAll<HTMLButtonElement>('[data-imitate]').forEach(b=>b.onclick=()=>{game.chooseImitater(b.dataset.imitate as PlantKind,replacing ?? undefined);replacing=null;update();$('#plant-detail').innerHTML=`<h4>模仿者 · ${PLANTS[game.imitaterTarget!].name}</h4><p>独立冷却，种下后变身。</p>`;});return;
    }
    const removing = game.seeds.includes(kind);
    const from = $(removing ? `[data-remove="${kind}"]` : `[data-choice="${kind}"]`).getBoundingClientRect();
    if (!removing && replacing !== null) game.replaceSeed(replacing,kind);
    else game.chooseSeed(kind);
    replacing = null; update();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const target = $(removing ? `[data-choice="${kind}"]` : `[data-remove="${kind}"]`);
      const to = target.getBoundingClientRect();
      target.animate([{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width}, ${from.height / to.height})` }, { transform: 'none' }], { duration: 250, easing: 'ease-in-out' });
    }
  };
  document.querySelectorAll<HTMLButtonElement>('[data-choice]').forEach(button => {
    const kind = button.dataset.choice as PlantKind;
    const detail = () => { $('#plant-detail').innerHTML = `<h4>${PLANTS[kind].name} · ${game.plantCost(kind)} 阳光</h4><p>${PLANT_DESCRIPTIONS[kind]}</p><small>冷却 ${PLANTS[kind].cooldown / 100} 秒</small>`; };
    bindSeedInspection(button, detail, () => choose(kind));
  });
  $('#clear-seeds').onclick = () => { replacing=null; for (const kind of [...game.seeds]) game.chooseSeed(kind); update(); };
  update();
}
function updateConveyor() {
  if (!game.hasConveyor) return;
  const key = game.conveyor.map(packet => packet.id).join(',');
  if (key === packetKey) return;
  packetKey = key;
  const cards = $('#seed-cards');
  for (const button of cards.querySelectorAll<HTMLButtonElement>('[data-packet]')) {
    if (!game.conveyor.some(packet => packet.id === Number(button.dataset.packet))) button.remove();
  }
  for (const packet of game.conveyor) if (!cards.querySelector(`[data-packet="${packet.id}"]`)) {
    const button = document.createElement('button'); button.className = 'seed-card conveyor-card';
    button.dataset.packet = String(packet.id); button.dataset.plant = packet.kind;
    button.setAttribute('aria-label', PLANTS[packet.kind].name); button.title = PLANTS[packet.kind].name;
    button.innerHTML = `<img loading="lazy" src="${asset('seed-packet.png')}" alt=""/><img loading="lazy" class="conveyor-plant" src="${asset(`${packet.kind}.png`)}" alt=""/><span class="cooldown-cover"></span><span class="cooldown-number"></span>`;
    button.onclick = () => { game.selectPacket(packet.id); updateHud(); }; cards.appendChild(button);
  }
  hud.bindSeeds();
}
function phasePanel() {
  $('.page').classList.toggle('in-battle', game.phase !== 'ready');
  updateMusic();
  if (game.phase === 'playing') { overlay.hidden = true; overlay.classList.remove('chooser-overlay'); $('#battle-hud').classList.remove('choosing'); return; }
  if (game.phase === 'ready') {
    if (game.tutorial==='shovel-done') { game.tutorial='off'; showDialogue(2410,phasePanel); return; }
    if (!introShown) {
      introShown=true; const start=adventureDialogue(game,profile.data);
      if (start!==null) { showDialogue(start,phasePanel); return; }
    }
    if (game.needsSeedChoice) seedChooser();
    else panel(`<span class="kicker">冒险模式 ${game.config.label}</span><img loading="lazy" class="intro-plant" src="${asset(`${game.config.seeds.at(-1)}.png`)}" alt=""/><h2>${game.config.title}</h2><p>${game.config.description}</p><div class="facts">${game.config.rows.length} 条草坪　·　${game.boss ? '僵王博士' : game.config.mode === 'vase' ? '三轮砸罐子' : `${game.config.waveCount} 波僵尸`}　·　${game.hasConveyor ? '传送带供应 · 无需阳光' : `${game.config.initialSun} 初始阳光`}</div><button id="start" class="wood-button large">${game.config.mode === 'vase' ? '开始砸罐子' : game.config.mode === 'whack' ? '拿起木槌' : game.config.mode === 'bowling' ? '开始保龄球' : game.config.mode === 'conveyor' ? '开始传送带决战' : '开始种植'}</button><button class="text-button back-menu">${backLabel()}</button>`);
    $('#start').onclick = async () => { $<HTMLButtonElement>('#start').disabled = true; $('#start').textContent = '准备角色…'; await Promise.all([audio.unlock(game), scene.prepareActors(game, (done,total) => { $('#start').textContent = `准备角色 ${done} / ${total}`; })]); game.start(); if(game.rake){profile.data.purchases.rake--;profile.save();} updateHud(); };
  } else if (game.phase === 'paused') {
    panel(`<div class="pause-content"><h2>庭院休息中</h2><p>准备好了，就继续守护草坪。</p><button id="resume" class="wood-button large">继续游戏</button><button id="restart" class="wood-button large">重新开始</button><button class="wood-button large back-menu">${game.isSurvival ? '保存退出' : '返回主菜单'}</button><div class="pause-audio"><button id="pause-display" class="text-button">${battleDisplayLabel()}</button><button id="pause-zombie-health" class="text-button">僵尸血条：${showZombieHealth ? '开启' : '关闭'}</button><button id="pause-fullscreen" class="text-button">${fullscreenLabel()}</button><button id="pause-sound" class="text-button">音效：${audio.muted ? '关闭' : '开启'}</button><button id="pause-music" class="text-button">音乐：${music.enabled ? '开启' : '关闭'}</button></div></div>`, 'pause-panel');
    $('#resume').onclick = async () => { await audio.unlock(game); game.resume(); updateHud(); }; $('#restart').onclick = restartBattle;
    $('#pause-fullscreen').onclick = toggleFullscreen;
    $('#pause-display').onclick = toggleBattleDisplay;
    $('#pause-zombie-health').onclick = toggleZombieHealth;
    $('#pause-music').onclick = () => { music.enabled = !music.enabled; $('#pause-music').textContent = `音乐：${music.enabled ? '开启' : '关闭'}`; };
    $('#pause-sound').onclick = () => { audio.muted = !audio.muted; $('#pause-sound').textContent = `音效：${audio.muted ? '关闭' : '开启'}`; };
  } else if (game.phase === 'intermission' && game.config.mode === 'vase') {
    panel(`<span class="kicker">砸罐子 · 第 ${game.vaseStage + 1} 轮完成</span><h2>这组罐子清理完了！</h2><p>下一轮重新布置罐子，场上的植物与掉落卡片会清空。</p><button id="vase-next" class="wood-button large">下一组罐子</button><button class="text-button back-menu">返回主菜单</button>`);
    $('#vase-next').onclick = () => showDialogue(game.vaseStage===0?2700:2800,()=>{ game.nextVaseStage(); clock.reset(); updateHud(); });
  } else if (game.phase === 'intermission') {
    panel(`<span class="kicker">${game.config.title} · 第 ${game.survivalStage + 1} 轮完成</span><h2>已守住 ${game.survivalFlags} 面旗帜！</h2><p>下一轮保留上轮所选卡片，可直接开战，也可以调整阵容。<br/>场上植物、剩余阳光、卡片冷却和割草机状态保留。</p><div class="facts">累计击败 ${game.kills} 只僵尸 · 剩余 ${game.sun} 阳光</div><button id="repick" class="wood-button large">继续守护 · 查看阵容</button><button class="text-button back-menu">保存退出</button>`);
    $('#repick').onclick = () => { game.nextSurvivalStage(); clock.reset(); messageUntil = 0; updateHud(); };
  } else if (eduMode && (game.phase === 'won' || game.phase === 'lost')) {
    if (eduBattle) {
      if (!eduBattleReported) { eduBattleReported = true; eduBattleReportPanel(eduBattle); }
    } else {
      eduReportPanel(game.phase === 'won');
    }
  } else if (game.phase === 'won' && game.isSurvival) {
    panel(`<span class="kicker">${game.config.title}</span><img class="reward-image" src="${asset('trophy.png')}" alt="生存挑战奖杯"/><h2>生存挑战完成！</h2><p>已守住 ${game.survivalGoal} 面旗帜，完成全部五轮。</p><div class="facts">击败 ${game.kills} 只僵尸 · 使用 ${game.planted} 张植物卡</div><button id="survival-again" class="wood-button large">再次挑战</button><button class="text-button back-menu">返回主菜单</button>`, 'paper-panel reward-panel');
    $('#survival-again').onclick = () => setLevel(game.level, game.scenario, game.survivalScene);
  } else if (game.phase === 'won') {
    const reward = game.config.reward;
    const shovel = !game.repeatAdventure && game.level === 4;
    const name = game.repeatAdventure ? '庭院守住了！' : shovel ? '铲子' : reward ? PLANTS[reward].name : game.level === 24 ? '小僵尸来袭' : game.level === 9 || game.level === 19 ? '最后的挑战' : game.level === 14 ? '木槌准备好了' : game.level === 29 ? '泳池最终挑战' : game.level === 39 ? '雷雨将至' : game.level === 34 ? '砸罐子时间' : game.level === 44 ? '蹦极突袭' : '当前冒险阶段完成';
    const description = game.repeatAdventure ? `第 ${game.campaign!.run} 周目 ${game.config.label} 完成，金币已存入钱包。` : shovel ? '可以铲除植物、重新布置防线。下一关来玩坚果保龄球！' : reward ? `${PLANTS[reward].cost} 阳光 · 下一关可以使用` : game.level === 24 ? '下一关使用四种传送带植物，迎战成群的小僵尸！' : game.level === 9 || game.level === 19 ? '下一关由传送带供应植物，迎战本场景最后两面旗帜！' : game.level === 14 ? '接下来是打僵尸！点击僵尸挥动木槌，辅助植物可以帮助清场。' : game.level === 29 ? '下一关使用八种传送带植物，守住三面旗帜！' : game.level === 39 ? '接下来迎战雷雨之夜：闪电照亮庭院，传送带提供八种植物。' : game.level === 34 ? '下一关连续破解三组罐子，拾取掉落的植物卡布置防线。' : game.level===44 ? '接下来是蹦极突袭：使用传送带植物，守住从天而降的僵尸。' : game.level===49 ? '接下来迎战僵王博士，准备好寒冰菇和火爆辣椒！' : game.level===48 ? '下一关迎战三面旗帜的屋顶防线。' : '已完成冒险模式 50 关，也可以挑战五种场景的无尽生存。';
    panel(`<span class="kicker">${shovel ? '你获得了新工具！' : reward ? '你获得了一株新植物！' : '庭院守住了！'}</span><img loading="lazy" class="reward-image" src="${asset(shovel ? 'shovel.png' : reward ? composedPacket(reward) ? `${reward}.png` : `card-${reward}.png` : 'trophy.png')}" alt="${name}"/><h2>${name}</h2><p>${description}</p><div class="facts">击败 ${game.kills} 只僵尸　·　使用 ${game.planted} 张植物卡</div><button id="next" class="wood-button large">${game.level < lastLevel ? '下一关' : '开始下一周目'}</button><button id="replay" class="text-button">重玩本关</button>`, 'paper-panel reward-panel');
    $('#next').onclick = () => {
      const next=()=>game.level<lastLevel?setLevel((game.level+1) as LevelId):setLevel(1);
      if (game.campaign?.run===1 && game.level===24) { shopPanel(next); return; }
      if (game.campaign?.run===1 && game.level===34) { shopPanel(next); return; }
      next();
    };
    $('#replay').onclick = () => setLevel(game.level);
  } else {
    panel(`<span class="kicker">僵尸入侵</span><h2>僵尸吃掉了你的脑子！</h2>${game.isSurvival ? `<p>本次守住 ${game.survivalFlags} 面旗帜 · 累计击败 ${game.kills} 只僵尸</p>` : ''}<p>${game.config.mode === 'whack' ? '先敲最靠近房子的僵尸，<br/>路障需要两锤，铁桶需要三锤。' : game.config.mode === 'bowling' ? '把坚果滚向最靠近房子的僵尸，<br/>留下爆炸坚果应对密集队伍。' : game.boss ? '僵王低头时集中攻击，<br/>留好寒冰菇与火爆辣椒反制冰火球。' : game.config.mode === 'conveyor' ? '及时使用传送带植物，<br/>留下樱桃炸弹应对密集队伍。' : '试着先种向日葵积攒阳光，<br/>再把射手放在靠左的位置。'}</p><button id="retry" class="wood-button large">重新开始</button><button class="text-button back-menu">${backLabel()}</button>`);
    $('#retry').onclick = restartBattle;
  }
  document.querySelectorAll<HTMLButtonElement>('.back-menu').forEach(button => button.onclick = () => { if (game.isSurvival && game.phase !== 'lost' && game.phase !== 'won') saveSurvival(game, clock.speed); showMenu(); });
}
function updateHud() {
  if (screen !== 'battle') return;
  bankCoins();
  const newlyEarned = achievements.update(game);
  if (newlyEarned.length) {
    const toast = $('#achievement-toast');
    toast.textContent = `成就达成 · ${newlyEarned.map(item => item.name).join(' · ')}`; toast.hidden = false;
    clearTimeout(achievementToastTimer);
    achievementToastTimer = setTimeout(() => { toast.hidden = true; }, 4500);
  }
  let advice = '';
  if (game.phase === 'playing') {
    if (eduMode && game.attackBuffIn > 0) advice = `答对增益：植物攻击提升 1.3 倍 · 剩余 ${Math.ceil(game.attackBuffIn / 100)} 秒`;
    else if (eduMode && game.attackLockIn > 0) advice = `答错停火中 · 剩余 ${Math.ceil(game.attackLockIn / 100)} 秒 · 下次答对可重新鼓舞`;
    else if(game.cannonTarget!==null)advice='点击庭院中的目标位置，发射玉米加农炮 · 右键取消';
    else if (game.flagWarningIn > 0) advice = '一大波僵尸即将来袭！';
    else if (game.digging) advice = '点击铲除高亮植物 · 触屏可按住滑动预览';
    else if (game.config.mode === 'bowling' && (game.selected || game.planted === 0)) advice = '选择传送带上的坚果，在红线左侧滚出';
    else if (game.boss) advice = bossHint(game);
    else if (game.config.mode === 'conveyor' && (game.selected || game.planted === 0)) advice = '从传送带取卡，种在空草地上，无需阳光';
    else if (game.config.mode === 'vase') advice = game.selected ? '选择空格种植这张植物卡 · 无需阳光' : '点击罐子打碎 · 点击掉落的卡片再种植 · 绿罐中一定是植物';
    else if (game.config.mode === 'whack' && !game.selected) advice = '点击僵尸挥动木槌 · 路障两次、铁桶三次';
    else if (game.selected === 'wintermelon') advice = '把冰西瓜种在西瓜投手上升级';
    else if (game.selected === 'gatlingpea') advice = '把机枪射手种在双发射手上升级';
    else if (game.selected === 'twinsunflower') advice = '把双子向日葵种在向日葵上升级';
    else if (eduMode && game.planted === 0) advice = '选卡后点击草地：答对题目才能种下并奖励阳光';
    else if (game.planted === 0) advice = game.level === 1 ? '选择豌豆射手，再点击中间的草地' : isNight(game.config.environment) ? '夜晚没有天空阳光，用阳光植物积攒阳光，小喷菇免费' : '先种向日葵，积攒阳光';
    else if (game.collected === 0 && game.suns.length > 0) advice = '点击阳光收集';
    else if (game.ticks < messageUntil) advice = game.wave === game.config.waveCount ? game.isSurvival ? '本轮最后一波！' : '最后一波！' : '僵尸来了！';
    else if (game.selected) advice = `把${PLANTS[game.selected].name}种在草地上`;
  }
  advice=tutorialHint(game)||(game.cannonTarget!==null?'点击目标发射 · 触屏可按住滑动瞄准':advice);
  if (eduMode && !eduBattle && game.phase === 'playing' && !isEduQuizOpen()) {
    const status = `连击×${eduSession.streak} · 正确率${eduSession.accuracy}%`;
    const volText = eduSettings.volume === 'up' ? '·上册' : eduSettings.volume === 'down' ? '·下册' : '';
    advice = advice ? `${advice} · ${status}` : `教育·${eduSubjectName(eduSettings.subject)}${eduSettings.grade}年级${volText} · ${status}`;
  }
  $('#cancel-action').hidden = game.phase !== 'playing' || !(game.selected || game.digging || game.cannonTarget !== null);
  updateConveyor(); hud.update(game, advice);
  const target=tutorialHighlight(game);
  if(target!==tutorialTarget){document.querySelector('.tutorial-target')?.classList.remove('tutorial-target');if(target)document.querySelector(target)?.classList.add('tutorial-target');tutorialTarget=target;}
  if (lastPhase !== game.phase) {
    lastPhase = game.phase; phasePanel();
    if (game.phase === 'playing' || game.phase === 'won' || game.phase === 'lost') scene.app.start();
    else { scene.app.stop(); scene.render(game, 0, 1); scene.app.render(); }
  }
}
function pause() {
  if (screen !== 'battle' || isEduQuizOpen()) return;
  if (game.phase === 'playing') game.pause(); else if (game.phase === 'paused') game.resume();
  clock.reset(); updateHud();
}
$('#pause').onclick = pause;
$<HTMLInputElement>('#auto-sun').onchange = () => { game.autoCollectSun = $<HTMLInputElement>('#auto-sun').checked; };
$('#shovel').onclick = () => { clearPlacementFeedback(); game.toggleShovel(); updateHud(); };
$('#cancel-action').onclick = () => { clearPlacementFeedback(); game.cancelSelection(); scene.setPointer(null); updateHud(); };
$('#speed').onclick = () => {
  clock.speed = (clock.speed === 1 ? 2 : clock.speed === 2 ? 4 : 1) as GameSpeed;
  $('#speed').textContent = `${clock.speed}×`;
  $('#speed').setAttribute('aria-label', `游戏速度 ${clock.speed} 倍`);
};
$('#adventure').onclick = () => {
  const state = currentAdventureUnlock();
  if (state.unlocked) { setLevel(profile.data.nextLevel); return; }
  adventureUnlockPanel(state);
};
$('#shop').onclick = () => shopPanel(closeMenuPanel);
$('#edu').onclick = () => eduPanel('solo');
function survivalPicker(mode: SurvivalMode) {
  const goal = mode === 'survival-normal' ? 5 : 10;
  const waves = mode === 'survival-normal' ? 10 : 20;
  panel(`<header class="picker-header"><h2>选择你的生存挑战</h2><button id="close" class="wood-button">返回</button></header><div class="survival-toolbar"><div class="survival-modes" role="group" aria-label="生存难度">${SURVIVAL_MODES.map(item => `<button class="wood-button" data-survival-mode="${item}" aria-pressed="${item === mode}">${SURVIVAL_MODE_NAMES[item]}${item === 'endless' ? '' : item === 'survival-normal' ? ' · 5 旗' : ' · 10 旗'}</button>`).join('')}</div><p>${mode === 'endless' ? '没有终点，挑战更多旗帜。' : `五个场景各有独立关卡；守住 ${goal} 面旗帜获胜。`}</p></div><p class="survival-rules">每轮 ${waves} 波 · 6–10 张卡 · 轮间换卡 · 暂停可存档，各场景与难度独立保存</p><div class="survival-scenes">${SURVIVAL_SCENES.map((scene, index) => {
    const saved = loadSurvival(scene, mode);
    return `<article class="survival-card survival-card-${scene}"><div class="survival-preview"><img loading="lazy" src="${import.meta.env.BASE_URL}assets/runtime/previews/${scene}.${scene === 'day' ? 'jpg' : 'webp'}" alt=""/><span class="survival-number" aria-hidden="true">0${index + 1}</span><span class="survival-badge">${SURVIVAL_MODE_NAMES[mode]}</span><h3>${SCENE_NAMES[scene]}</h3></div><div class="survival-card-body"><p>${scene==='day'?'五行草坪 · 天空阳光':scene==='night'?'五行夜晚 · 墓碑与蘑菇':scene==='pool'?'六行泳池 · 睡莲与水路':scene==='roof'?'五行屋顶 · 花盆与投手':'六行迷雾 · 无天空阳光 · 路灯花照明'}</p><div class="survival-actions">${saved ? `<button class="survival-play" data-continue="${scene}">继续第 ${saved.game.survivalStage+1} 轮<span aria-hidden="true">▶</span></button>` : ''}<button class="${saved ? 'text-button survival-restart' : 'survival-play'}" data-survival="${scene}">${saved ? '新开一局（替换此存档）' : '开始挑战<span aria-hidden="true">▶</span>'}</button></div></div></article>`;
  }).join('')}</div>`, 'paper-panel wide-panel survival-panel picker-panel');
  document.querySelectorAll<HTMLButtonElement>('[data-survival-mode]').forEach(button => button.onclick = () => survivalPicker(button.dataset.survivalMode as SurvivalMode));
  document.querySelectorAll<HTMLButtonElement>('[data-survival]').forEach(button => button.onclick = () => { const scene = button.dataset.survival as SurvivalScene; clearSurvival(scene, mode); setLevel(9, mode, scene); });
  document.querySelectorAll<HTMLButtonElement>('[data-continue]').forEach(button => button.onclick = () => { const saved=loadSurvival(button.dataset.continue as SurvivalScene, mode)!; game=Game.restore(saved.game); clock.speed=saved.speed; mountGame(); });
  $('#close').onclick = closeMenuPanel;
}
$('#endless').onclick = () => survivalPicker('endless');
$('#almanac').onclick = async () => {
  const { openAlmanac } = await import('./ui/almanac');
  panel('', 'almanac-loading');
  openAlmanac(overlay, closeMenuPanel);
};
$('#achievements').onclick = () => {
  panel(`<span class="kicker">庭院荣誉</span><h2>成就</h2><p>已达成 ${Object.keys(achievements.earned).length} / ${ACHIEVEMENTS.length} · 记录保存在当前浏览器</p><div class="achievement-list">${ACHIEVEMENTS.map(item => {
    const earned = achievements.earned[item.id];
    return `<article class="${earned === undefined ? '' : 'earned'}"><span class="achievement-medal" aria-hidden="true">${earned === undefined ? '☆' : '★'}</span><div><h3>${item.name}<small>${item.original}</small></h3><p>${item.description}</p><span>${earned === undefined ? '未达成' : `已达成 · ${new Date(earned).toLocaleDateString('zh-CN')}`}</span></div></article>`;
  }).join('')}</div><button id="close" class="wood-button">返回主菜单</button>`, 'paper-panel wide-panel achievements-panel');
  $('#close').onclick = closeMenuPanel;
};
function toggleZombieHealth() {
  showZombieHealth = !showZombieHealth;
  if (scene) scene.showZombieHealth = showZombieHealth;
  document.querySelectorAll<HTMLButtonElement>('#zombie-health, #pause-zombie-health').forEach(button => { button.textContent = `僵尸血条：${showZombieHealth ? '开启' : '关闭'}`; });
}
function battleDisplayLabel() { return `战场：${battleDisplayMode === 'fill' ? '铺满' : '等比'}`; }
function toggleBattleDisplay() {
  battleDisplayMode = battleDisplayMode === 'contain' ? 'fill' : 'contain';
  localStorage.setItem('pvz-battle-display', battleDisplayMode);
  $('.page').classList.toggle('battle-fill', battleDisplayMode === 'fill');
  if (scene) { scene.setDisplayMode(battleDisplayMode); if (screen === 'battle') { scene.render(game, 0, clock.alpha); scene.app.render(); } }
  document.querySelectorAll<HTMLButtonElement>('#battle-display, #pause-display').forEach(button => { button.textContent = battleDisplayLabel(); });
}
function fullscreenLabel() { return document.fullscreenElement ? '退出全屏' : '进入全屏'; }
document.addEventListener('fullscreenchange', () => {
  document.querySelectorAll<HTMLButtonElement>('#fullscreen, #pause-fullscreen').forEach(button => { button.textContent = fullscreenLabel(); });
});
function toggleFullscreen() { if (document.fullscreenElement) void document.exitFullscreen(); else void $('.page').requestFullscreen(); }
function saveManagementPanel() {
  panel(`<span class="kicker">庭院设置 · 存档管理</span><h2>你的庭院记录</h2>
    <p>第 ${profile.data.run} 周目 · 下一关 ${LEVELS[profile.data.nextLevel].label} · 金币 ${profile.data.money}</p>
    <p>存档保存在当前浏览器，不会在设备之间同步。</p>
    <div class="save-actions"><section><h3>重新开始一周目</h3><p>冒险从 1–1 开始，重新体验教学和剧情。保留金币、商店购买、成就及全部生存存档。</p><button id="restart-adventure" class="wood-button">重新开始一周目</button></section>
    <section><h3>清空游戏进度</h3><p>清除冒险进度、金币、商店购买、成就，以及五个场景的普通、困难和无尽存档。</p><button id="clear-progress" class="wood-button">清空游戏进度</button></section></div>
    <p>两种操作都会恢复按进度解锁关卡。显示设置和已下载的离线资源保留。</p>
    <button id="save-back" class="text-button">返回设置</button>`, 'paper-panel save-panel');
  $('#restart-adventure').onclick = () => confirmProgressReset('adventure');
  $('#clear-progress').onclick = () => confirmProgressReset('all');
  $('#save-back').onclick = settingsPanel;
}
function confirmProgressReset(scope: ProgressReset) {
  const adventure = scope === 'adventure';
  panel(`<span class="kicker">存档管理</span><h2>${adventure ? '重新开始一周目？' : '清空游戏进度？'}</h2>
    <p>${adventure ? '冒险周目、通关进度及剧情记录将重置，从 1–1 重新开始。金币、商店购买、成就和生存存档保留。' : '冒险周目、通关进度、金币、商店购买、成就和全部生存存档将被清除，从第一周目 1–1 开始。'}</p>
    <p>关卡恢复按进度解锁。显示设置和离线资源保留。</p><p class="save-warning">此操作无法撤销。</p>
    <div class="save-confirm-actions"><button id="save-cancel" class="wood-button">取消</button><button id="save-confirm" class="wood-button">${adventure ? '确认重新开始' : '确认清空进度'}</button></div>`, 'paper-panel save-panel');
  $('#save-cancel').onclick = saveManagementPanel;
  $('#save-confirm').onclick = () => {
    profile = resetProgress(localStorage, scope);
    achievements = new Achievements(localStorage);
    clearTimeout(achievementToastTimer); $('#achievement-toast').hidden = true;
    // Discard the previous battle before showMenu can bank its money or yeti record.
    game = new Game(1, Date.now());
    showMenu();
  };
}
function settingsPanel() {
  const teacherMode = loadTeacherMode();
  panel(`<span class="kicker">庭院设置</span><h2 id="settings-title">准备好出发</h2><div class="settings-controls"><button id="fullscreen" class="wood-button large">${fullscreenLabel()}</button><button id="zombie-health" class="wood-button large">僵尸血条：${showZombieHealth ? '开启' : '关闭'}</button><button id="sound" class="wood-button large">音效：${audio.muted ? '关闭' : '开启'}</button><button id="music" class="wood-button large">背景音乐：${music.enabled ? '开启' : '关闭'}</button><button id="battle-display" class="wood-button large" title="等比保留战场比例；铺满展开草坪，角色保持比例">${battleDisplayLabel()}</button><button id="pwa" class="wood-button large">安装与离线</button><button id="save-management" class="wood-button large">存档管理</button><div class="personalize-row"><label class="wood-button large">上传头像<input id="avatar-file" type="file" accept="image/*" hidden></label><label class="wood-button large">上传背景<input id="background-file" type="file" accept="image/*" hidden></label><button id="personal-clear" class="wood-button large" hidden>清除自定义</button></div><small id="personal-status" class="personal-status"></small></div><div id="teacher-row" class="teacher-row" hidden><div><b>教师模式</b><small>开启后冒险模式直接解锁，方便课堂演示</small></div><button id="teacher-mode" class="wood-button large" aria-pressed="${teacherMode}">${teacherMode ? '已开启' : '未开启'}</button></div><button id="close" class="text-button">返回主菜单</button>`, 'paper-panel settings-panel');
  let titleClicks = 0;
  $('#settings-title').onclick = () => {
    titleClicks++;
    if (titleClicks < 5) return;
    titleClicks = 0;
    $<HTMLElement>('#teacher-row').hidden = false;
  };
  $<HTMLButtonElement>('#teacher-mode').onclick = event => {
    const button = event.currentTarget as HTMLButtonElement;
    const next = !loadTeacherMode();
    saveTeacherMode(next);
    button.textContent = next ? '已开启' : '未开启';
    button.setAttribute('aria-pressed', String(next));
    updateAdventureEntry();
  };
  $('#battle-display').onclick = toggleBattleDisplay;
  $('#pwa').onclick = showPwa;
  $('#save-management').onclick = saveManagementPanel;
  const setStatus = (text: string) => { $('#personal-status').textContent = text; };
  $('#personal-clear').hidden = !(personalization?.avatar || personalization?.background);
  $<HTMLInputElement>('#avatar-file').onchange = async event => {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    await saveAvatar(await fileToDataURL(file, 144, 144));
    personalization = await loadPersonalization();
    applyAvatar();
    $('#personal-clear').hidden = false;
    setStatus('头像已更新，战斗界面立即生效');
  };
  $<HTMLInputElement>('#background-file').onchange = async event => {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    await saveBackground(await fileToDataURL(file, 1200, 900));
    personalization = await loadPersonalization();
    $('#personal-clear').hidden = false;
    setStatus('背景已保存，重新开始关卡后生效');
  };
  $('#personal-clear').onclick = async () => {
    await clearAvatar();
    await clearBackground();
    personalization = await loadPersonalization();
    applyAvatar();
    $('#personal-clear').hidden = true;
    setStatus('已恢复默认外观');
  };
  $('#music').onclick = () => { music.enabled = !music.enabled; $('#music').textContent = `背景音乐：${music.enabled ? '开启' : '关闭'}`; };
  $('#sound').onclick = () => { audio.muted = !audio.muted; $('#sound').textContent = `音效：${audio.muted ? '关闭' : '开启'}`; };
  $('#fullscreen').onclick = toggleFullscreen;
  $('#zombie-health').onclick = toggleZombieHealth;
  $('#close').onclick = closeMenuPanel;
}
$('#settings').onclick = settingsPanel;
$('#help').onclick = () => {
  panel('<span class="kicker">庭院指南</span><h2>种下你的第一道防线</h2><ol class="help-list"><li>点击植物卡片，再点击草地种植。</li><li>点击阳光收集，也可勾选右上角“自动收集阳光”；植物需要阳光和冷却时间。</li><li>向日葵放后方，坚果挡前方；樱桃应对密集僵尸。</li><li>保龄球关从传送带取卡，在红线左侧滚出坚果。</li><li>1–8 起在战前选择六张植物卡；1–10 从传送带取卡种植，无需阳光。</li><li>2–5 点击僵尸挥动木槌，路障两次、铁桶三次。选取辅助植物时切换到种植，右键回到木槌。</li><li>夜晚没有天空阳光；小喷菇射程短，大喷菇能穿门盾，墓碑吞噬者只能种在墓碑上。</li><li>每排割草机只能使用一次。消灭所有波次即可通关。</li></ol><p>数字 1–6 选卡（无尽可用 1–9、0，传送带可用 1–8） · 右键取消选卡 · Esc 暂停</p><button id="close" class="wood-button">返回主菜单</button>'); $('#close').onclick = closeMenuPanel;
};
window.addEventListener('keydown', event => {
  if (dialogueAdvance && ['Enter',' '].includes(event.key)) { event.preventDefault(); dialogueAdvance(); return; }
  if (event.repeat || screen === 'loading') return;
  if (isEduQuizOpen()) return;
  if (event.key === 'Escape') { clearPlacementFeedback(); if (screen === 'menu') closeMenuPanel(); else if (game.selected || game.digging || game.cannonTarget!==null) { game.cancelSelection(); updateHud(); } else pause(); }
  if (screen === 'battle' && ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].includes(event.key)) {
    if (game.hasConveyor) {
      const packet = game.conveyor[Number(event.key) - 1]; if (packet) { game.selectPacket(packet.id); updateHud(); }
      return;
    }
    clearPlacementFeedback();
    const kind = game.seeds[event.key === '0' ? 9 : Number(event.key) - 1]; if (kind) { game.select(kind); updateHud(); }
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && game.phase === 'playing') { game.pause(); clock.reset(); updateHud(); } updateMusic(); });
// Touch activates audio on release, including taps on non-button areas of the menu.
const activateMusic = async () => {
  window.removeEventListener('pointerup', activateMusic, true);
  window.removeEventListener('keydown', activateMusic, true);
  await music.activate();
  $('.garden-note').textContent = '准备好了吗？僵尸就要来了！';
};
window.addEventListener('pointerup', activateMusic, true);
window.addEventListener('keydown', activateMusic, true);
async function ensureScene() {
  sceneLoading ??= (async () => {
    try {
    const { Scene } = await import('./rendering/scene');
    scene = new Scene(); scene.showZombieHealth = showZombieHealth; scene.displayMode = battleDisplayMode;
    await scene.init($('#canvas-host'));
    const canvas = scene.app.canvas;
    canvas.addEventListener('webglcontextlost', () => showDiagnostic(new Error('WebGL context lost: GPU rendering context was lost.')));
    const point = (event: PointerEvent) => { const bounds = canvas.getBoundingClientRect(); return scene.toWorld(event.clientX - bounds.left, event.clientY - bounds.top); };
    const operate = (x: number, y: number) => {
      const sun = [...game.suns].reverse().find(sun => Math.hypot(sun.x-x,sun.y-y)<=35);
      const column = Math.floor((x - BOARD.left) / BOARD.cellWidth), row = game.rowAt(y,x);
      const drop = game.seedDrops.find(d => Math.abs(x - (BOARD.left + d.column * 80 + 40)) < 27 && Math.abs(y - (game.rowY(d.row) - 40)) < 38);
      const coin=[...game.coins].reverse().find(coin=>Math.hypot(coin.x-x,coin.y-y)<=22);
      if (sun) game.collectSun(sun.id);
      else if(coin)game.collectCoin(coin.id);
      else if(game.cannonTarget!==null)game.fireCannon(x,y);
      else if(!game.selected&&!game.digging&&game.aimCannon(column,row)){}
      else if (game.config.mode === 'vase' && !game.selected && drop) game.selectDrop(drop.id);
      else if (game.config.mode === 'vase' && !game.selected && game.vases.some(v => v.column === column && v.row === row)) game.openVase(column,row);
      else if (game.config.mode === 'whack' && !game.selected && !game.digging) game.whack(x, y);
      else if (game.digging) game.dig(column,row);
      else if (game.selected) {
        const kind = game.selected;
        if (eduMode && game.plantingIssue(kind, column, row) === null) void handleEduPlant(kind, column, row, x, y);
        else if (game.plant(column,row)) clearPlacementFeedback();
        else placementFeedback(game.plantingIssue(kind,column,row)!,x,y);
      }
      updateHud();
    };
    bindBattlePointer(canvas, {
      point,
      enabled: () => screen === 'battle' && game.phase === 'playing' && !isEduQuizOpen() && !eduBattle,
      action: () => game.selected || game.digging || game.cannonTarget !== null ? `${game.selected}:${game.selectedPacket}:${game.selectedDrop}:${game.digging}:${game.cannonTarget}` : null,
      collecting: (x,y) => game.suns.some(sun=>Math.hypot(sun.x-x,sun.y-y)<=35) || game.coins.some(coin=>Math.hypot(coin.x-x,coin.y-y)<=22),
      preview: pointer => scene.setPointer(pointer), operate,
    });
    canvas.addEventListener('contextmenu', event => { event.preventDefault(); clearPlacementFeedback(); game.cancelSelection(); updateHud(); });
    scene.app.ticker.add(ticker => {
      if (screen === 'battle' && !isEduQuizOpen()) clock.advance(game, ticker.deltaMS, () => scene.captureMovement());
      if (eduBattle && screen === 'battle') {
        const changed = eduBattle.update(game);
        if (changed) renderBattleHud();
        updateBattleHudLive();
      }
      for (const event of game.drainEvents()) {
        if (event.kind !== 'wave' || game.wave === game.config.waveCount) audio.play(event.kind);
        scene.event(event);
        if (event.kind === 'wave') messageUntil = game.ticks + 280;
        if (eduMode && event.kind === 'flag' && game.phase === 'playing' && !isEduQuizOpen()) void handleEduWave();
        if (event.kind === 'win' && !eduMode) {
          if (game.scenario === 'adventure') {
            completeLevel(game.level);
            if (game.campaign) {
              game.money += (game.repeatAdventure||game.level>=11?game.mowers.filter(m=>m.state==='ready').length*50:0) + (game.level===50?3000:game.repeatAdventure?game.level===35?100:250:0);
              bankCoins(); profile.finish(game.level,game.campaign.run);
            }
          } else clearSurvival(game.survivalScene, game.scenario);
        }
        if (event.kind === 'lose' && game.isSurvival) clearSurvival(game.survivalScene, game.scenario);
      }
      if (screen === 'battle') { scene.render(game, ticker.deltaMS * clock.speed, clock.alpha); updateHud(); }
    });
    } catch (error) {
      sceneLoading = undefined;
      if (!supportsWebGL()) showBrowserUnsupported();
      throw error;
    }
  })();
  await sceneLoading;
}
showMenu();
