/* ================================================================
   Pomodoro Timer - Application Logic
   ================================================================ */

// ---- 常量 ----
const WORK_TIME = 25 * 60;
const SHORT_BREAK = 5 * 60;
const LONG_BREAK = 15 * 60;
const SESSIONS_BEFORE_LONG_BREAK = 4;
const RING_CIRCUMFERENCE = 2 * Math.PI * 110; // ≈ 691.15

// ---- 配色 ----
const COLORS = {
  work:        { accent: '#ff6b6b', glow: 'rgba(255,107,107,0.35)', type: '🍅 专注时间' },
  short_break: { accent: '#51cf66', glow: 'rgba(81,207,102,0.35)',  type: '☕ 短休息'   },
  long_break:  { accent: '#339af0', glow: 'rgba(51,154,240,0.35)',  type: '🍵 长休息'   },
};

// ---- 状态 ----
let state = {
  remaining: WORK_TIME,
  totalTime: WORK_TIME,
  isRunning: false,
  isPaused: false,
  currentSession: 'work',   // 'work' | 'short_break' | 'long_break'
  completedSessions: 0,
  alwaysOnTop: false,
};

let timerInterval = null;

// ---- DOM 引用 ----
const $ = (sel) => document.querySelector(sel);
const ringProgress   = $('#ring-progress');
const timeMinutes    = $('#time-minutes');
const timeSeconds    = $('#time-seconds');
const sessionType    = $('#session-type');
const sessionStatus  = $('#session-status');
const btnMain        = $('#btn-main');
const btnMainIcon    = btnMain.querySelector('.btn-icon');
const btnMainLabel   = btnMain.querySelector('.btn-label');
const btnReset       = $('#btn-reset');
const btnSkip        = $('#btn-skip');
const btnMinimize    = $('#btn-minimize');
const btnAlwaysOnTop = $('#btn-always-on-top');
const btnClose       = $('#btn-close');
const tomatoDots     = $('#tomato-dots');
const tomatoCount    = $('#tomato-count');
const root           = document.documentElement;

// ---- 初始化 ----
function init() {
  ringProgress.style.strokeDasharray = RING_CIRCUMFERENCE;
  ringProgress.style.strokeDashoffset = '0';
  updateDisplay();
  bindEvents();
}

// ---- 事件绑定 ----
function bindEvents() {
  btnMain.addEventListener('click', toggle);
  btnReset.addEventListener('click', reset);
  btnSkip.addEventListener('click', skip);
  btnMinimize.addEventListener('click', () => window.electronAPI?.minimizeWindow());
  btnClose.addEventListener('click', () => window.electronAPI?.closeWindow());

  btnAlwaysOnTop.addEventListener('click', () => {
    state.alwaysOnTop = !state.alwaysOnTop;
    btnAlwaysOnTop.classList.toggle('active', state.alwaysOnTop);
    window.electronAPI?.setAlwaysOnTop(state.alwaysOnTop);
  });

  // 快捷键
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      toggle();
    } else if (e.code === 'KeyR') {
      reset();
    } else if (e.code === 'KeyS') {
      skip();
    } else if (e.code === 'KeyT') {
      state.alwaysOnTop = !state.alwaysOnTop;
      btnAlwaysOnTop.classList.toggle('active', state.alwaysOnTop);
      window.electronAPI?.setAlwaysOnTop(state.alwaysOnTop);
    }
  });
}

// ---- 开始/暂停 ----
function toggle() {
  if (state.isRunning) {
    pause();
  } else {
    start();
  }
}

function start() {
  state.isRunning = true;
  state.isPaused = false;
  updateDisplay();
  updateButtons();
  timerInterval = setInterval(tick, 1000);
}

function pause() {
  state.isRunning = false;
  state.isPaused = true;
  clearInterval(timerInterval);
  timerInterval = null;
  updateDisplay();
  updateButtons();
}

// ---- 每秒回调 ----
function tick() {
  if (state.remaining > 0) {
    state.remaining--;
    updateDisplay();
  } else {
    sessionEnd();
  }
}

// ---- 重置 ----
function reset() {
  clearInterval(timerInterval);
  timerInterval = null;
  state.isRunning = false;
  state.isPaused = false;
  state.remaining = state.totalTime;
  updateDisplay();
  updateButtons();
}

// ---- 跳过 ----
function skip() {
  clearInterval(timerInterval);
  timerInterval = null;
  sessionEnd();
}

// ---- 会话结束 ----
function sessionEnd() {
  clearInterval(timerInterval);
  timerInterval = null;
  state.isRunning = false;
  state.isPaused = false;

  // 播放提示音
  playSound();

  // 系统通知
  window.electronAPI?.flashWindow();

  const sessionNames = {
    work: '专注时间结束！休息一下吧 ☕',
    short_break: '休息结束，继续加油！🍅',
    long_break: '长休息结束，开始新一轮！💪',
  };
  window.electronAPI?.showNotification(
    '番茄钟',
    sessionNames[state.currentSession] || '时间到！'
  );

  if (state.currentSession === 'work') {
    state.completedSessions++;
    saveCompletedCount();
    if (state.completedSessions % SESSIONS_BEFORE_LONG_BREAK === 0) {
      state.currentSession = 'long_break';
      state.totalTime = LONG_BREAK;
    } else {
      state.currentSession = 'short_break';
      state.totalTime = SHORT_BREAK;
    }
  } else {
    state.currentSession = 'work';
    state.totalTime = WORK_TIME;
  }

  state.remaining = state.totalTime;
  updateDisplay();
  updateButtons();
}

// ---- 更新界面 ----
function updateDisplay() {
  const mins = Math.floor(state.remaining / 60);
  const secs = state.remaining % 60;

  timeMinutes.textContent = String(mins).padStart(2, '0');
  timeSeconds.textContent = String(secs).padStart(2, '0');

  // 进度环
  const fraction = state.totalTime > 0 ? state.remaining / state.totalTime : 0;
  const offset = RING_CIRCUMFERENCE * (1 - fraction);
  ringProgress.style.strokeDashoffset = offset;

  // 颜色
  const colors = COLORS[state.currentSession] || COLORS.work;
  root.style.setProperty('--color-accent', colors.accent);
  root.style.setProperty('--color-accent-glow', colors.glow);
  ringProgress.style.stroke = colors.accent;

  sessionType.textContent = colors.type;

  let status;
  if (state.isRunning) status = '运行中…';
  else if (state.isPaused) status = '已暂停';
  else status = '准备开始';
  sessionStatus.textContent = status;

  updateDots();
}

function updateButtons() {
  if (state.isRunning) {
    btnMainIcon.textContent = '⏸';
    btnMainLabel.textContent = '暂停';
    btnMain.classList.add('paused');
  } else {
    btnMainIcon.textContent = state.isPaused ? '▶' : '▶';
    btnMainLabel.textContent = state.isPaused ? '继续' : '开始专注';
    btnMain.classList.remove('paused');
  }
}

function updateDots() {
  const dots = tomatoDots.querySelectorAll('.dot');
  dots.forEach((dot, i) => {
    if (i < state.completedSessions) {
      dot.classList.add('filled');
      dot.classList.remove('empty');
    } else {
      dot.classList.remove('filled');
      dot.classList.add('empty');
    }
  });
  tomatoCount.textContent = `${state.completedSessions} 个完成`;
}

// ---- 提示音 (Web Audio API) ----
function playSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const playTone = (freq, startTime, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.3, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const now = ctx.currentTime;
    playTone(880, now, 0.15);
    playTone(1100, now + 0.15, 0.25);
  } catch (_) {
    // 静默失败
  }
}

// ---- 持久化已完成数 (localStorage) ----
function saveCompletedCount() {
  try {
    const today = new Date().toDateString();
    const stored = JSON.parse(localStorage.getItem('pomodoro_data') || '{}');
    if (stored.date !== today) {
      stored.date = today;
      stored.count = 1;
    } else {
      stored.count = state.completedSessions;
    }
    localStorage.setItem('pomodoro_data', JSON.stringify(stored));
  } catch (_) {}
}

function loadCompletedCount() {
  try {
    const stored = JSON.parse(localStorage.getItem('pomodoro_data') || '{}');
    const today = new Date().toDateString();
    if (stored.date === today && typeof stored.count === 'number') {
      state.completedSessions = stored.count;
    } else {
      state.completedSessions = 0;
    }
  } catch (_) {
    state.completedSessions = 0;
  }
}

// ---- 启动 ----
loadCompletedCount();
init();
