const get = id => document.getElementById(id);
const oldSections = {
  '#workflow':'setup.html#loopback', '#capabilities':'#overview',
  '#install':'setup.html', '#notifications':'setup.html#notifications', '#demos':'#overview',
  '#compare-workbench':'compare.html#compare-workbench', '#monitor':'simulator.html#monitor',
  '#semantics':'about.html#semantics', '#limitations':'about.html#limitations'
};
if (document.body.dataset.page === 'index' && Object.hasOwn(oldSections, location.hash)) {
  location.replace(oldSections[location.hash]);
}
for (const button of document.querySelectorAll('.copy')) {
  button.addEventListener('click', async () => {
    const code = button.parentElement.querySelector('code');
    const status = button.nextElementSibling;
    try {
      await navigator.clipboard.writeText(code.textContent);
      status.textContent = 'دستورها کپی شدند.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'دستورها انتخاب شدند. آن‌ها را با میان‌بر کپی کنید.';
    }
  });
}
if (get('compare')) {
  const fields = [get('before'), get('after')];
  const status = get('comparison-status');
  const difference = get('difference');
  function report(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
    difference.hidden = true;
    get('removed').textContent = '';
    get('added').textContent = '';
  }
  for (const field of fields) field.addEventListener('input', () => report('متن ویرایش شد. برای دیدن نتیجه، مقایسه را اجرا کنید.'));
  get('sample').onclick = () => {
    fields[0].value = 'راهنمای نصب برای رایانه آماده است.';
    fields[1].value = 'راهنمای نصب برای رایانه و سرور آماده است.';
    report('نمونه ساختگی آمادهٔ مقایسه است.');
  };
  get('clear').onclick = () => {
    fields.forEach(field => {field.value = '';});
    report('ورودی‌ها و نتیجه پاک شدند.');
    fields[0].focus();
  };
  get('compare').onclick = () => {
    const raw = fields.map(field => field.value);
    if (raw.some(value => value.length > 20000)) return report('متن بیش از حد مجاز است. آن را کوتاه کنید.', true);
    const normalized = raw.map(value => value.replace(/\s+/gu, ' ').trim());
    if (normalized.some(value => !value)) return report('هر دو ورودی باید متن داشته باشند.', true);
    if (normalized[0] === normalized[1]) return report(raw[0] === raw[1] ? 'تغییری دیده نشد.' : 'پس از یکدست‌سازی فاصله‌ها، تغییری دیده نشد.');
    const segmenter = new Intl.Segmenter('fa', {granularity:'grapheme'});
    const [left,right] = normalized.map(value => Array.from(segmenter.segment(value), item => item.segment));
    let start = 0;
    let end = 0;
    const min = Math.min(left.length,right.length);
    while (start < min && left[start] === right[start]) start++;
    while (end < min - start && left[left.length - 1 - end] === right[right.length - 1 - end]) end++;
    const preview = parts => parts.length > 500 ? parts.slice(0,500).join('') + '…' : parts.join('') || 'این بخش خالی است.';
    report('یک بخش متفاوت پیدا شد. نمایش هر بخش تا ۵۰۰ خوشهٔ نوشتاری محدود است.');
    get('removed').textContent = preview(left.slice(start, left.length-end));
    get('added').textContent = preview(right.slice(start, right.length-end));
    difference.hidden = false;
  };
  function clearPrivateInputs() {
    fields.forEach(field => {field.value = '';});
    report('ورودی‌ها و نتیجه پاک شدند.');
  }
  window.addEventListener('pagehide', clearPrivateInputs);
  window.addEventListener('pageshow', event => {
    const navigation = performance.getEntriesByType('navigation')[0];
    if (event.persisted || navigation?.type === 'back_forward' || navigation?.type === 'reload') {
      clearPrivateInputs();
      setTimeout(clearPrivateInputs, 0);
    }
  });
}
if (get('run')) {
  const run = get('run');
  const status = get('cycle-state');
  const events = get('events');
  const stages = [
    ['مشاهدهٔ پایه ثبت شد','مشاهدهٔ پایه ثبت شد',['برای هر دو هدف اثرانگشت پایه ثبت شد. اعلانی ارسال نشد.']],
    ['بدون تغییر','دریافت ناموفق',['برای اطلاعیه‌ها تلاش مجدد انجام شد. پس از پایان بودجه، اثرانگشت قبلی حفظ شد.']],
    ['تغییر ثبت شد','دریافت بازیابی شد',['برای راهنما، اعلان آزمایشی پیش از ثبت اثرانگشت جدید پذیرفته شد.','صفحه اطلاعیه‌ها پس از خطای قبلی دوباره خوانده شد.']],
    ['ارسال اعلان ناموفق','بدون تغییر',['تغییر راهنما دیده شد. ارسال اعلان شکست خورد و اثرانگشت قبلی حفظ شد.']],
    ['ارسال مجدد موفق','بدون تغییر',['تلاش بعدی برای اعلان راهنما موفق بود. اثرانگشت تازه ثبت شد.']]
  ];
  let step = 0;
  let timer;
  function render(a,b,items) {
    get('targets').replaceChildren(...['صفحه راهنما','صفحه اطلاعیه‌ها'].map((name,index) => {
      const target = document.createElement('div');
      target.className = 'target';
      target.dataset.tone = ((index === 0 && step === 4) || (index === 1 && step === 2)) ? 'error' : step ? 'success' : 'neutral';
      const title = document.createElement('h3');
      title.textContent = name;
      const state = document.createElement('p');
      state.textContent = index ? b : a;
      target.append(title,state);
      return target;
    }));
    events.replaceChildren(...items.map(item => {
      const row = document.createElement('li');
      row.textContent = item;
      return row;
    }));
  }
  function reset() {
    clearTimeout(timer);
    step = 0;
    get('stage-number').textContent = 'مرحله ۰ از ۵';
    run.disabled = false;
    status.textContent = 'آماده‌اید اولین مشاهده را ببینید.';
    render('در انتظار مشاهده','در انتظار مشاهده',['هنوز رویدادی ثبت نشده است.']);
  }
  run.onclick = () => {
    run.disabled = true;
    status.textContent = step === 1 ? 'شبیه‌سازی تلاش مجدد برای دریافت…' : 'در حال اجرای مرحلهٔ آزمایشی…';
    timer = setTimeout(() => {
      render(...stages[step++]);
      get('stage-number').textContent = `مرحله ${new Intl.NumberFormat('fa').format(step)} از ۵`;
      status.textContent = step === stages.length ? 'تمرین کامل شد. برای اجرای دوباره، بازنشانی کنید.' : 'نتیجهٔ مرحلهٔ آزمایشی آماده است.';
      run.disabled = step === stages.length;
    }, 350);
  };
  get('reset').onclick = reset;
  window.addEventListener('pagehide', reset);
  reset();
}
