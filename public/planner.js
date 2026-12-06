'use strict';

const storageKey = 'haru-planner-v1';
const categories = { personal: '개인', work: '업무', life: '생활' };
const fullDateFormat = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'full' });
const shortDateFormat = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
const monthFormat = new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long' });
const dayKeys = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

const holidays = {};
const loadedYears = new Set();

async function loadHolidays(year) {
  if (loadedYears.has(year)) return;

  loadedYears.add(year);

  try {
    const response = await fetch(`/api/holidays/${year}`);

    if (!response.ok) {
      throw new Error('공휴일 조회 실패');
    }

    const result = await response.json();

    for (const holiday of result) {
      holidays[holiday.date] = holiday.localName;
    }

    renderCalendar();
  } catch (error) {
    loadedYears.delete(year);
    console.error(error);
  }
}

const byId = (id) => document.getElementById(id);
const taskList = byId('task-list');
const filters = byId('task-filters');
const calendarDays = byId('calendar-days');
const dailyNote = byId('daily-note');
const dialog = byId('task-dialog');
const form = byId('task-form');
const titleInput = byId('task-title');

let today = dateKey(new Date());
let selectedDate = today;
let calendarMonth = monthStart(today);
let filter = 'all';
let categoryFilter = 'all'; // 카테고리 저장 변수 (초기값은 all/전체)
let editingTaskId = null;
let savedLocally = true;
let currentUser = null;
let data = readData();

if (!data) {
  data = { tasks: exampleTasks(), notes: {}, notices: [], messages: [] };
  saveData();
}

function dateKey(date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function localDate(key) {
  return new Date(`${key}T12:00:00`);
}

function monthStart(key) {
  const date = localDate(key);
  date.setDate(1);
  return date;
}

function offsetDay(key, offset) {
  const date = localDate(key);
  date.setDate(date.getDate() + offset);
  return date;
}

function validYear(date) {
  return date.getFullYear() >= 1 && date.getFullYear() <= 9999;
}

function exampleTasks() {
  const examples = [
    ['이번 주 일정 정리하기', 0, '10:00', 'work', false],
    ['점심 먹고 산책하기', 0, '12:30', 'life', false],
    ['책 10쪽 읽기', 0, '21:00', 'personal', false],
    ['메일 확인하기', 0, '09:00', 'work', true],
    ['장보기', 2, '17:30', 'life', false],
    ['다음 주 계획 세우기', 5, '', 'personal', false],
  ];
  return examples.map(([title, offset, time, category, done]) => ({
    id: crypto.randomUUID(), title, date: dateKey(offsetDay(today, offset)), time, category, done, example: true,
  }));
}

function activeStorageKey() {
  return currentUser ? `${storageKey}:${currentUser.username}` : storageKey;
}

function readData() {
  try {
    const saved = JSON.parse(localStorage.getItem(activeStorageKey()));
    if (Array.isArray(saved?.tasks) && saved.notes && typeof saved.notes === 'object') {
      return {
        tasks: saved.tasks,
        notes: saved.notes,
        notices: Array.isArray(saved.notices) ? saved.notices : [],
        messages: Array.isArray(saved.messages) ? saved.messages : [],
      };
    }
  } catch {
    // 브라우저 저장소를 사용할 수 없는 경우 메모리에서 동작
  }
  return null;
}

function saveData() {
  const warning = byId('storage-warning');
  try {
    localStorage.setItem(activeStorageKey(), JSON.stringify(data));
    savedLocally = true;
    warning.hidden = true;
  } catch {
    savedLocally = false;
    warning.textContent = '브라우저에 저장할 수 없습니다. 변경한 내용은 이 탭을 닫으면 사라집니다.';
    warning.hidden = false;
  }
}

function changeData(change) {
  if (savedLocally) data = readData() ?? data;
  change(data);
  saveData();
}

function renderProgress() {
  const date = byId('today-date');
  date.dateTime = today;
  date.textContent = fullDateFormat.format(localDate(today));

  const tasks = data.tasks.filter((task) => task.date === today);
  const completed = tasks.filter((task) => task.done).length;
  byId('progress-count').textContent = tasks.length ? `${completed} / ${tasks.length} 완료` : '할 일 없음';

  const progress = byId('progress-bar');
  progress.max = tasks.length || 1;
  progress.value = completed;
}

function renderTasks() {
  const date = byId('selected-date');
  const label = shortDateFormat.format(localDate(selectedDate));
  if (date.textContent !== label) date.textContent = label;

  const tasks = data.tasks.filter((task) =>
    task.date === selectedDate &&
    (categoryFilter === 'all' || task.category === categoryFilter)
  );
  const completed = tasks.filter((task) => task.done).length;
  const counts = { all: tasks.length, open: tasks.length - completed, done: completed };

  for (const button of filters.querySelectorAll('button')) {
    const key = button.dataset.filter;
    button.setAttribute('aria-pressed', String(key === filter));
    button.querySelector('span').textContent = counts[key];
  }

  const visibleTasks = tasks.filter((task) => filter === 'all' || task.done === (filter === 'done'));
  visibleTasks.sort((first, second) => Number(first.done) - Number(second.done)
    || (first.time || '24:00').localeCompare(second.time || '24:00'));

  taskList.replaceChildren(...visibleTasks.map(taskRow));
  const noTasks = visibleTasks.length === 0;
  taskList.hidden = noTasks;
  byId('empty-state').hidden = !noTasks;
  const emptyMessages = { all: '아직 등록한 할 일이 없어요.', open: '남은 할 일이 없어요.', done: '완료한 할 일이 없어요.' };
  byId('empty-message').textContent = emptyMessages[filter];
  byId('task-footer').hidden = !data.tasks.some((task) => task.example);
}

function taskRow(task) {
  const row = byId('task-template').content.firstElementChild.cloneNode(true);
  const check = row.querySelector('.task-check');
  const edit = row.querySelector('.task-edit');
  const time = row.querySelector('.task-time');
  const category = row.querySelector('.category');

  row.classList.toggle('is-done', task.done);
  row.querySelector('.task-title').textContent = task.title;
  time.hidden = !task.time;
  time.dateTime = task.time;
  time.textContent = task.time;
  category.textContent = categories[task.category] ?? categories.personal;
  category.dataset.category = task.category;

  check.id = `check-${task.id}`;
  check.checked = task.done;
  check.setAttribute('aria-label', `${task.title} 완료`);
  check.addEventListener('change', () => {
    changeData((planner) => {
      const current = planner.tasks.find((item) => item.id === task.id);
      if (current) current.done = check.checked;
    });
    render();
    (byId(check.id) ?? filters.querySelector('[aria-pressed="true"]')).focus();
  });

  edit.id = `edit-${task.id}`;
  edit.setAttribute('aria-label', `${task.title} 수정`);
  edit.addEventListener('click', () => openEditor(task));
  return row;
}

function isEcampusTask(task) {
  return task.source === 'ecampus' || /^\[이캠\]/.test(task.title);
}

function renderCalendar() {
  const jumpEl = byId('calendar-jump');
  if (jumpEl) jumpEl.value = selectedDate;

  const calendarTitle = byId('calendar-title');
  const monthLabel = monthFormat.format(calendarMonth);
  if (calendarTitle.textContent !== monthLabel) calendarTitle.textContent = monthLabel;

  const firstDayKey = dateKey(calendarMonth);
  const monthPrefix = firstDayKey.slice(0, 7);
  const focusedDate = selectedDate.startsWith(monthPrefix) ? selectedDate : firstDayKey;
  const nextMonth = offsetMonth(1);
  nextMonth.setDate(0);
  const firstWeekday = calendarMonth.getDay();
  const cells = Math.ceil((firstWeekday + nextMonth.getDate()) / 7) * 7;
  const tasksByDate = new Map();
  for (const task of data.tasks) {
    if (!tasksByDate.has(task.date)) tasksByDate.set(task.date, []);
    tasksByDate.get(task.date).push(task);
  }
  const days = [];

  for (let index = 0; index < cells; index++) {
    const date = offsetDay(firstDayKey, index - firstWeekday);
    if (!validYear(date)) {
      days.push(document.createElement('span'));
      continue;
    }

    const key = dateKey(date);
    loadHolidays(date.getFullYear());
    const dayTasks = tasksByDate.get(key) || [];
    const ecampusTasks = dayTasks.filter(isEcampusTask);
    const hasTasks = dayTasks.length > 0;
    const button = document.createElement('button');
    button.type = 'button';
    button.id = `day-${key}`;
    button.dataset.date = key;
    button.className = 'calendar-day';
    button.classList.toggle('is-outside', date.getMonth() !== calendarMonth.getMonth());
    button.classList.toggle('has-tasks', dayTasks.some(task => !isEcampusTask(task)));
    const number = document.createElement('span');
    number.className = 'calendar-date-number';
    number.textContent = date.getDate();
    button.append(number);
    for (const task of ecampusTasks) {
      const bar = document.createElement('span');
      bar.className = 'ecampus-calendar-bar';
      bar.classList.toggle('is-done', Boolean(task.done));
      bar.textContent = task.title.replace(/^\[이캠\]\s*/, '');
      bar.title = bar.textContent;
      button.append(bar);
    }

    // 공휴일 및 주말 표시
    if (holidays[key] || date.getDay() === 0 || date.getDay() === 6) {
      button.classList.add('is-holiday');

      if (holidays[key]) {
        button.title = holidays[key];
      } else if (date.getDay() === 0) {
        button.title = '일요일';
      } else {
        button.title = '토요일';
      }
    }

    button.tabIndex = key === focusedDate ? 0 : -1;
    button.setAttribute('aria-label', fullDateFormat.format(date) + (hasTasks ? ', 할 일 있음' : '') + (ecampusTasks.length ? ', ' + ecampusTasks.map(task => task.title).join(', ') : ''));
    button.setAttribute('aria-pressed', String(key === selectedDate));
    if (key === today) button.setAttribute('aria-current', 'date');
    days.push(button);
  }

  calendarDays.replaceChildren(...days);
  byId('previous-month').disabled = !validYear(offsetMonth(-1));
  byId('next-month').disabled = !validYear(offsetMonth(1));
}

function offsetMonth(offset) {
  const date = new Date(calendarMonth);
  date.setMonth(date.getMonth() + offset);
  return date;
}

function renderNoteStatus() {
  byId('note-status').textContent = dailyNote.value ? (savedLocally ? '저장됨' : '저장 실패') : '';
}

// 마감 일정: 날짜순 정렬, D-Day 계산, 3일 이내 강조
function renderDeadlines() {
  const list = byId('deadline-list');
  const deadlines = data.tasks
    .filter(task => task.deadline === true && !task.done)
    .sort((a, b) => a.date.localeCompare(b.date)
      || (a.time || '24:00').localeCompare(b.time || '24:00'));

  list.replaceChildren();
  if (deadlines.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'deadline-empty';
    empty.textContent = '등록된 마감 일정이 없습니다.';
    list.appendChild(empty);
    return;
  }

  for (const task of deadlines) {
    // 날짜 문자열은 UTC 기준으로 계산하여 시간대 및 서머타임 영향을 피함
    const diff = Math.round((Date.parse(task.date) - Date.parse(today)) / 86400000);
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'deadline-row';

    const title = document.createElement('span');
    title.className = 'deadline-name';
    title.textContent = task.title;

    const date = document.createElement('span');
    date.className = 'deadline-date';
    date.textContent = task.date;

    const dday = document.createElement('span');
    dday.className = 'deadline-dday';
    dday.textContent = diff === 0 ? 'D-Day' : diff > 0 ? `D-${diff}` : `D+${Math.abs(diff)}`;
    if (diff <= 3) dday.classList.add('deadline-urgent');

    button.append(title, date, dday);
    button.addEventListener('click', () => {
      filter = 'all';
      categoryFilter = 'all';
      byId('category-filter').value = 'all';
      chooseDay(task.date, true);
    });
    li.appendChild(button);
    list.appendChild(li);
  }
}

function render() {
  today = dateKey(new Date());
  renderProgress();
  renderTasks();
  renderCalendar();
  renderDeadlines();
  const note = data.notes[selectedDate] ?? '';
  if (dailyNote.value !== note) dailyNote.value = note;
  renderNoteStatus();
}

function chooseDay(key, focusDay = false) {
  if (key !== selectedDate) filter = 'all';
  selectedDate = key;
  calendarMonth = monthStart(key);
  render();
  if (focusDay) byId(`day-${key}`).focus();
}

function moveMonth(offset) {
  const next = offsetMonth(offset);
  if (!validYear(next)) return;
  calendarMonth = next;
  renderCalendar();
}

function openEditor(task) {
  editingTaskId = task?.id ?? null;
  form.reset();
  titleInput.setCustomValidity('');
  byId('dialog-title').textContent = task ? '할 일 수정' : '할 일 추가';
  byId('delete-task').hidden = !task;
  titleInput.value = task?.title ?? '';
  byId('task-date').value = task?.date ?? selectedDate;
  byId('task-time').value = task?.time ?? '';
  byId('task-category').value = task?.category ?? 'personal';
  byId('task-deadline').checked = task?.deadline === true;
  dialog.showModal();
  titleInput.focus();
}

byId('go-today').addEventListener('click', () => chooseDay(dateKey(new Date())));
byId('previous-month').addEventListener('click', () => moveMonth(-1));
byId('next-month').addEventListener('click', () => moveMonth(1));

calendarDays.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-date]');
  if (button) chooseDay(button.dataset.date, true);
});

calendarDays.addEventListener('keydown', (event) => {
  const offset = dayKeys[event.key];
  if (!offset || !event.target.dataset.date) return;
  event.preventDefault();
  const date = offsetDay(event.target.dataset.date, offset);
  if (validYear(date)) chooseDay(dateKey(date), true);
});

filters.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-filter]');
  if (!button) return;
  filter = button.dataset.filter;
  renderTasks();
});

dailyNote.addEventListener('input', () => {
  changeData((planner) => {
    if (dailyNote.value) planner.notes[selectedDate] = dailyNote.value;
    else delete planner.notes[selectedDate];
  });
  renderNoteStatus();
});

byId('add-task').addEventListener('click', () => openEditor());
byId('close-dialog').addEventListener('click', () => dialog.close());
byId('cancel-dialog').addEventListener('click', () => dialog.close());
titleInput.addEventListener('input', () => titleInput.setCustomValidity(''));

dialog.addEventListener('close', () => {
  (byId(`edit-${editingTaskId}`) ?? byId('add-task')).focus();
  editingTaskId = null;
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = new FormData(form);
  const title = fields.get('title').trim();
  if (!title) {
    titleInput.setCustomValidity('할 일을 입력하세요.');
    titleInput.reportValidity();
    return;
  }

  const details = {
    title,
    date: fields.get('date'),
    time: fields.get('time'),
    category: fields.get('category'),
    deadline: byId('task-deadline').checked,
  };
  changeData((planner) => {
    if (!editingTaskId) {
      planner.tasks.push({ id: crypto.randomUUID(), ...details, done: false });
      return;
    }

    const task = planner.tasks.find((item) => item.id === editingTaskId);
    if (task) Object.assign(task, details, { example: false });
  });

  if (!editingTaskId) filter = 'all';
  dialog.close();
  chooseDay(details.date);
});

byId('delete-task').addEventListener('click', () => {
  if (!editingTaskId || !window.confirm('이 할 일을 삭제할까요?')) return;
  changeData((planner) => {
    planner.tasks = planner.tasks.filter((task) => task.id !== editingTaskId);
  });
  dialog.close();
  render();
});

byId('clear-examples').addEventListener('click', () => {
  changeData((planner) => {
    planner.tasks = planner.tasks.filter((task) => !task.example);
  });
  render();
  byId('add-task').focus();
});

window.addEventListener('storage', (event) => {
  if (!savedLocally || (event.key !== activeStorageKey() && event.key !== null)) return;
  data = readData() ?? { tasks: [], notes: {}, notices: [], messages: [] };
  if (dialog.open && editingTaskId && !data.tasks.some((task) => task.id === editingTaskId)) dialog.close();
  render();
  renderEcampusFeed();
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && today !== dateKey(new Date())) render();
});

// 페이지를 계속 열어 두어도 날짜가 바뀌면 D-Day 갱신
setInterval(() => {
  if (!document.hidden && today !== dateKey(new Date())) render();
}, 60000);

const categoryFilterEl = byId('category-filter');
if (categoryFilterEl) {
  categoryFilterEl.addEventListener('change', (event) => {
    categoryFilter = event.target.value;
    renderTasks();
  });
}
const calendarJumpEl = byId('calendar-jump');
if (calendarJumpEl) {
  calendarJumpEl.addEventListener('change', (event) => {
    if (event.target.value) {
      chooseDay(event.target.value);
    }
  });
}

// e-캠퍼스 연동 모달 제어, 크롤링 API 요청, 공지/쪽지 피드 렌더링 로직
const syncBtn = byId('sync-ecampus');
const ecampusDialog = byId('ecampus-dialog');
const ecampusForm = byId('ecampus-form');
const ecampusStatus = byId('ecampus-status');
const ecampusSubmitBtn = byId('submit-ecampus-sync');
const feedTabs = byId('ecampus-feed-tabs');
const feedList = byId('ecampus-feed-list');
let activeFeedTab = 'notices';

function renderEcampusFeed() {
  if (!feedList || !feedTabs) return;
  const notices = Array.isArray(data.notices) ? data.notices : [];
  const messages = Array.isArray(data.messages) ? data.messages : [];

  if (byId('notice-count')) byId('notice-count').textContent = notices.length;
  if (byId('message-count')) byId('message-count').textContent = messages.length;

  for (const btn of feedTabs.querySelectorAll('button')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.feed === activeFeedTab));
  }

  const items = activeFeedTab === 'notices' ? notices : messages;
  if (items.length === 0) {
    feedList.innerHTML = `<li style="color: var(--muted); font-size: .875rem;">불러온 ${activeFeedTab === 'notices' ? '공지/알림이' : '쪽지가'} 없습니다.</li>`;
    return;
  }

  feedList.replaceChildren(...items.map((item) => {
    const li = document.createElement('li');
    li.style.cssText = 'padding: .55rem .65rem; border: 1px solid var(--line); font-size: .85rem; line-height: 1.4;';

    const title = activeFeedTab === 'notices' ? item.course : item.sender;
    const header = document.createElement('div');
    header.style.cssText = 'display: flex; justify-content: space-between; gap: .5rem; font-weight: 650; margin-bottom: .2rem;';

    const titleEl = item.url ? document.createElement('a') : document.createElement('span');
    titleEl.textContent = title;
    if (item.url) {
      titleEl.href = item.url;
      titleEl.target = '_blank';
      titleEl.rel = 'noopener noreferrer';
      titleEl.style.textDecoration = 'underline';
    }

    const timeEl = document.createElement('span');
    timeEl.textContent = item.time;
    timeEl.style.cssText = 'color: var(--muted); font-weight: 400; font-size: .75rem; white-space: nowrap;';

    const bodyEl = document.createElement('p');
    bodyEl.textContent = item.content;
    bodyEl.style.cssText = 'color: var(--muted); margin: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;';

    header.append(titleEl, timeEl);
    li.append(header, bodyEl);
    return li;
  }));
}

if (feedTabs) {
  feedTabs.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-feed]');
    if (!btn) return;
    activeFeedTab = btn.dataset.feed;
    renderEcampusFeed();
  });
}

if (syncBtn && ecampusDialog && ecampusForm) {
  syncBtn.addEventListener('click', () => {
    ecampusForm.reset();
    ecampusStatus.textContent = '';
    ecampusDialog.showModal();
    byId('ecampus-id').focus();
  });

  if (byId('close-ecampus-dialog')) byId('close-ecampus-dialog').addEventListener('click', () => ecampusDialog.close());
  if (byId('cancel-ecampus-dialog')) byId('cancel-ecampus-dialog').addEventListener('click', () => ecampusDialog.close());

  ecampusForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const studentId = byId('ecampus-id').value.trim();
    const password = byId('ecampus-pw').value;
    if (!studentId || !password) return;

    ecampusSubmitBtn.disabled = true;
    ecampusSubmitBtn.textContent = '불러오는 중...';
    ecampusStatus.textContent = 'e-캠퍼스에서 과제, 공지, 쪽지를 모두 가져오는 중입니다...';

    try {
      const response = await fetch('/api/ecampus/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, password })
      });

      if (!response.ok) {
        ecampusStatus.textContent = await response.text();
        return;
      }

      const result = await response.json();
      changeData((planner) => {
        for (const item of result.tasks) {
          const isDuplicate = planner.tasks.some(
            (t) => t.title === item.title && t.date === item.date
          );
          if (!isDuplicate) {
            planner.tasks.push({
              id: crypto.randomUUID(),
              title: item.title,
              date: item.date,
              time: item.time,
              category: item.category,
              done: false,
              deadline: true,
              source: 'ecampus'
            });
          }
        }
        planner.notices = result.notices || [];
        planner.messages = result.messages || [];
      });

      render();
      renderEcampusFeed();
      ecampusDialog.close();
      alert(result.message);
    } catch {
      ecampusStatus.textContent = '서버와 통신할 수 없습니다.';
    } finally {
      ecampusSubmitBtn.disabled = false;
      ecampusSubmitBtn.textContent = '가져오기';
    }
  });
}

// 다크모드 전환 및 설정 저장
const themeToggle = byId('theme-toggle');

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  if (themeToggle) {
    themeToggle.textContent = theme === 'dark' ? '라이트 모드' : '다크 모드';
  }
  localStorage.setItem('planner-theme', theme);
}

if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const currentTheme = document.documentElement.dataset.theme;
    applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
  });
}

applyTheme(localStorage.getItem('planner-theme') || 'light');

// 계정 로그인 / 로그아웃 연동
window.plannerAuth = {
  async onLogin(user, initialData = null) {
    currentUser = user;
    today = dateKey(new Date());
    selectedDate = today;
    calendarMonth = monthStart(today);
    filter = 'all';
    categoryFilter = 'all';
    if (categoryFilterEl) categoryFilterEl.value = 'all';

    if (initialData) {
      data = {
        tasks: Array.isArray(initialData.tasks) ? initialData.tasks : [],
        notes: initialData.notes && typeof initialData.notes === 'object' ? initialData.notes : {},
        notices: Array.isArray(initialData.notices) ? initialData.notices : [],
        messages: Array.isArray(initialData.messages) ? initialData.messages : [],
      };
      saveData();
      render();
      renderEcampusFeed();
      return;
    }

    try {
      const res = await fetch(`/planner/${encodeURIComponent(user.username)}`);
      if (res.ok) {
        const loaded = await res.json();
        const cached = readData();
        data = {
          tasks: Array.isArray(loaded.tasks) ? loaded.tasks : [],
          notes: loaded.notes && typeof loaded.notes === 'object' ? loaded.notes : {},
          notices: Array.isArray(loaded.notices) ? loaded.notices : (cached?.notices ?? []),
          messages: Array.isArray(loaded.messages) ? loaded.messages : (cached?.messages ?? []),
        };
        saveData();
        render();
        renderEcampusFeed();
        return;
      }
    } catch {
    }
    data = readData() ?? { tasks: [], notes: {}, notices: [], messages: [] };
    render();
    renderEcampusFeed();
  },

  async onBeforeLogout() {
    if (!currentUser) return;
    saveData();
    try {
      await fetch(`/planner/${encodeURIComponent(currentUser.username)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tasks: data.tasks,
          notes: data.notes,
          notices: data.notices || [],
          messages: data.messages || [],
        }),
      });
    } catch {
    }
  },

  onLogout() {
    currentUser = null;
    today = dateKey(new Date());
    selectedDate = today;
    calendarMonth = monthStart(today);
    filter = 'all';
    categoryFilter = 'all';
    if (categoryFilterEl) categoryFilterEl.value = 'all';
    data = { tasks: [], notes: {}, notices: [], messages: [] };
    if (dialog.open) dialog.close();
    render();
    renderEcampusFeed();
  },
};

render();
renderEcampusFeed();
