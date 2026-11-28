'use strict';
(async () => {
  const results = [];
  const frame = document.getElementById('app');
  const output = document.getElementById('results');
  const stage = new URLSearchParams(location.search).get('stage') || 'all';
  const waitLoad = () => new Promise(resolve => frame.addEventListener('load', resolve, {once:true}));
  if (!frame.contentDocument?.getElementById('expense-form') || frame.contentDocument.readyState !== 'complete') await waitLoad();
  const win = () => frame.contentWindow;
  const doc = () => frame.contentDocument;
  const get = id => doc().getElementById(id);
  const check = (name, condition) => {results.push({name,pass:Boolean(condition)}); if (!condition) throw new Error(name);};
  const compact = text => text.replace(/\s/g,'');
  async function reload() {const loaded=waitLoad();win().location.reload();await loaded;}
  function add(amount, category='food', note='Учебная запись') {
    get('amount').value = amount;get('category').value = category;get('date').value = '2026-11-28';get('note').value = note;
    get('expense-form').requestSubmit();
  }
  function saved() {return JSON.parse(win().localStorage.getItem(win().ExpenseModel.STORAGE_KEY));}
  try {
    win().localStorage.removeItem(win().ExpenseModel.STORAGE_KEY);await reload();
    check('Пустое состояние',get('count').textContent==='0'&&!get('empty-state').hidden&&compact(get('total').textContent)==='0,00₸');
    add('1500,50');add('500.00','transport');add('200','food');
    check('Добавление трёх расходов и итог 2200,50',get('count').textContent==='3'&&compact(get('total').textContent)==='2200,50₸');
    check('Хранение целых тиынов',saved().expenses.map(e=>e.amountMinor).join(',')==='150050,50000,20000');
    check('Дата и комментарий сохранены',saved().expenses[0].date==='2026-11-28'&&saved().expenses[0].note==='Учебная запись');
    await reload();
    check('Три расхода и сумма пережили F5',get('count').textContent==='3'&&compact(get('total').textContent)==='2200,50₸');
    for (const value of ['', '0','-20','текст','12,345','1e3','1000000000']) {
      add(value);check('Неверная сумма отклонена: '+JSON.stringify(value),get('count').textContent==='3'&&!get('form-error').hidden);
    }
    add('0,10');add('0.20');
    check('Точное сложение десятичных сумм',compact(get('total').textContent)==='2200,80₸');
    const html='<img src=x onerror=alert(1)>';
    add('1','other',html);
    check('Комментарий с HTML остаётся текстом',Array.from(doc().querySelectorAll('.expense-note')).some(el=>el.textContent===html)&&!doc().querySelector('.expense-note img'));
    const model=win().ExpenseModel;
    check('Проверка календарных дат',model.validDate('2024-02-29')&&!model.validDate('2026-02-29')&&!model.validDate('2026-04-31'));
    get('amount').value='100';get('date').value='';get('expense-form').requestSubmit();
    check('Ошибка даты выделяет дату, а не сумму',get('date').getAttribute('aria-invalid')==='true'&&get('amount').getAttribute('aria-invalid')!=='true'&&doc().activeElement===get('date'));
    get('date').value='2026-11-28';get('note').value='я'.repeat(121);get('expense-form').requestSubmit();
    check('Ошибка комментария выделяет комментарий',get('note').getAttribute('aria-invalid')==='true'&&get('date').getAttribute('aria-invalid')===null&&doc().activeElement===get('note'));
    get('note').value='Учебная запись';get('category').value='';get('expense-form').requestSubmit();
    check('Ошибка категории выделяет категорию',get('category').getAttribute('aria-invalid')==='true'&&get('note').getAttribute('aria-invalid')===null&&doc().activeElement===get('category'));
    const baseline=saved().expenses.slice(0,3);
    win().localStorage.setItem(model.STORAGE_KEY,model.serialize(baseline));await reload();
    if(stage!=='add') {
      check('Итоги категорий 1700,50 и 500,00',compact(get('category-food').textContent)==='1700,50₸'&&compact(get('category-transport').textContent)==='500,00₸');
      check('Все категории присутствуют',doc().querySelectorAll('[data-category-total]').length===5&&compact(get('category-home').textContent)==='0,00₸');
      await reload();check('Категории пересчитались после F5',compact(get('category-food').textContent)==='1700,50₸');
    }
    if(stage==='all') {
      const transport=doc().querySelectorAll('.expense-row')[1];
      transport.querySelector('button').focus();
      transport.querySelector('button').click();
      check('Удаление транспорта пересчитало всё',get('count').textContent==='2'&&compact(get('total').textContent)==='1700,50₸'&&compact(get('category-transport').textContent)==='0,00₸');
      check('Фокус сохранён после удаления',doc().activeElement.classList.contains('delete-expense'));
      await reload();check('Удаление сохранено после F5',get('count').textContent==='2'&&saved().expenses.every(e=>e.category!=='transport'));
      for(const button of [...doc().querySelectorAll('.delete-expense')])button.click();
      check('Удаление последней записи возвращает пустое состояние',get('count').textContent==='0'&&!get('empty-state').hidden&&compact(get('total').textContent)==='0,00₸');
      check('Фокус пустого списка возвращён к сумме',doc().activeElement===get('amount'));
      await reload();check('Пустой список сохранён после F5',get('count').textContent==='0');
      add('100','food','Первая одинаковая');add('100','food','Вторая одинаковая');
      doc().querySelector('.delete-expense').click();
      check('Одинаковые траты удаляются по ID',saved().expenses.length===1&&saved().expenses[0].note==='Первая одинаковая');
    }
    const storagePrototype=win().Storage.prototype;
    const original=Object.getOwnPropertyDescriptor(storagePrototype,'setItem');
    const beforeCount=get('count').textContent;
    Object.defineProperty(storagePrototype,'setItem',{...original,value(){throw new Error('Имитация запрета хранения');}});
    add('100');
    check('Сбой записи не создаёт ложный успех',get('count').textContent===beforeCount&&!get('storage-warning').hidden&&get('status').textContent==='');
    if(stage==='all') {
      doc().querySelector('.delete-expense').click();
      check('Сбой удаления оставляет запись на месте',get('count').textContent===beforeCount&&!get('storage-warning').hidden&&get('status').textContent==='');
    }
    Object.defineProperty(storagePrototype,'setItem',original);
    win().localStorage.setItem(model.STORAGE_KEY,'повреждённые данные');await reload();
    check('Повреждённые данные не перезаписаны',win().localStorage.getItem(model.STORAGE_KEY)==='повреждённые данные'&&get('add-expense').disabled&&!get('storage-warning').hidden);
    win().localStorage.setItem(model.STORAGE_KEY,model.serialize(baseline));await reload();
    check('Ширина 390 без горизонтальной прокрутки',doc().documentElement.scrollWidth<=win().innerWidth);
    check('Подписи всех полей',Array.from(doc().querySelectorAll('input,select')).every(el=>doc().querySelector('label[for="'+el.id+'"]')));
    output.className='pass';document.title='QA PASSED';output.textContent=JSON.stringify({stage,pass:true,checks:results.length,results},null,2);
  } catch(error) {
    output.className='fail';document.title='QA FAILED';output.textContent=JSON.stringify({stage,pass:false,error:error.message,results},null,2);
  }
})();
