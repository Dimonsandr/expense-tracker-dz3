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
    win().localStorage.removeItem(win().ExpenseModel.STORAGE_KEY);win().localStorage.removeItem(win().ExpenseModel.BUDGET_KEY);await reload();
    check('Пустое состояние',get('count').textContent==='0'&&!get('empty-state').hidden&&compact(get('total').textContent)==='0,00₸');
    add('1500');add('500','transport');add('200','food');
    check('Добавление трёх расходов и итог 2200',get('count').textContent==='3'&&compact(get('total').textContent)==='2200,00₸');
    check('Хранение целых тиынов',saved().expenses.map(e=>e.amountMinor).join(',')==='150000,50000,20000');
    check('Дата и комментарий сохранены',saved().expenses[0].date==='2026-11-28'&&saved().expenses[0].note==='Учебная запись');
    await reload();
    check('Три расхода и сумма пережили F5',get('count').textContent==='3'&&compact(get('total').textContent)==='2200,00₸');
    for (const value of ['', '0','-20','текст','12,345','5,5','500.00','1e3','1000000000']) {
      add(value);check('Неверная сумма отклонена: '+JSON.stringify(value),get('count').textContent==='3'&&!get('amount-error').hidden&&get('form-error').hidden);
    }
    // specs/008-proverka-vvoda.md, шаг 2: точный текст ошибки под полем «Сумма».
    {
      const texts={'':'Введите сумму.','   ':'Введите сумму.','abc':'Сумма должна быть числом, например 1 500.','1e3':'Сумма должна быть числом, например 1 500.','-500':'Сумма должна быть больше 0.','0':'Сумма должна быть больше 0.','5,5':'Введите сумму в целых тенге, например 5 000.','12,345':'Введите сумму в целых тенге, например 5 000.','99999999999':'Сумма не больше 999 999 999 ₸.'};
      const wrong=Object.entries(texts).filter(([value,text])=>{add(value);return get('amount-error').textContent!==text||get('amount').value!==value||doc().activeElement!==get('amount');}).map(([value])=>JSON.stringify(value));
      check('Точные тексты ошибок суммы под полем, введённое не стёрто'+(wrong.length?' ('+wrong.join(', ')+')':''),wrong.length===0&&get('count').textContent==='3');
      get('note').value='я'.repeat(121);add('abc','food','я'.repeat(121));
      check('Две ошибки сразу: под суммой и под комментарием, курсор в сумме',!get('amount-error').hidden&&!get('note-error').hidden&&doc().activeElement===get('amount'));
      // Шаг 3: maxlength убран — 300 букв не обрезаются молча, а дают ошибку с числом символов.
      add('100','food','а'.repeat(300));
      check('Комментарий 300 букв: ошибка «сейчас 300», запись не добавлена, текст не обрезан',get('note-error').textContent==='Комментарий не длиннее 120 символов, сейчас 300.'&&get('note').value.length===300&&!get('note').hasAttribute('maxlength')&&get('count').textContent==='3'&&doc().activeElement===get('note'));
      // Шаг 4: исправил поле — ошибка под ним пропадает сразу; пока поле неверное — остаётся.
      add('abc','food','а'.repeat(300));
      get('amount').value='ab';get('amount').dispatchEvent(new Event('input',{bubbles:true}));
      const stillWrong=!get('amount-error').hidden;
      get('amount').value='1500';get('amount').dispatchEvent(new Event('input',{bubbles:true}));
      check('Исправленная сумма убирает свою ошибку сразу, ошибка комментария остаётся',stillWrong&&get('amount-error').hidden&&get('amount').getAttribute('aria-invalid')===null&&!get('note-error').hidden);
      get('note').value='Учебная запись';get('note').dispatchEvent(new Event('input',{bubbles:true}));
      check('Исправленный комментарий убирает свою ошибку',get('note-error').hidden&&get('count').textContent==='3');
      // Шаг 5: правило сверх восьми вводов — дата не позже сегодняшнего дня.
      {
        const d=new Date();d.setDate(d.getDate()+3);
        const future=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
        get('amount').value='100';get('category').value='food';get('date').value=future;get('note').value='Будущее';get('expense-form').requestSubmit();
        check('Дата в будущем отклонена текстом под датой',get('date-error').textContent==='Дата не может быть позже сегодняшнего дня.'&&get('count').textContent==='3'&&doc().activeElement===get('date')&&get('date').value===future);
        get('date').value=win().ExpenseModel.localToday();get('date').dispatchEvent(new Event('change',{bubbles:true}));
        check('Сегодняшняя дата убирает ошибку даты',get('date-error').hidden);
      }
    }
    add('10');add('20');
    check('Целые тенге складываются точно',compact(get('total').textContent)==='2230,00₸'&&saved().expenses.slice(-1)[0].amountMinor===2000);
    const html='<img src=x onerror=alert(1)>';
    add('1','other',html);
    check('Комментарий с HTML остаётся текстом',Array.from(doc().querySelectorAll('.expense-note')).some(el=>el.textContent===html)&&!doc().querySelector('.expense-note img'));
    const model=win().ExpenseModel;
    check('Проверка календарных дат',model.validDate('2024-02-29')&&!model.validDate('2026-02-29')&&!model.validDate('2026-04-31'));
    // Бюджет по категориям: модель (specs/004-category-budget.md, шаг 1)
    {
      const e=(id,amountMinor,date,category='food')=>({id,amountMinor,category,date,note:''});
      const dec=[e('b1',150050,'2026-12-06'),e('b2',20000,'2026-12-06'),e('b3',30000,'2026-12-06','transport')];
      const spent=list=>model.monthCategoryTotals(list,'2026-12').food;
      const s1=model.budgetStatus(spent(dec),200000);
      check('Бюджет, пример 1: 1700,50 из 2000,00 — близко к лимиту',s1.spentMinor===170050&&s1.state==='near'&&s1.remainingMinor===29950&&s1.percent===85&&compact(model.formatMoney(s1.remainingMinor))==='299,50₸');
      const over=[...dec,e('b4',50000,'2026-12-06')];
      const s2=model.budgetStatus(spent(over),200000);
      check('Бюджет, пример 2: перерасход на 200,50',s2.state==='over'&&s2.overMinor===20050&&s2.remainingMinor===0);
      check('Бюджет, пример 3: трата прошлого месяца не входит в бюджет',spent([...over,e('b5',100000,'2026-11-15')])===220050&&model.sumMinor([...over,e('b5',100000,'2026-11-15')])===model.sumMinor(over)+100000);
      const s8=model.budgetStatus(200000,200000);
      check('Бюджет, пример 8: ровно на лимите — близко, без перерасхода',s8.state==='near'&&s8.remainingMinor===0&&s8.overMinor===0);
      check('Бюджет: до 80 % — обычное состояние, без лимита — none',model.budgetStatus(159999,200000).state==='ok'&&model.budgetStatus(160000,200000).state==='near'&&model.budgetStatus(5000,undefined).state==='none');
      for (const value of ['', '0','-5','абв','12,345']) {
        let field=null;try{model.parseLimit(value);}catch(error){field=error.field;}
        check('Бюджет, пример 6: неверный лимит отклонён: '+JSON.stringify(value),field==='budget-amount');
      }
      check('Бюджет: лимит 1 000 = 1000,00, а 1 000,5 отклонён',model.parseLimit('1 000')===100000&&model.limitError('1 000,5')==='Введите лимит в целых тенге, например 5 000.');
      const limits={food:200000,transport:50000};
      check('Бюджет: лимиты сохраняются и восстанавливаются',JSON.stringify(model.restoreBudgets(model.serializeBudgets(limits)))===JSON.stringify(limits)&&JSON.stringify(model.restoreBudgets(null))==='{}');
      const broken=['мусор','{"version":2,"limits":{}}','{"version":1,"limits":{"cars":100}}','{"version":1,"limits":{"food":-1}}','{"version":1,"limits":{"food":10.5}}','{"version":1,"limits":[]}'];
      check('Бюджет: повреждённые лимиты не принимаются',broken.every(text=>{try{model.restoreBudgets(text);return false;}catch{return true;}}));
      check('Бюджет: название месяца',model.formatMonth('2026-12')==='декабрь 2026'&&/^\d{4}-\d{2}$/.test(model.currentMonth()));
    }
    // Бюджет по категориям: форма лимита (шаг 2)
    {
      const savedLimits=()=>JSON.parse(win().localStorage.getItem(model.BUDGET_KEY)||'null');
      const setLimit=(category,amount)=>{get('budget-category').value=category;get('budget-category').dispatchEvent(new Event('change'));get('budget-amount').value=amount;get('budget-form').requestSubmit();};
      check('Бюджет: без лимита — «Лимит не задан», убрать нельзя',get('budget-current').textContent==='Лимит не задан'&&get('remove-budget').disabled);
      setLimit('food','2000');
      check('Бюджет: лимит Еда 2000 сохранён в тиынах',savedLimits()?.limits?.food===200000&&compact(get('budget-current').textContent)==='Сейчас:2000,00₸вмесяц'&&get('budget-status').textContent.includes('сохранён')&&!get('remove-budget').disabled);
      for (const value of ['', '0','-5','абв','12,345']) {
        setLimit('food',value);
        check('Бюджет: форма отклоняет лимит '+JSON.stringify(value),savedLimits().limits.food===200000&&!get('budget-error').hidden&&get('budget-amount').getAttribute('aria-invalid')==='true'&&doc().activeElement===get('budget-amount'));
      }
      // Находка 1 из specs/009-proverka.md: тексты про лимит и снятие ошибки при исправлении.
      setLimit('food','');const emptyText=get('budget-error').textContent;
      setLimit('food','abc');const nanText=get('budget-error').textContent;
      get('budget-amount').value='2500';get('budget-amount').dispatchEvent(new Event('input',{bubbles:true}));
      check('Лимит: свои тексты ошибок и ошибка пропадает при исправлении',emptyText==='Введите лимит.'&&nanText==='Лимит должен быть числом, например 1 500.'&&get('budget-error').hidden);
      setLimit('transport','1 000');
      check('Бюджет: ошибка очищается, лимит 1 000 = 1000,00',get('budget-error').hidden&&get('budget-amount').getAttribute('aria-invalid')===null&&savedLimits().limits.transport===100000);
      await reload();
      get('budget-category').value='food';get('budget-category').dispatchEvent(new Event('change'));
      check('Бюджет: лимиты пережили F5',compact(get('budget-current').textContent)==='Сейчас:2000,00₸вмесяц'&&savedLimits().limits.transport===100000);
      get('budget-category').value='transport';get('budget-category').dispatchEvent(new Event('change'));
      get('remove-budget').click();
      check('Бюджет: «Убрать лимит» удаляет только выбранный',get('budget-current').textContent==='Лимит не задан'&&!('transport' in savedLimits().limits)&&savedLimits().limits.food===200000&&doc().activeElement===get('budget-amount'));
      const proto=win().Storage.prototype;const orig=Object.getOwnPropertyDescriptor(proto,'setItem');
      Object.defineProperty(proto,'setItem',{...orig,value(){throw new Error('Имитация запрета хранения');}});
      setLimit('home','300');
      check('Бюджет: сбой записи лимита — предупреждение без ложного успеха',!('home' in savedLimits().limits)&&!get('budget-warning').hidden&&get('budget-status').textContent===''&&get('budget-current').textContent==='Лимит не задан');
      Object.defineProperty(proto,'setItem',orig);
      win().localStorage.setItem(model.BUDGET_KEY,'повреждённые лимиты');await reload();
      check('Бюджет: повреждённые лимиты не перезаписаны, форма заблокирована',win().localStorage.getItem(model.BUDGET_KEY)==='повреждённые лимиты'&&!get('budget-warning').hidden&&get('save-budget').disabled&&!get('add-expense').disabled);
      win().localStorage.removeItem(model.BUDGET_KEY);await reload();
    }
    // Бюджет по категориям: отображение в блоке «По категориям» (шаг 3)
    {
      const keepExpenses=win().localStorage.getItem(model.STORAGE_KEY);
      const today=model.localToday();const month=model.currentMonth();
      const [y,m]=month.split('-').map(Number);const prev=m===1?`${y-1}-12-15`:`${y}-${String(m-1).padStart(2,'0')}-15`;
      const e=(id,amountMinor,date,category='food')=>({id,amountMinor,category,date,note:''});
      win().localStorage.setItem(model.STORAGE_KEY,model.serialize([e('d1',150050,today),e('d2',20000,today),e('d3',30000,today,'transport'),e('d4',100000,prev)]));
      win().localStorage.setItem(model.BUDGET_KEY,model.serializeBudgets({food:200000}));
      await reload();
      const food=()=>get('budget-food');const bar=()=>food().querySelector('[role="progressbar"]');
      check('Бюджет: подпись текущего месяца',get('budget-month').textContent.includes(model.formatMonth(month)));
      check('Бюджет, пример 1 на экране: 1700,50 из 2000,00, близко, осталось 299,50',food().dataset.budgetState==='near'&&compact(food().querySelector('.budget-spent').textContent)==='1700,50₸из2000,00₸'&&compact(food().querySelector('.budget-note').textContent)==='Близкоклимиту·осталось299,50₸');
      check('Бюджет: полоска доступна диктору (85 %)',bar().getAttribute('aria-valuenow')==='85'&&bar().getAttribute('aria-label').includes('Еда')&&bar().getAttribute('aria-valuetext').includes('Близко к лимиту')&&bar().querySelector('.budget-fill').style.width==='85%');
      check('Бюджет, пример 3 на экране: трата прошлого месяца только в итоге за всё время',compact(get('category-food').textContent)==='2700,50₸'&&compact(food().querySelector('.budget-spent').textContent).startsWith('1700,50₸'));
      check('Бюджет: без лимита — «Лимит не задан» и нет полоски',get('budget-transport').textContent==='Лимит не задан'&&!get('budget-transport').querySelector('[role="progressbar"]'));
      win().localStorage.setItem(model.BUDGET_KEY,model.serializeBudgets({food:150000}));await reload();
      check('Бюджет: перерасход на экране текстом и полной полоской',food().dataset.budgetState==='over'&&compact(food().querySelector('.budget-note').textContent)==='Перерасходна200,50₸'&&bar().getAttribute('aria-valuenow')==='100'&&bar().querySelector('.budget-fill').style.width==='100%');
      get('budget-category').value='transport';get('budget-category').dispatchEvent(new Event('change'));get('budget-amount').value='1000';get('budget-form').requestSubmit();
      check('Бюджет: сохранённый в форме лимит сразу виден в категориях',get('budget-transport').dataset.budgetState==='ok'&&compact(get('budget-transport').textContent).startsWith('300,00₸из1000,00₸')&&compact(get('budget-transport').querySelector('.budget-note').textContent)==='осталось700,00₸');
      await reload();
      check('Бюджет: строки бюджета пережили F5',food().dataset.budgetState==='over'&&get('budget-transport').dataset.budgetState==='ok');
      get('budget-category').value='transport';get('budget-category').dispatchEvent(new Event('change'));get('remove-budget').click();
      check('Бюджет: после «Убрать лимит» строка возвращается к «Лимит не задан»',get('budget-transport').textContent==='Лимит не задан');
      win().localStorage.setItem(model.STORAGE_KEY,keepExpenses);win().localStorage.removeItem(model.BUDGET_KEY);await reload();
    }
    // Бюджет по категориям: связь с добавлением и удалением расходов (шаг 4)
    {
      const keepExpenses=win().localStorage.getItem(model.STORAGE_KEY);
      const today=model.localToday();const [y,m]=model.currentMonth().split('-').map(Number);
      const prev=m===1?`${y-1}-12-15`:`${y}-${String(m-1).padStart(2,'0')}-15`;
      const addOn=(amount,date,category='food')=>{get('amount').value=amount;get('category').value=category;get('date').value=date;get('note').value='Бюджет';get('expense-form').requestSubmit();};
      const food=()=>get('budget-food');const spentText=()=>compact(food().querySelector('.budget-spent')?.textContent||'');
      win().localStorage.removeItem(model.STORAGE_KEY);win().localStorage.setItem(model.BUDGET_KEY,model.serializeBudgets({food:200000}));await reload();
      addOn('1500',today);addOn('200',today);
      check('Бюджет: добавление трат сразу пересчитывает бюджет',spentText()==='1700,00₸из2000,00₸'&&food().dataset.budgetState==='near');
      addOn('500',today);
      check('Бюджет, пример 2 через форму: перерасход на 200',food().dataset.budgetState==='over'&&compact(food().querySelector('.budget-note').textContent)==='Перерасходна200,00₸');
      addOn('1000',prev);
      check('Бюджет, пример 3 через форму: трата прошлого месяца не меняет бюджет',spentText()==='2200,00₸из2000,00₸'&&compact(get('category-food').textContent)==='3200,00₸'&&get('count').textContent==='4');
      const row500=[...doc().querySelectorAll('.expense-row')].find(row=>compact(row.querySelector('.expense-amount').textContent)==='500,00₸');
      row500.querySelector('.delete-expense').click();
      check('Бюджет, пример 4: удаление траты возвращает 1700 и «близко»',spentText()==='1700,00₸из2000,00₸'&&food().dataset.budgetState==='near'&&get('count').textContent==='3');
      await reload();
      check('Бюджет, пример 7: после F5 бюджет тот же',spentText()==='1700,00₸из2000,00₸'&&food().dataset.budgetState==='near'&&compact(food().querySelector('.budget-note').textContent)==='Близкоклимиту·осталось300,00₸');
      win().localStorage.setItem(model.BUDGET_KEY,'повреждённые лимиты');await reload();
      addOn('100',today);
      check('Бюджет: при повреждённых лимитах расходы добавляются',get('count').textContent==='4'&&get('budget-food').textContent==='Лимиты недоступны');
      doc().querySelector('.delete-expense').click();
      check('Бюджет: при повреждённых лимитах расходы удаляются, лимиты не перезаписаны',get('count').textContent==='3'&&win().localStorage.getItem(model.BUDGET_KEY)==='повреждённые лимиты');
      win().localStorage.setItem(model.STORAGE_KEY,keepExpenses);win().localStorage.removeItem(model.BUDGET_KEY);await reload();
    }
    get('amount').value='100';get('date').value='';get('expense-form').requestSubmit();
    check('Ошибка даты выделяет дату, а не сумму',get('date').getAttribute('aria-invalid')==='true'&&get('amount').getAttribute('aria-invalid')!=='true'&&doc().activeElement===get('date'));
    get('date').value='2026-11-28';get('note').value='я'.repeat(121);get('expense-form').requestSubmit();
    check('Ошибка комментария выделяет комментарий',get('note').getAttribute('aria-invalid')==='true'&&get('date').getAttribute('aria-invalid')===null&&doc().activeElement===get('note'));
    get('note').value='Учебная запись';get('category').value='';get('expense-form').requestSubmit();
    check('Ошибка категории выделяет категорию',get('category').getAttribute('aria-invalid')==='true'&&get('note').getAttribute('aria-invalid')===null&&doc().activeElement===get('category'));
    const baseline=saved().expenses.slice(0,3);
    win().localStorage.setItem(model.STORAGE_KEY,model.serialize(baseline));await reload();
    if(stage!=='add') {
      check('Итоги категорий 1700,00 и 500,00',compact(get('category-food').textContent)==='1700,00₸'&&compact(get('category-transport').textContent)==='500,00₸');
      check('Все категории присутствуют',doc().querySelectorAll('[data-category-total]').length===5&&compact(get('category-home').textContent)==='0,00₸');
      await reload();check('Категории пересчитались после F5',compact(get('category-food').textContent)==='1700,00₸');
    }
    if(stage==='all') {
      const transport=doc().querySelectorAll('.expense-row')[1];
      transport.querySelector('button').focus();
      transport.querySelector('button').click();
      check('Удаление транспорта пересчитало всё',get('count').textContent==='2'&&compact(get('total').textContent)==='1700,00₸'&&compact(get('category-transport').textContent)==='0,00₸');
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
    // Находка 1 из specs/005-proverka.md: на 600–820 пикселях монетка давала прокрутку, а проверялась только ширина 390.
    {
      // Находка 1 из specs/007-proverka.md: ширины ДЗ 5 (375, 768) и размер нажимаемых элементов.
      const wide=[],small=[];
      for (const width of [320,375,600,700,768,820,1024,1280]) {
        const probe=document.createElement('iframe');
        probe.style.cssText=`position:absolute;left:-10000px;top:0;width:${width}px;height:700px;border:0`;
        probe.src='../index.html';
        const loaded=new Promise(resolve=>probe.addEventListener('load',resolve,{once:true}));
        document.body.append(probe);await loaded;
        const pdoc=probe.contentDocument;
        // Tailwind собирает стили после загрузки: ждём его <style>, если строка подключена и сеть есть.
        if(pdoc.querySelector('script[src*="tailwindcss"]'))for(let i=0;i<40&&!Array.from(pdoc.querySelectorAll('style')).some(s=>s.textContent.includes('tailwindcss'));i++)await new Promise(r=>setTimeout(r,100));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const root=pdoc.documentElement;
        if(root.scrollWidth>root.clientWidth)wide.push(width+': +'+(root.scrollWidth-root.clientWidth)+'px');
        for(const el of pdoc.querySelectorAll('button,input,select')){
          const r=el.getBoundingClientRect();if(!r.width)continue;
          if(r.height<44||(el.classList.contains('delete-expense')&&r.width<44))small.push(width+': '+(el.id||el.className)+' '+Math.round(r.width)+'×'+Math.round(r.height));
        }
        probe.remove();
      }
      check('Нет горизонтальной прокрутки на 320, 375, 600, 700, 768, 820, 1024 и 1280'+(wide.length?' ('+wide.join(', ')+')':''),wide.length===0);
      check('Кнопки и поля не меньше 44 px, × 44×44 на всех ширинах'+(small.length?' ('+[...new Set(small)].slice(0,4).join(', ')+')':''),small.length===0&&doc().querySelector('.delete-expense'));
    }
    check('Подписи всех полей',Array.from(doc().querySelectorAll('input,select')).every(el=>doc().querySelector('label[for="'+el.id+'"]')));
    output.className='pass';document.title='QA PASSED';output.textContent=JSON.stringify({stage,pass:true,checks:results.length,results},null,2);
  } catch(error) {
    output.className='fail';document.title='QA FAILED';output.textContent=JSON.stringify({stage,pass:false,error:error.message,results},null,2);
  }
})();
