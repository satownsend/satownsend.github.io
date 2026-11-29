(function(){
  const tab = 'cat_food_notebook';
  const columns = ['kind','food_id','brand','flavor','type','texture','cat','date','reaction','notes'];
  const types = ['Wet','Dry','Treat'];
  const comparisonCats = ['Clovis','Tadpole'];
  const cats = [...comparisonCats,'Puck'];
  const reactions = ['Loved it','Ate some','Passed'];
  const reactionColors = {'Loved it':'loved','Ate some':'ate','Passed':'passed'};
  const grid = $('#cat-food-grid');
  const list = $('#cat-food-list');
  const status = $('#cat-food-status');
  const saveStatus = $('#cat-food-save-status');
  const addForm = $('#cat-food-add');
  const foodDetails = $('#cat-food-details');
  const formTitle = $('#cat-food-form-title');
  const cancelEdit = $('#cat-food-cancel');
  const logForm = $('#cat-food-log');
  const formatFilter = $('#cat-food-format');
  const filters = [$('#cat-food-type'), formatFilter, $('#cat-food-match')];
  let rows = [];
  let editingId = '';
  let saving = false;

  function element(tag, value, className){
    const node = document.createElement(tag);
    if(value) node.textContent = value;
    if(className) node.className = className;
    return node;
  }

  function formatLabel(value){
    const label = String(value || '').trim().replace(/\s+/g, ' ');
    return /^freeze[\s\u2010-\u2015-]*dried$/i.test(label) ? 'Freeze-dried' : label;
  }

  function foodId(food){
    return JSON.stringify([food.brand,food.flavor,food.type,formatLabel(food.texture)]
      .map(value => value.trim().toLowerCase().replace(/\s+/g, ' ')));
  }

  function readNotebook(){
    const foods = new Map();
    const tastings = new Map();
    for(const row of rows){
      if(row.kind === 'food' && row.food_id && row.brand && row.flavor && types.includes(row.type)){
        // Edits append a revision with the same ID as its tasting history.
        foods.set(row.food_id,row);
      }
      if(row.kind === 'reaction' && cats.includes(row.cat) && reactions.includes(row.reaction) &&
          /^\d{4}-\d{2}-\d{2}$/.test(row.date)){
        if(!tastings.has(row.food_id)) tastings.set(row.food_id,[]);
        tastings.get(row.food_id).push(row);
      }
    }
    return [...foods.values()].map(food => ({
      ...food,
      // Later entries break ties when a cat tries the same food twice in one day.
      history: (tastings.get(food.food_id) || []).slice().reverse().sort((a,b) => b.date.localeCompare(a.date)),
    })).sort((a,b) => foodLabel(a).localeCompare(foodLabel(b)));
  }

  function foodLabel(food){
    return food.brand + ' · ' + food.flavor;
  }

  function latest(food, cat){
    return food.history.find(entry => entry.cat === cat);
  }

  function reactionLabel(reaction){
    // Keep the stored value compatible with existing tastings.
    return reaction === 'Passed' ? "Didn't Like" : reaction;
  }

  function matches(food){
    const [type, format, filter] = filters.map(select => select.value);
    if(type && food.type !== type) return false;
    if(format && formatLabel(food.texture).toLowerCase() !== format) return false;
    if(!filter) return true;
    const [clovis,tadpole] = comparisonCats.map(cat => latest(food,cat)?.reaction);
    if(filter === 'one') return Boolean(clovis) !== Boolean(tadpole);
    if(!clovis || !tadpole) return false;
    if(filter === 'loved') return clovis === 'Loved it' && tadpole === 'Loved it';
    return filter === 'both' ? clovis !== 'Passed' && tadpole !== 'Passed' : clovis !== tadpole;
  }

  function tastingList(entries){
    const history = element('ul','','cat-food-tastings');
    for(const entry of entries){
      const item = element('li');
      const date = element('time',entry.date);
      date.dateTime = entry.date;
      item.append(date,' · ' + reactionLabel(entry.reaction));
      history.append(item);
    }
    return history;
  }

  function reactionCell(food, cat){
    const cell = element('td');
    const entries = food.history.filter(entry => entry.cat === cat);
    if(!entries.length){
      cell.append(element('span','Untried','cat-food-reaction'));
      return cell;
    }
    const [entry] = entries;
    const details = element('details');
    const summary = element('summary',reactionLabel(entry.reaction),'cat-food-reaction');
    summary.dataset.reaction = reactionColors[entry.reaction];
    const date = element('time',entry.date);
    date.dateTime = entry.date;
    summary.append(' ',date);
    details.append(summary,tastingList(entries));
    cell.append(details);
    return cell;
  }

  function foodRow(food){
    const row = element('tr');
    const node = element('th');
    node.scope = 'row';
    node.append(element('strong',foodLabel(food)),element('p',[food.type,formatLabel(food.texture)].filter(Boolean).join(' · ')));
    if(food.notes){
      const notes = element('p','','cat-food-notes');
      notes.append(element('strong','Notes'), ' ' + food.notes);
      node.append(notes);
    }
    const otherTastings = food.history.filter(entry => entry.cat === 'Puck');
    if(otherTastings.length){
      const details = element('details');
      details.append(element('summary','Puck’s tastings (' + otherTastings.length + ')'),tastingList(otherTastings));
      node.append(details);
    }
    if(isGsAuthed()){
      const edit = element('button','Edit food','ghost tiny cat-food-edit');
      edit.type = 'button';
      edit.setAttribute('aria-label','Edit ' + foodLabel(food));
      edit.addEventListener('click', () => {
        if(saving) return;
        editingId = food.food_id;
        for(const field of ['brand','flavor','type','texture','notes']){
          addForm.elements[field].value = food[field] || '';
        }
        formTitle.textContent = 'Edit food';
        cancelEdit.hidden = false;
        saveStatus.textContent = '';
        foodDetails.open = true;
        addForm.elements.brand.focus();
      });
      node.append(edit);
    }
    row.append(node,...comparisonCats.map(cat => reactionCell(food,cat)));
    return row;
  }

  function render(){
    const foods = readNotebook();
    const selectedFormat = formatFilter.value;
    const formats = new Map([['freeze-dried','Freeze-dried']]);
    for(const food of foods){
      const label = formatLabel(food.texture);
      if(label && !formats.has(label.toLowerCase())) formats.set(label.toLowerCase(),label);
    }
    const formatOptions = [...formats].sort((a,b) => a[1].localeCompare(b[1]));
    formatFilter.replaceChildren(new Option('All formats',''),
      ...formatOptions.map(([value,label]) => new Option(label,value)));
    formatFilter.value = formats.has(selectedFormat) ? selectedFormat : '';
    list.replaceChildren(...foods.filter(matches).map(foodRow));
    grid.hidden = !list.childElementCount;
    status.textContent = list.childElementCount ? '' : foods.length ? 'No foods match these filters.' : 'No foods have been added yet.';
    const select = logForm.elements.food;
    const selected = select.value;
    select.replaceChildren(new Option('Choose a food',''));
    for(const food of foods) select.add(new Option([foodLabel(food),food.type,formatLabel(food.texture)].filter(Boolean).join(' · '),food.food_id));
    select.value = foods.some(food => food.food_id === selected) ? selected : '';
    logForm.querySelector('button').disabled = !foods.length;
  }

  async function sheetExists(){
    const metadata = await sheetsApi(SHEET_BASE() + '?fields=sheets.properties.title');
    return metadata.sheets.some(sheet => sheet.properties.title === tab);
  }

  async function ensureSheet(){
    if(await sheetExists()) return;
    try {
      await sheetsApi(SHEET_BASE() + ':batchUpdate', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({requests:[{addSheet:{properties:{title:tab}}}]}),
      });
    } catch(error){
      if(!await sheetExists()) throw error;
    }
  }

  async function append(row){
    await ensureSheet();
    const headers = {'Content-Type':'application/json'};
    const base = SHEET_BASE() + '/values/' + tab;
    await sheetsApi(base + '!A1:J1?valueInputOption=RAW', {
      method:'PUT', headers, body:JSON.stringify({values:[columns]}),
    });
    await sheetsApi(base + '!A:J:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', {
      method:'POST', headers, body:JSON.stringify({values:[columns.map(column => row[column] || '')]}),
    });
    rows.push(row);
  }

  function finishEditing(){
    editingId = '';
    addForm.reset();
    formTitle.textContent = 'Add a food';
    cancelEdit.hidden = true;
  }

  cancelEdit.addEventListener('click', () => {
    finishEditing();
    saveStatus.textContent = '';
    addForm.elements.brand.focus();
  });

  function handleSave(form, makeRow, confirmation){
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if(saving || !isGsAuthed()) return;
      saving = true;
      const data = Object.fromEntries([...new FormData(form)].map(([key,value]) => [key,value.trim()]));
      const controls = [...addForm.elements,...logForm.elements];
      for(const control of controls) control.disabled = true;
      saveStatus.textContent = 'Saving…';
      try {
        const wasEditing = form === addForm && !!editingId;
        const row = makeRow(data);
        if(!row){
          saveStatus.textContent = 'That food is already in the notebook.';
          return;
        }
        await append(row);
        if(form === addForm) finishEditing();
        else {
          form.reset();
          logForm.elements.date.value = ymdLocal(new Date());
        }
        render();
        if(form === addForm) logForm.elements.food.value = row.food_id;
        saveStatus.textContent = wasEditing ? 'Food updated.' : confirmation;
      } catch(error){
        console.error(error);
        saveStatus.textContent = 'Could not save. Check your sign-in and reload before retrying.';
      } finally {
        saving = false;
        for(const control of controls) control.disabled = false;
        logForm.querySelector('button').disabled = !readNotebook().length;
      }
    });
  }

  filters.forEach(select => select.addEventListener('change', render));
  handleSave(addForm, data => {
    if(!data.brand || !data.flavor || !types.includes(data.type)) throw new Error('Food details are required');
    const id = foodId(data);
    if(readNotebook().some(food => food.food_id !== editingId && foodId(food) === id)) return null;
    return {...data,texture:formatLabel(data.texture),kind:'food',food_id:editingId || crypto.randomUUID()};
  }, 'Food saved. You can log a reaction for it now.');
  handleSave(logForm, data => ({
    kind:'reaction',food_id:data.food,cat:data.cat,date:data.date,reaction:data.reaction,
  }), 'Reaction saved.');

  async function load(){
    try {
      if(isGsAuthed()){
        if(await sheetExists()){
          const data = await sheetsApi(SHEET_BASE() + '/values/' + tab + '!A:J');
          rows = csvToObjects(data.values || []);
        }
        const today = ymdLocal(new Date());
        logForm.elements.date.defaultValue = today;
        logForm.elements.date.max = today;
        $('#cat-food-editor').hidden = false;
      } else {
        rows = await fetchTab(tab);
      }
      render();
    } catch(error){
      // The public tab is created on the first signed-in save.
      status.textContent = isGsAuthed() ? 'Could not load the notebook. Reload to try again.' : 'No foods are available yet.';
      console.warn('Could not load the food notebook',error);
    }
  }

  load();
})();
