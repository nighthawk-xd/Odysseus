(() => {
  const dialog = document.getElementById('form-feedback');
  const rules = window.formRules;
  if (!rules || !dialog?.showModal) return;
  const copy = dialog.querySelector('p');
  const close = dialog.querySelector('button');
  let target;
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (target?.isConnected) target.focus();
    target = null;
  });

  function explain(form, control, message) {
    if (dialog.open) return;
    target = control && control.type !== 'hidden' ? control : form.querySelector('button[type=submit]');
    copy.textContent = message;
    dialog.showModal();
    form.dispatchEvent(new Event('form-rejected'));
  }

  function context(form) {
    const url = new URL(form.action);
    if (url.origin !== location.origin) return {};
    const path = url.pathname.toLowerCase().replace(/\/$/, '');
    return {path,kind:rules.formKind((form.getAttribute('method') || 'get').toUpperCase(),path)};
  }

  document.addEventListener('invalid', event => {
    const control = event.target;
    if (!control.form) return;
    const {kind} = context(control.form);
    if (!kind) return;
    event.preventDefault();
    const specific = ['comment','rating','confirmPassword'].includes(control.name);
    explain(control.form,control,specific ? rules.message(kind,control.name) : control.validationMessage);
  },true);

  document.addEventListener('submit', event => {
    const form = event.target;
    const {kind,path} = context(form);
    if (!kind || event.defaultPrevented) return;
    const data = new FormData(form);
    const fields = Object.create(null);
    for (const key of new Set(data.keys())) {
      const values = data.getAll(key).map(v=>v.replace(/\r?\n/g,'\r\n'));
      fields[key] = values.length === 1 ? values[0] : values;
    }
    const field = rules.invalidField(kind,fields,path);
    if (!field) return;
    event.preventDefault();
    const name = field === 'price range' ? 'maxPrice' : field;
    const control = Array.from(form.elements).find(el=>el.name === name && !el.disabled);
    explain(form,control,rules.message(kind,field));
  },true);
})();
