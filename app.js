'use strict';

const $ = selector => document.querySelector(selector);
const field = $('#task');
const form = $('form');
const tabs = [...document.querySelectorAll('nav button')];
const filters = tabs.map(button => button.value);
const plural = new Intl.PluralRules('ru');
const motion = {duration: 170, easing: 'cubic-bezier(0.2, 0, 0, 1)'};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// Storage
const prefix = 'my_day_list_v1:';
function warn() {
  $('#notice').textContent = 'Не удалось сохранить данные. Изменения могут пропасть после перезагрузки.';
}
function read(key, valid, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(prefix + key));
    if (valid(value)) return value;
  } catch { warn(); }
  return fallback;
}
function save(key, value) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(value));
  } catch { warn(); }
}
function validTasks(list) {
  return Array.isArray(list) && list.every(t => t && typeof t.id === 'string' &&
    t.id.trim() && typeof t.text === 'string' && t.text.trim() &&
    typeof t.completed === 'boolean' && Number.isFinite(t.createdAt)) &&
    new Set(list.map(t => t.id)).size === list.length;
}

// State
const state = {
  tasks: read('tasks', validTasks, []),
  filter: read('filter', f => filters.includes(f), 'all'),
  open: read('open', v => typeof v === 'boolean', true)
};
function setView(filter, open = state.open) {
  state.filter = filter;
  state.open = open;
  save('filter', filter);
  save('open', open);
}
function commit() {
  save('tasks', state.tasks);
  render();
}

// Rendering
function updateDate() {
  const now = new Date();
  const date = now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  $('time').textContent = date[0].toUpperCase() + date.slice(1);
  $('time').dateTime = now.toLocaleDateString('sv-SE');
}
function count(n, done) {
  const forms = done
    ? {one: 'завершённая задача', few: 'завершённые задачи', many: 'завершённых задач'}
    : {one: 'активная задача', few: 'активные задачи', many: 'активных задач'};
  return n + ' ' + forms[plural.select(n)];
}
const rows = new Map();
function rowFor(task) {
  if (!rows.has(task.id)) {
    const row = $('#row').content.firstElementChild.cloneNode(true);
    row.querySelector('.text').textContent = task.text;
    const box = row.querySelector('input');
    const remove = row.querySelector('button');
    remove.setAttribute('aria-label', 'Удалить задачу «' + task.text + '»');
    box.onkeydown = event => {
      if (event.key === 'Enter' && !event.repeat) box.click();
    };
    box.onchange = () => {
      task.completed = box.checked;
      if (task.completed && state.filter === 'all') setView('all', true);
      commit();
      enter(row);
      if (box.getClientRects().length) box.focus();
      else selectedTab().focus();
    };
    remove.onclick = () => {
      const next = row.nextElementSibling || row.previousElementSibling;
      state.tasks = state.tasks.filter(t => t !== task);
      rows.delete(task.id);
      exit(row);
      row.remove();
      commit();
      (next?.querySelector('button') || field).focus();
    };
    rows.set(task.id, row);
  }
  const row = rows.get(task.id);
  row.querySelector('input').checked = task.completed;
  return row;
}
function selectedTab() {
  return tabs.find(tab => tab.value === state.filter);
}
function render() {
  const done = state.tasks.filter(t => t.completed);
  const active = state.tasks.filter(t => !t.completed);
  const showDone = state.filter !== 'active' && done.length > 0;
  for (const tab of tabs) tab.setAttribute('aria-pressed', tab === selectedTab());
  $('#counts').textContent = count(active.length, false) + ' · ' + count(done.length, true);
  $('#active').hidden = state.filter === 'done' || !active.length;
  $('#group').hidden = !showDone;
  $('#done').hidden = !state.open;
  $('#toggle').setAttribute('aria-expanded', state.open);
  $('#total').textContent = '(' + done.length + ')';
  $('#actions').hidden = !done.length;
  $('#toggle').hidden = !showDone;
  $('#clear').hidden = !done.length;
  $('#active').replaceChildren(...active.map(rowFor));
  $('#done').replaceChildren(...done.map(rowFor));
  const emptyDone = state.filter === 'done' && !done.length;
  $('#empty').hidden = state.filter === 'done' ? !emptyDone : !!active.length;
  $('#empty h2').textContent = emptyDone ? 'Нет завершённых задач' :
    done.length ? 'Все задачи выполнены' : 'Задач пока нет';
  $('#hint').textContent = emptyDone && active.length
    ? 'Отметьте выполненную задачу в списке «Активные».'
    : 'Введите задачу в поле выше и нажмите Enter.';
}
function enter(row) {
  if (!reduced.matches && row?.animate) {
    row.animate([{opacity: 0.45, transform: 'translateY(-4px)'}, {opacity: 1, transform: 'none'}], motion);
  }
}
function exit(row) {
  if (reduced.matches || !row.animate || !row.getClientRects().length) return;
  const {left, top, width} = row.getBoundingClientRect();
  if (top > innerHeight || top + row.offsetHeight < 0) return;
  const ghost = row.cloneNode(true);
  ghost.inert = true;
  ghost.classList.add('ghost');
  Object.assign(ghost.style, {left: left + 'px', top: top + 'px', width: width + 'px'});
  document.body.append(ghost);
  const animation = ghost.animate([{opacity: .7}, {opacity: 0, transform: 'translateX(6px)'}], motion);
  animation.onfinish = animation.oncancel = () => ghost.remove();
}

// Events
form.onsubmit = event => {
  event.preventDefault();
  const text = field.value.trim();
  field.focus();
  if (!text) {
    field.setAttribute('aria-invalid', 'true');
    $('#error').hidden = false;
    return;
  }
  field.value = '';
  const id = crypto.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2);
  if (state.filter === 'done') setView('all');
  state.tasks.unshift({id, text, completed: false, createdAt: Date.now()});
  commit();
  enter(rows.get(id));
};
field.oninput = () => {
  field.removeAttribute('aria-invalid');
  $('#error').hidden = true;
};
for (const tab of tabs) tab.onclick = () => {
  setView(tab.value, tab.value === 'done' || state.open);
  render();
};
$('#toggle').onclick = () => {
  setView(state.filter, !state.open);
  render();
};
$('#clear').onclick = () => {
  for (const task of state.tasks) if (task.completed) {
    exit(rows.get(task.id));
    rows.delete(task.id);
  }
  state.tasks = state.tasks.filter(t => !t.completed);
  commit();
  selectedTab().focus();
};
updateDate();
setInterval(updateDate, 30000);
document.addEventListener('visibilitychange', updateDate);
render();
