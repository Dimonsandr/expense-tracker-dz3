'use strict';

globalThis.ExpenseModel = (() => {
  const STORAGE_KEY = 'expense-tracker-dz3/v1';
  const MAX_AMOUNT_MINOR = 99999999999;
  const MAX_ENTRIES = 5000;
  // Наибольшая сумма, которую можно ввести в форму: 999 999 999 ₸ в целых тенге.
  const MAX_INPUT_TENGE = 999999999;
  const CATEGORIES = Object.freeze({food:'Еда', transport:'Транспорт', home:'Дом', health:'Здоровье', other:'Другое'});
  // Создаёт ошибку ввода с именем поля, под которым её показать.
  function inputError(message, field) {
    const error = new Error(message);
    error.field = field;
    return error;
  }

  // Приводит сумму к виду «1500.50»: убирает пробелы по краям и между разрядами, запятую меняет на точку.
  function normalizeAmount(value) {
    return String(value).trim().replace(/[ \u00a0\u202f]/g, '').replace(',', '.');
  }

  // Проверяет сумму по правилам specs/008-proverka-vvoda.md (только целые тенге): возвращает текст ошибки или пустую строку.
  function amountError(value) {
    const text = normalizeAmount(value);
    const number = Number(text);
    if (text === '') {
      return 'Введите сумму.';
    } else if (!/^-?\d+(\.\d+)?$/.test(text) || Number.isNaN(number)) {
      return 'Сумма должна быть числом, например 1 500.';
    } else if (number <= 0) {
      return 'Сумма должна быть больше 0.';
    } else if (text.includes('.')) {
      return 'Введите сумму в целых тенге, например 5 000.';
    } else if (number > MAX_INPUT_TENGE) {
      return 'Сумма не больше 999 999 999 ₸.';
    }
    return '';
  }

  // Переводит проверенную сумму в целых тенге в тиыны для хранения; неверную отклоняет ошибкой поля «Сумма».
  function parseAmount(value) {
    const message = amountError(value);
    if (message !== '') throw inputError(message, 'amount');
    return Number(normalizeAmount(value)) * 100;
  }

  // Возвращает сегодняшнюю дату YYYY-MM-DD по местному времени браузера.
  function localToday() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  // Проверяет, что строка YYYY-MM-DD — существующая дата от 1970 до 2100 года.
  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day, 12);
    return year >= 1970 && year <= 2100 && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  // Проверяет запись расхода целиком и возвращает её чистую копию; неверную отклоняет ошибкой поля.
  function validateExpense(entry) {
    if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || !/^[\w-]{1,80}$/.test(entry.id)) throw new Error('Неверный идентификатор записи.');
    if (!Number.isSafeInteger(entry.amountMinor) || entry.amountMinor <= 0 || entry.amountMinor > MAX_AMOUNT_MINOR) throw inputError('Неверная сохранённая сумма.', 'amount');
    if (!Object.hasOwn(CATEGORIES, entry.category)) throw inputError('Выберите категорию из списка.', 'category');
    if (!validDate(entry.date)) throw inputError('Укажите существующую дату от 1970 до 2100 года.', 'date');
    if (typeof entry.note !== 'string' || entry.note.length > 120) throw inputError('Комментарий должен быть не длиннее 120 символов.', 'note');
    return {id:entry.id, amountMinor:entry.amountMinor, category:entry.category, date:entry.date, note:entry.note};
  }

  // Собирает новую запись расхода из значений формы.
  function createExpense(input, id) {
    return validateExpense({id, amountMinor:parseAmount(input.amount), category:input.category, date:input.date, note:String(input.note || '').trim()});
  }

  // Читает сохранённые расходы из текста localStorage; повреждённые данные отклоняет.
  function restore(text) {
    if (text === null) return [];
    const saved = JSON.parse(text);
    if (!saved || saved.version !== 1 || !Array.isArray(saved.expenses) || saved.expenses.length > MAX_ENTRIES) throw new Error('Неизвестный формат сохранённых данных.');
    const expenses = saved.expenses.map(validateExpense);
    if (new Set(expenses.map(entry => entry.id)).size !== expenses.length) throw new Error('Повторяющиеся идентификаторы записей.');
    return expenses;
  }

  // Превращает список расходов в текст для localStorage.
  const serialize = expenses => JSON.stringify({version:1, expenses});
  // Складывает суммы всех расходов в тиынах.
  const sumMinor = expenses => expenses.reduce((sum, entry) => sum + entry.amountMinor, 0);
  // Считает сумму расходов по каждой из пяти категорий.
  function categoryTotals(expenses) {
    const totals = Object.fromEntries(Object.keys(CATEGORIES).map(key => [key, 0]));
    for (const entry of expenses) totals[entry.category] += entry.amountMinor;
    return totals;
  }
  // Показывает тиыны как «1 500,50 ₸».
  const formatMoney = amountMinor => new Intl.NumberFormat('ru-RU', {minimumFractionDigits:2, maximumFractionDigits:2}).format(amountMinor / 100) + ' ₸';
  // Показывает дату YYYY-MM-DD как DD.MM.YYYY.
  const formatDate = iso => iso.split('-').reverse().join('.');

  // ----- Бюджет по категориям (specs/004-category-budget.md) -----
  const BUDGET_KEY = 'expense-tracker-dz3/budgets-v1';
  const MONTH_NAMES = ['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];

  // Проверяет лимит теми же правилами, что и сумму, но говорит «лимит»: возвращает текст ошибки или пустую строку.
  function limitError(value) {
    const message = amountError(value);
    if (message === 'Введите сумму.') {
      return 'Введите лимит.';
    } else if (message === 'Введите сумму в целых тенге, например 5 000.') {
      return 'Введите лимит в целых тенге, например 5 000.';
    } else {
      return message.replace('Сумма должна', 'Лимит должен').replace('Сумма', 'Лимит');
    }
  }

  // Лимит проверяется теми же правилами, что и сумма расхода; ошибка относится к полю лимита.
  function parseLimit(value) {
    const message = limitError(value);
    if (message !== '') throw inputError(message, 'budget-amount');
    return parseAmount(value);
  }

  // Проверяет объект лимитов: известные категории и целые тиыны больше нуля.
  function validateLimits(limits) {
    if (!limits || typeof limits !== 'object' || Array.isArray(limits)) throw new Error('Неверный формат лимитов.');
    const clean = {};
    for (const [category, amountMinor] of Object.entries(limits)) {
      if (!Object.hasOwn(CATEGORIES, category)) throw new Error('Неизвестная категория лимита.');
      if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > MAX_AMOUNT_MINOR) throw new Error('Неверная сумма лимита.');
      clean[category] = amountMinor;
    }
    return clean;
  }

  // Читает сохранённые лимиты из текста localStorage; повреждённые отклоняет.
  function restoreBudgets(text) {
    if (text === null) return {};
    const saved = JSON.parse(text);
    if (!saved || saved.version !== 1) throw new Error('Неизвестный формат сохранённых лимитов.');
    return validateLimits(saved.limits);
  }

  // Превращает проверенные лимиты в текст для localStorage.
  const serializeBudgets = limits => JSON.stringify({version:1, limits:validateLimits(limits)});

  // Месяц — строка YYYY-MM по местному времени браузера.
  const currentMonth = () => localToday().slice(0, 7);
  // Показывает месяц YYYY-MM как «декабрь 2026».
  const formatMonth = month => {
    const [year, mon] = month.split('-').map(Number);
    return MONTH_NAMES[mon - 1] + ' ' + year;
  };

  // Считает суммы по категориям только за указанный месяц.
  function monthCategoryTotals(expenses, month) {
    return categoryTotals(expenses.filter(entry => entry.date.slice(0, 7) === month));
  }

  // Состояние бюджета: none — лимита нет; ok — до 80 %; near — от 80 % до 100 % включительно; over — больше лимита.
  function budgetStatus(spentMinor, limitMinor) {
    if (!limitMinor) return {state:'none', spentMinor, limitMinor:null, percent:null, remainingMinor:null, overMinor:0};
    const percent = Math.floor(spentMinor * 100 / limitMinor);
    let state = 'ok';
    if (spentMinor > limitMinor) state = 'over';
    else if (spentMinor * 5 >= limitMinor * 4) state = 'near';
    return {
      state, spentMinor, limitMinor, percent,
      remainingMinor: Math.max(0, limitMinor - spentMinor),
      overMinor: Math.max(0, spentMinor - limitMinor),
    };
  }

  return Object.freeze({STORAGE_KEY, MAX_ENTRIES, CATEGORIES, amountError, parseAmount, localToday, validDate, validateExpense, createExpense, restore, serialize, sumMinor, categoryTotals, formatMoney, formatDate,
    BUDGET_KEY, limitError, parseLimit, restoreBudgets, serializeBudgets, currentMonth, formatMonth, monthCategoryTotals, budgetStatus});
})();
