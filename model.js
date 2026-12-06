'use strict';

globalThis.ExpenseModel = (() => {
  const STORAGE_KEY = 'expense-tracker-dz3/v1';
  const MAX_AMOUNT_MINOR = 99999999999;
  const MAX_ENTRIES = 5000;
  const CATEGORIES = Object.freeze({food:'Еда', transport:'Транспорт', home:'Дом', health:'Здоровье', other:'Другое'});
  function inputError(message, field) {
    const error = new Error(message);
    error.field = field;
    return error;
  }

  function parseAmount(value) {
    const text = String(value).trim().replace(/[ \u00a0\u202f]/g, '');
    if (!/^(?:0|[1-9]\d{0,8})(?:[.,]\d{1,2})?$/.test(text)) {
      throw inputError('Введите положительную сумму с точкой или запятой и не более чем двумя знаками после неё.', 'amount');
    }
    const [whole, fraction = ''] = text.replace(',', '.').split('.');
    const amountMinor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > MAX_AMOUNT_MINOR) {
      throw inputError('Сумма должна быть от 0,01 до 999 999 999,99 ₸.', 'amount');
    }
    return amountMinor;
  }

  function localToday() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day, 12);
    return year >= 1970 && year <= 2100 && date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  function validateExpense(entry) {
    if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || !/^[\w-]{1,80}$/.test(entry.id)) throw new Error('Неверный идентификатор записи.');
    if (!Number.isSafeInteger(entry.amountMinor) || entry.amountMinor <= 0 || entry.amountMinor > MAX_AMOUNT_MINOR) throw inputError('Неверная сохранённая сумма.', 'amount');
    if (!Object.hasOwn(CATEGORIES, entry.category)) throw inputError('Выберите категорию из списка.', 'category');
    if (!validDate(entry.date)) throw inputError('Укажите существующую дату от 1970 до 2100 года.', 'date');
    if (typeof entry.note !== 'string' || entry.note.length > 120) throw inputError('Комментарий должен быть не длиннее 120 символов.', 'note');
    return {id:entry.id, amountMinor:entry.amountMinor, category:entry.category, date:entry.date, note:entry.note};
  }

  function createExpense(input, id) {
    return validateExpense({id, amountMinor:parseAmount(input.amount), category:input.category, date:input.date, note:String(input.note || '').trim()});
  }

  function restore(text) {
    if (text === null) return [];
    const saved = JSON.parse(text);
    if (!saved || saved.version !== 1 || !Array.isArray(saved.expenses) || saved.expenses.length > MAX_ENTRIES) throw new Error('Неизвестный формат сохранённых данных.');
    const expenses = saved.expenses.map(validateExpense);
    if (new Set(expenses.map(entry => entry.id)).size !== expenses.length) throw new Error('Повторяющиеся идентификаторы записей.');
    return expenses;
  }

  const serialize = expenses => JSON.stringify({version:1, expenses});
  const sumMinor = expenses => expenses.reduce((sum, entry) => sum + entry.amountMinor, 0);
  function categoryTotals(expenses) {
    const totals = Object.fromEntries(Object.keys(CATEGORIES).map(key => [key, 0]));
    for (const entry of expenses) totals[entry.category] += entry.amountMinor;
    return totals;
  }
  const formatMoney = amountMinor => new Intl.NumberFormat('ru-RU', {minimumFractionDigits:2, maximumFractionDigits:2}).format(amountMinor / 100) + ' ₸';
  const formatDate = iso => iso.split('-').reverse().join('.');

  // ----- Бюджет по категориям (specs/004-category-budget.md) -----
  const BUDGET_KEY = 'expense-tracker-dz3/budgets-v1';
  const MONTH_NAMES = ['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];

  // Лимит проверяется теми же правилами, что и сумма расхода; ошибка относится к полю лимита.
  function parseLimit(value) {
    try {
      return parseAmount(value);
    } catch (error) {
      throw inputError(error.message, 'budget-amount');
    }
  }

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

  function restoreBudgets(text) {
    if (text === null) return {};
    const saved = JSON.parse(text);
    if (!saved || saved.version !== 1) throw new Error('Неизвестный формат сохранённых лимитов.');
    return validateLimits(saved.limits);
  }

  const serializeBudgets = limits => JSON.stringify({version:1, limits:validateLimits(limits)});

  // Месяц — строка YYYY-MM по местному времени браузера.
  const currentMonth = () => localToday().slice(0, 7);
  const formatMonth = month => {
    const [year, mon] = month.split('-').map(Number);
    return MONTH_NAMES[mon - 1] + ' ' + year;
  };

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

  return Object.freeze({STORAGE_KEY, MAX_ENTRIES, CATEGORIES, parseAmount, localToday, validDate, validateExpense, createExpense, restore, serialize, sumMinor, categoryTotals, formatMoney, formatDate,
    BUDGET_KEY, parseLimit, restoreBudgets, serializeBudgets, currentMonth, formatMonth, monthCategoryTotals, budgetStatus});
})();
