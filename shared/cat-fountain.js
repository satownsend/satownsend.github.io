(function(){
  const DEFAULT_DAYS = 14;
  const tab = 'cat_fountain';
  const DAY = 86400000;

  function dateNumber(value){
    if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
    const number = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(number) && new Date(number).toISOString().slice(0,10) === value ? number : NaN;
  }

  function validInterval(value){
    return Number.isInteger(value) && value >= 1 && value <= 365;
  }

  function schedule(rows, today){
    const dates = new Set();
    let days = DEFAULT_DAYS, configured = false;
    for(const row of rows){
      if(row.kind === 'interval' && validInterval(Number(row.value))){
        days = Number(row.value);
        configured = true;
      } else if(row.kind === 'change' && Number.isFinite(dateNumber(row.value)) && row.value <= today){
        dates.add(row.value);
      }
    }
    const changes = [...dates].sort().reverse();
    if(!changes.length) return {changes,days,configured,due:null,remaining:null};
    const due = dateNumber(changes[0]) + days * DAY;
    return {changes,days,configured,due:new Date(due).toISOString().slice(0,10),remaining:(due-dateNumber(today))/DAY};
  }

  if(typeof module === 'object' && module.exports){
    module.exports = {schedule};
    return;
  }

  const status = $('#cat-fountain-status');
  const saveStatus = $('#cat-fountain-save-status');
  const logForm = $('#cat-fountain-log');
  const intervalForm = $('#cat-fountain-interval');
  const editor = $('#cat-fountain-editor');
  const dateField = logForm.elements.date;
  const intervalField = intervalForm.elements.days;
  const dateLabel = new Intl.DateTimeFormat('en-US',{dateStyle:'medium',timeZone:'UTC'});
  const pretty = date => dateLabel.format(dateNumber(date));
  let rows = [], saving = false;

  function render(){
    const current = schedule(rows,ymdLocal(new Date()));
    const interval = current.days + (current.days === 1 ? ' day' : ' days') + (current.configured ? '' : ' (starting interval)');
    intervalField.value = current.days;
    const overview = $('#cat-overview-fountain');
    if(current.due){
      const count = Math.abs(current.remaining);
      const amount = count + (count === 1 ? ' day' : ' days');
      const until = current.remaining === 0 ? 'due today' : current.remaining < 0 ? amount + ' overdue' : 'in ' + amount;
      status.textContent = 'Last changed ' + pretty(current.changes[0]) + ' · Next change ' +
        pretty(current.due) + ' (' + until + ') · Every ' + interval;
      overview.textContent = 'Fountain filter · ' + pretty(current.due) + ' (' + until + ')';
    } else {
      status.textContent = 'Every ' + interval + ' · Log the last filter change to see when the next one is due.';
    }
    overview.hidden = editor.hidden || !current.due;
    if(overview.hidden) overview.textContent = '';
    document.dispatchEvent(new Event('cat-upcoming-care-changed'));
    const items = current.changes.map(date => {
      const item = document.createElement('li');
      item.textContent = pretty(date);
      return item;
    });
    $('#cat-fountain-dates').replaceChildren(...items);
    $('#cat-fountain-history').hidden = !items.length;
  }

  async function sheetExists(){
    const data = await sheetsApi(SHEET_BASE() + '?fields=sheets.properties.title');
    return data.sheets.some(sheet => sheet.properties.title === tab);
  }

  async function append(kind,value){
    const base = SHEET_BASE();
    const headers = {'Content-Type':'application/json'};
    if(!await sheetExists()){
      try {
        await sheetsApi(base + ':batchUpdate',{
          method:'POST',headers,
          body:JSON.stringify({requests:[{addSheet:{properties:{title:tab}}}]}),
        });
      } catch(error){
        if(!await sheetExists()) throw error;
      }
    }
    await sheetsApi(base + '/values/' + tab + '!A1:B1?valueInputOption=RAW',{
      method:'PUT',headers,body:JSON.stringify({values:[['kind','value']]}),
    });
    await sheetsApi(base + '/values/' + tab + '!A:B:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',{
      method:'POST',headers,body:JSON.stringify({values:[[kind,value]]}),
    });
    rows.push({kind,value});
  }

  function handleSave(form, save){
    form.addEventListener('submit',async event => {
      event.preventDefault();
      if(saving || !isGsAuthed()) return;
      saving = true;
      const controls = [...logForm.elements,...intervalForm.elements];
      for(const control of controls) control.disabled = true;
      saveStatus.textContent = 'Saving…';
      try {
        saveStatus.textContent = await save();
        render();
      } catch(error){
        console.warn('Fountain update failed',error);
        saveStatus.textContent = 'Could not save. Check your sign-in and reload before retrying.';
      } finally {
        saving = false;
        for(const control of controls) control.disabled = false;
      }
    });
  }

  handleSave(logForm,async () => {
    const today = ymdLocal(new Date());
    const date = dateField.value;
    if(!Number.isFinite(dateNumber(date)) || date > today) return 'Choose today or an earlier date.';
    if(schedule(rows,today).changes.includes(date)) return 'A change is already logged for that date.';
    await append('change',date);
    dateField.value = today;
    return 'Filter change logged.';
  });

  handleSave(intervalForm,async () => {
    const days = intervalField.valueAsNumber;
    if(!validInterval(days)) return 'Enter a whole number from 1 to 365.';
    await append('interval',String(days));
    return 'Interval saved.';
  });

  async function load(){
    try {
      if(isGsAuthed()){
        if(await sheetExists()){
          const data = await sheetsApi(SHEET_BASE() + '/values/' + tab + '!A:B');
          rows = csvToObjects(data.values || []);
        }
        dateField.value = dateField.max = ymdLocal(new Date());
        editor.hidden = false;
      } else {
        // The public tracker tab is created when the owner saves the first entry.
        rows = await fetchTab(tab).catch(() => []);
      }
      render();
    } catch(error){
      status.textContent = 'Could not load the filter tracker. Reload to try again.';
      console.warn('Fountain tracker load failed',error);
    }
  }

  load();
})();
