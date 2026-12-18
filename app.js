'use strict';

(() => {
  const M = ExpenseModel;
  const $ = id => document.getElementById(id);
  let expenses = [];
  let storageReadable = true;
  try {
    expenses = M.restore(localStorage.getItem(M.STORAGE_KEY));
  } catch {
    storageReadable = false;
    $('storage-warning').hidden = false;
    $('storage-warning').textContent = 'Не удалось прочитать сохранённые расходы. Данные не перезаписаны. Откройте приложение в обычном режиме браузера; если сохранение повреждено, сначала сохраните его копию перед очисткой данных сайта.';
    $('add-expense').disabled = true;
  }

  // Сохраняет новый список расходов в localStorage; при сбое показывает предупреждение и возвращает false.
  function persist(nextExpenses) {
    if (!storageReadable) return false;
    try {
      localStorage.setItem(M.STORAGE_KEY, M.serialize(nextExpenses));
      expenses = nextExpenses;
      $('storage-warning').hidden = true;
      return true;
    } catch {
      $('storage-warning').hidden = false;
      $('storage-warning').textContent = 'Изменение не сохранено: браузер не разрешил запись или хранилище заполнено. Список не изменён. Проверьте настройки хранения данных.';
      $('status').textContent = '';
      return false;
    }
  }

  // Строка бюджета категории: «потрачено из лимита», полоска и состояние (specs/004-category-budget.md, шаг 3)
  const BUDGET_TEXT = {ok:'В пределах лимита', near:'Близко к лимиту', over:'Перерасход'};
  function renderBudget(category, label, spentMinor) {
    const box = document.createElement('dd');
    box.className = 'category-budget';
    box.id = 'budget-' + category;
    const status = M.budgetStatus(spentMinor, limits[category]);
    box.dataset.budgetState = status.state;
    if (status.state === 'none') {
      const none = document.createElement('span');
      none.className = 'budget-none';
      // Если сохранённые лимиты не прочитались, не делаем вид, что их нет.
      none.textContent = budgetsReadable ? 'Лимит не задан' : 'Лимиты недоступны';
      box.append(none);
      return box;
    }
    const spent = document.createElement('span');
    spent.className = 'budget-spent';
    spent.textContent = M.formatMoney(status.spentMinor) + ' из ' + M.formatMoney(status.limitMinor);
    const note = document.createElement('span');
    note.className = 'budget-note';
    note.textContent = status.state === 'over'
      ? 'Перерасход на ' + M.formatMoney(status.overMinor)
      : (status.state === 'near' ? 'Близко к лимиту · ' : '') + 'осталось ' + M.formatMoney(status.remainingMinor);
    const bar = document.createElement('div');
    bar.className = 'budget-bar';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', 'Бюджет «' + label + '» за месяц');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.setAttribute('aria-valuenow', String(Math.min(status.percent, 100)));
    bar.setAttribute('aria-valuetext', spent.textContent + ', ' + status.percent + ' %. ' + BUDGET_TEXT[status.state] + '. ' + note.textContent.replace(/^Близко к лимиту · /, '') + '.');
    const fill = document.createElement('span');
    fill.className = 'budget-fill';
    fill.style.width = Math.min(status.percent, 100) + '%';
    bar.append(fill);
    box.append(spent, bar, note);
    return box;
  }

  // Перерисовывает итоги, категории с бюджетом и журнал расходов из сохранённых данных.
  function render() {
    $('expenses').replaceChildren();
    $('total').textContent = M.formatMoney(M.sumMinor(expenses));
    $('count').textContent = String(expenses.length);
    $('empty-state').hidden = expenses.length > 0;
    const totals = M.categoryTotals(expenses);
    const month = M.currentMonth();
    const monthTotals = M.monthCategoryTotals(expenses, month);
    $('budget-month').textContent = 'Бюджет на ' + M.formatMonth(month) + ': считаются только траты этого месяца.';
    $('category-totals').replaceChildren();
    for (const [category, label] of Object.entries(M.CATEGORIES)) {
      const item = document.createElement('div');
      const name = document.createElement('dt');
      name.textContent = label;
      const value = document.createElement('dd');
      value.id = 'category-' + category;
      value.dataset.categoryTotal = category;
      value.textContent = M.formatMoney(totals[category]);
      item.append(name, value, renderBudget(category, label, monthTotals[category]));
      $('category-totals').append(item);
    }
    for (const entry of [...expenses].reverse()) {
      const li = document.createElement('li');
      li.className = 'expense-row';
      li.dataset.id = entry.id;
      const icon = document.createElement('span');
      icon.className = 'category-icon category-' + entry.category;
      icon.textContent = M.CATEGORIES[entry.category].slice(0,1);
      icon.setAttribute('aria-hidden', 'true');
      const details = document.createElement('div');
      details.className = 'expense-details';
      const title = document.createElement('strong');
      title.textContent = M.CATEGORIES[entry.category];
      const date = document.createElement('time');
      date.dateTime = entry.date;
      date.textContent = M.formatDate(entry.date);
      details.append(title, date);
      if (entry.note) {
        const note = document.createElement('p');
        note.className = 'expense-note';
        note.textContent = entry.note;
        details.append(note);
      }
      const amount = document.createElement('strong');
      amount.className = 'expense-amount';
      amount.textContent = M.formatMoney(entry.amountMinor);
      li.append(icon, details, amount);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'delete-expense';
      remove.textContent = '×';
      remove.title = 'Удалить расход';
      remove.setAttribute('aria-label', 'Удалить: ' + M.CATEGORIES[entry.category] + ', ' + M.formatMoney(entry.amountMinor) + ', ' + M.formatDate(entry.date));
      remove.disabled = !storageReadable;
      remove.addEventListener('click', () => {
        const index = [...document.querySelectorAll('.delete-expense')].indexOf(remove);
        if (!persist(expenses.filter(item => item.id !== entry.id))) return;
        render();
        celebrateChange();
        const buttons = [...document.querySelectorAll('.delete-expense')];
        (buttons[Math.min(Math.max(0,index), buttons.length - 1)] || $('amount')).focus();
        $('status').textContent = 'Расход удалён. Новый список сохранён в этом браузере.';
      });
      li.append(remove);
      $('expenses').append(li);
    }
  }

  // Небольшие анимации-отклики (только внешний вид; при «уменьшить движение» их гасит CSS).
  function replayClass(element, className) {
    if (!element) return;
    element.classList.remove(className);
    void element.offsetWidth;
    element.classList.add(className);
  }
  // Запускает анимации итога и счётчика, а при добавлении — ещё монетку и конфетти.
  function celebrateChange({added = false} = {}) {
    replayClass($('total'), 'is-bumped');
    replayClass($('count'), 'is-bumped');
    if (added) {
      replayClass(document.querySelector('.coin-stage'), 'is-happy');
      $('expenses').firstElementChild?.classList.add('is-new');
      confetti($('add-expense'));
    }
  }
  const CONFETTI_COLORS = ['#3d5afe', '#7c4dff', '#ff4f8b', '#ff8a50', '#ffc233', '#1fc59a', '#2fa8ff'];
  // Выпускает конфетти из кнопки, если система не просит уменьшить движение.
  function confetti(origin) {
    if (!origin || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = origin.getBoundingClientRect();
    for (let i = 0; i < 28; i++) {
      const piece = document.createElement('span');
      piece.className = 'confetti-piece';
      piece.setAttribute('aria-hidden', 'true');
      piece.style.left = box.left + box.width / 2 + 'px';
      piece.style.top = box.top + 'px';
      piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      piece.style.setProperty('--dx', Math.round((Math.random() - .5) * 360) + 'px');
      piece.style.setProperty('--dy', Math.round(-120 - Math.random() * 200) + 'px');
      piece.style.setProperty('--rot', Math.round((Math.random() - .5) * 720) + 'deg');
      piece.style.animationDelay = Math.round(Math.random() * 120) + 'ms';
      document.body.append(piece);
      piece.addEventListener('animationend', () => piece.remove(), {once: true});
    }
  }

  // ----- Проверка ввода формы «Новый расход» (specs/008-proverka-vvoda.md) -----
  const EXPENSE_FIELDS = ['amount', 'category', 'date', 'note'];

  // Убирает ошибку под одним полем и отметку aria-invalid.
  function clearFieldError(field) {
    $(field + '-error').textContent = '';
    $(field + '-error').hidden = true;
    $(field).removeAttribute('aria-invalid');
  }

  // Показывает текст ошибки под полем и отмечает поле как неверное.
  function showFieldError(field, message) {
    $(field + '-error').textContent = message;
    $(field + '-error').hidden = false;
    $(field).setAttribute('aria-invalid', 'true');
  }

  // Перед новой проверкой убирает все прошлые ошибки формы.
  function clearExpenseErrors() {
    $('form-error').hidden = true;
    for (const field of EXPENSE_FIELDS) clearFieldError(field);
  }

  // Проверяет одно поле формы своим правилом: возвращает текст ошибки или пустую строку.
  function fieldError(field) {
    const value = $(field).value;
    if (field === 'amount') {
      return M.amountError(value);
    } else if (field === 'category') {
      if (!Object.hasOwn(M.CATEGORIES, value)) {
        return 'Выберите категорию из списка.';
      }
      return '';
    } else if (field === 'date') {
      if (!M.validDate(value)) {
        return 'Укажите существующую дату от 1970 до 2100 года.';
      } else if (value > M.localToday()) {
        return 'Дата не может быть позже сегодняшнего дня.';
      }
      return '';
    } else if (field === 'note') {
      const noteLength = value.trim().length;
      if (noteLength > 120) {
        return 'Комментарий не длиннее 120 символов, сейчас ' + noteLength + '.';
      }
      return '';
    }
    return '';
  }

  // Проверяет все поля формы сразу и возвращает список ошибок: [поле, текст].
  function expenseFormErrors() {
    const errors = [];
    for (const field of EXPENSE_FIELDS) {
      const message = fieldError(field);
      if (message !== '') errors.push([field, message]);
    }
    return errors;
  }

  // Исправил поле — ошибка под ним пропадает сразу, без повторного нажатия «Добавить расход».
  function recheckFieldOnEdit(field) {
    if ($(field + '-error').hidden) return;
    if (fieldError(field) === '') clearFieldError(field);
  }
  for (const field of EXPENSE_FIELDS) {
    $(field).addEventListener('input', () => recheckFieldOnEdit(field));
    $(field).addEventListener('change', () => recheckFieldOnEdit(field));
  }

  $('date').value = M.localToday();
  $('expense-form').addEventListener('submit', event => {
    event.preventDefault();
    clearExpenseErrors();
    const errors = expenseFormErrors();
    if (errors.length > 0) {
      for (const [field, message] of errors) showFieldError(field, message);
      $(errors[0][0]).focus();
      return;
    }
    try {
      if (expenses.length >= M.MAX_ENTRIES) throw new Error('Достигнут предел: 5 000 записей.');
      const id = globalThis.crypto?.randomUUID?.() || 'expense-' + Date.now() + '-' + Math.random().toString(36).slice(2);
      const entry = M.createExpense({amount:$('amount').value, category:$('category').value, date:$('date').value, note:$('note').value}, id);
      if (!persist([...expenses, entry])) return;
      render();
      celebrateChange({added: true});
      $('amount').value = '';
      $('note').value = '';
      $('amount').focus();
      $('status').textContent = 'Расход добавлен и сохранён в этом браузере.';
    } catch (error) {
      if (EXPENSE_FIELDS.includes(error.field)) {
        showFieldError(error.field, error.message);
        $(error.field).focus();
      } else {
        $('form-error').textContent = error.message;
        $('form-error').hidden = false;
      }
    }
  });

  // ----- Бюджет по категориям: форма лимита (specs/004-category-budget.md, шаг 2) -----
  let limits = {};
  let budgetsReadable = true;
  try {
    limits = M.restoreBudgets(localStorage.getItem(M.BUDGET_KEY));
  } catch {
    budgetsReadable = false;
    $('budget-warning').hidden = false;
    $('budget-warning').textContent = 'Не удалось прочитать сохранённые лимиты бюджета. Они не перезаписаны. Расходы при этом работают как обычно.';
    $('save-budget').disabled = true;
  }

  // Сохраняет лимиты отдельно от расходов; при сбое показывает предупреждение и возвращает false.
  function persistBudgets(nextLimits) {
    if (!budgetsReadable) return false;
    try {
      localStorage.setItem(M.BUDGET_KEY, M.serializeBudgets(nextLimits));
      limits = nextLimits;
      $('budget-warning').hidden = true;
      return true;
    } catch {
      $('budget-warning').hidden = false;
      $('budget-warning').textContent = 'Лимит не сохранён: браузер не разрешил запись или хранилище заполнено. Прежние лимиты не изменены.';
      $('budget-status').textContent = '';
      return false;
    }
  }

  // Показывает текущий лимит выбранной категории и включает или выключает «Убрать лимит».
  function renderBudgetForm() {
    const limit = limits[$('budget-category').value];
    $('budget-current').textContent = limit ? 'Сейчас: ' + M.formatMoney(limit) + ' в месяц' : 'Лимит не задан';
    $('remove-budget').disabled = !budgetsReadable || !limit;
  }

  // Убирает ошибку под полем лимита и отметки aria-invalid в форме бюджета.
  function clearBudgetErrors() {
    $('budget-error').hidden = true;
    for (const id of ['budget-category', 'budget-amount']) $(id).removeAttribute('aria-invalid');
  }

  // Исправил лимит — ошибка под полем пропадает сразу, как в форме расхода.
  $('budget-amount').addEventListener('input', () => {
    if ($('budget-error').hidden) return;
    if (M.limitError($('budget-amount').value) === '') clearBudgetErrors();
  });

  $('budget-category').addEventListener('change', () => {
    clearBudgetErrors();
    $('budget-status').textContent = '';
    renderBudgetForm();
  });

  $('budget-form').addEventListener('submit', event => {
    event.preventDefault();
    clearBudgetErrors();
    const category = $('budget-category').value;
    try {
      if (!Object.hasOwn(M.CATEGORIES, category)) {
        const error = new Error('Выберите категорию из списка.');
        error.field = 'budget-category';
        throw error;
      }
      const amountMinor = M.parseLimit($('budget-amount').value);
      if (!persistBudgets({...limits, [category]: amountMinor})) return;
      $('budget-amount').value = '';
      render();
      renderBudgetForm();
      $('budget-status').textContent = 'Лимит «' + M.CATEGORIES[category] + '» ' + M.formatMoney(amountMinor) + ' в месяц сохранён в этом браузере.';
    } catch (error) {
      $('budget-error').textContent = error.message;
      $('budget-error').hidden = false;
      const field = ['budget-category', 'budget-amount'].includes(error.field) ? error.field : 'budget-amount';
      $(field).setAttribute('aria-invalid', 'true');
      $(field).focus();
    }
  });

  $('remove-budget').addEventListener('click', () => {
    clearBudgetErrors();
    const category = $('budget-category').value;
    if (!Object.hasOwn(limits, category)) return;
    const nextLimits = {...limits};
    delete nextLimits[category];
    if (!persistBudgets(nextLimits)) return;
    render();
    renderBudgetForm();
    $('budget-amount').focus();
    $('budget-status').textContent = 'Лимит «' + M.CATEGORIES[category] + '» убран.';
  });

  render();
  renderBudgetForm();
})();
