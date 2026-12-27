(function(){
  const Model = window.YardHistory;
  const {parseCSV} = window.BackyardYear;
  const $ = id => document.getElementById('history-' + id);
  const photoSheet = '1Q1kRZG0jjkYF7pCSZXZIgE5B_kCorDovO2I7ATE3vUM';
  const wildlifeSheet = '1Uq2Fgzron3yDZqYFWsUx1cYigp4w8GmQP2pmk33DG54';
  const media = 'https://pub-59a926166fd84970bea75caf38a52d27.r2.dev/';
  const weatherLocation = {lat:40.4238,lon:-78.6231,timezone:'America/New_York',units:'F',name:'Lilly, PA'};
  const dates = new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeZone:'UTC'});
  const format = iso => dates.format(new Date(iso + 'T12:00:00Z'));
  const weatherYears = new Map();
  const weatherStart = '2020-10-01';
  const playLabel = 'Play captures';
  const token = () => window.GAuth.token();

  let views = [], captures = [], requested, timer, authTimer, sequence = 0, signedInToken = null;
  let context, contextTask, contextDates = '', imageFailures = new Set();

  function element(tag,text = ''){
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }

  function stop(){
    clearInterval(timer);
    timer = null;
    $('play').textContent = playLabel;
  }

  function dropImage(img){
    img.onerror = img.onload = null;
    img.removeAttribute('src');
    delete img.dataset.key;
    img.alt = '';
  }

  function clearPhotos(){
    sequence++;
    stop();
    clearInterval(authTimer);
    signedInToken = null;
    views = [];
    captures = [];
    imageFailures.clear();
    contextDates = '';
    $('viewer').hidden = true;
    for(const id of ['view','reference','captions','context']) $(id).replaceChildren();
    for(const id of ['before','after']) dropImage($(id));
  }

  function signInPrompt(){
    clearPhotos();
    $('status').textContent = '';
    $('retry').hidden = true;
    $('sign-in').hidden = false;
  }

  function stillSignedIn(){
    if(signedInToken && token() === signedInToken) return true;
    signInPrompt();
    return false;
  }

  async function readPhotos(accessToken){
    const url = 'https://sheets.googleapis.com/v4/spreadsheets/' + photoSheet + '/values/plant_photos';
    const response = await fetch(url,{headers:{Authorization:'Bearer ' + accessToken},
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)});
    if(!response.ok) throw new Error('Yard photos could not load. Check your Google sign-in on Plants.');
    const {values = []} = await response.json();
    const [headers = [],...rows] = values;
    if(!values.length) return [];
    if(!['plant_id','key','date'].every(key => headers.includes(key))) throw new Error('The plant photos sheet columns are unavailable.');
    return rows.map(row => Object.fromEntries(headers.map((column,i) => [column,row[i] || ''])));
  }

  async function publicCsv(sheet,gid,required){
    const response = await fetch('https://docs.google.com/spreadsheets/d/' + sheet + '/export?format=csv&gid=' + gid,
      {credentials:'omit',signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw new Error('Could not read observations.');
    const body = await response.text();
    if(!body.trim() || /^\s*</.test(body)) throw new Error('Expected observation CSV.');
    const rows = parseCSV(body);
    if(rows.length && !required.every(column => Object.hasOwn(rows[0],column))) throw new Error('Unexpected columns.');
    return rows;
  }

  function loadContext(){
    if(contextTask) return contextTask;
    contextTask = Promise.allSettled([
      publicCsv(photoSheet,0,['id','name']),
      publicCsv(photoSheet,322094770,['date','action']),
      publicCsv(wildlifeSheet,0,['date','species']),
    ]).then(([plants,log,sightings]) => {
      context = {
        observations:Model.observations({plants:plants.value,log:log.value,sightings:sightings.value}),
        bloomsAvailable:plants.status === 'fulfilled' && log.status === 'fulfilled',
        wildlifeAvailable:sightings.status === 'fulfilled',
      };
      return context;
    });
    return contextTask;
  }

  function weatherFor(date){
    const lastCompleted = HistoricalWeather.shift(HistoricalWeather.dateAt(Date.now(),weatherLocation.timezone),-1);
    if(date < weatherStart || date > lastCompleted) return Promise.resolve(null);
    const year = date.slice(0,4);
    if(!weatherYears.has(year)){
      const config = HistoricalWeather.context(weatherLocation,Number(year),'archive_era5');
      weatherYears.set(year,HistoricalWeather.loadComparison(config).then(result =>
        new Map(result.items.map(row => [row.date,row]))
      ).catch(error => {
        weatherYears.delete(year);
        throw error;
      }));
    }
    return weatherYears.get(year).then(rows => rows.get(date) || null);
  }

  function weatherLine(row){
    if(!row || ![row.hi,row.lo,row.pcp].some(Number.isFinite)) return 'No weather estimate for this date.';
    const details = [];
    if(Number.isFinite(row.hi)) details.push('High ' + Math.round(row.hi) + '°F');
    if(Number.isFinite(row.lo)) details.push('Low ' + Math.round(row.lo) + '°F');
    if(Number.isFinite(row.pcp)) details.push(row.pcp.toFixed(2) + ' in precip.');
    details.push(row.provisional ? 'Provisional estimate' : 'ERA5 estimate');
    return details.join(' · ');
  }

  function observationList(container,label,records,available){
    container.append(element('h4',label));
    if(!available){
      container.append(element('p','Records unavailable.'));
    } else if(!records?.size){
      container.append(element('p','None recorded on this date.'));
    } else {
      const list = element('ul');
      for(const record of records.values()){
        const item = element('li');
        const link = element('a',record.name);
        link.href = record.href;
        item.append(link);
        list.append(item);
      }
      container.append(list);
    }
  }

  function renderContext(datesToShow){
    const stamp = datesToShow.join('|');
    if(stamp === contextDates) return;
    contextDates = stamp;
    $('context').replaceChildren(...datesToShow.map(date => {
      const card = element('article');
      const time = element('time',format(date));
      time.dateTime = date;
      const title = element('h3');
      title.append(time);
      const weather = element('p','Loading weather…');
      const observed = element('div');
      card.append(title,weather,observed);
      (context ? Promise.resolve(context) : loadContext()).then(info => {
        if(!card.isConnected) return;
        const entries = info.observations.get(date);
        observationList(observed,'Bloom observations',entries?.blooms,info.bloomsAvailable);
        observationList(observed,'Wildlife sightings',entries?.wildlife,info.wildlifeAvailable);
      });
      weatherFor(date).then(row => { if(card.isConnected) weather.textContent = weatherLine(row); })
        .catch(() => { if(card.isConnected) weather.textContent = 'The weather archive is unavailable for this date.'; });
      return card;
    }));
  }

  function imageURL(key){
    return media + key.split('/').map(encodeURIComponent).join('/');
  }

  function renderImageStatus(){
    $('image-status').hidden = !imageFailures.size;
    $('image-status').textContent = imageFailures.size ? 'One or more photos could not load.' : '';
  }

  function showImage(img,photo){
    if(img.dataset.key === photo.key) return;
    img.dataset.key = photo.key;
    imageFailures.delete(img.id);
    renderImageStatus();
    img.alt = 'Yard capture from ' + format(photo.date);
    img.onerror = () => {
      imageFailures.add(img.id);
      renderImageStatus();
    };
    img.src = imageURL(photo.key);
  }

  function caption(photo,label){
    const stamp = element('time',format(photo.date));
    stamp.dateTime = photo.date;
    const p = element('p');
    p.append(element('strong',label + ' '),stamp);
    if(photo.caption) p.append(' · ' + photo.caption);
    return p;
  }

  function updateSplit(){
    const split = Number($('split').value);
    $('stage').style.setProperty('--divider', split + '%');
    $('split').setAttribute('aria-valuetext',split + '% earlier photo, ' + (100 - split) + '% later photo');
  }

  function render(){
    if(!stillSignedIn() || !captures.length) return;
    const selected = Model.nearest(captures,requested);
    const reference = captures.find(photo => photo.date === $('reference').value);
    const pair = $('compare').checked ? Model.pair(selected,reference) : null;
    const comparing = Boolean(pair);
    const stamp = format(Model.dateAtDay(requested));
    $('date').value = requested;
    $('date').setAttribute('aria-valuetext',stamp);
    $('requested').textContent = stamp;
    $('stage').classList.toggle('is-comparing',comparing);
    $('before').hidden = $('divider').hidden = $('split').hidden = !comparing;
    if(pair) showImage($('before'),pair[0]);
    else {
      dropImage($('before'));
      imageFailures.delete($('before').id);
      renderImageStatus();
    }
    showImage($('after'),pair ? pair[1] : selected);
    $('captions').replaceChildren(...(pair ?
      [caption(pair[0],'Earlier'),caption(pair[1],'Later')] : [caption(selected,'Capture')]));
    const index = captures.indexOf(selected);
    $('previous').disabled = index === 0;
    $('next').disabled = index === captures.length - 1;
    const difference = selected.day - requested;
    const message = difference ? 'No photo on the selected date. The nearest capture is ' +
      Math.abs(difference) + (Math.abs(difference) === 1 ? ' day ' : ' days ') +
      (difference > 0 ? 'later.' : 'earlier.') : 'Photo captured on the selected date.';
    const extra = captures.length === 1 ? ' This viewpoint has one dated capture.' :
      $('compare').checked && !pair ? ' Choose a different comparison date to see both photos.' : '';
    $('gap').textContent = message + extra;
    renderContext(pair ? pair.map(photo => photo.date) : [selected.date]);
  }

  function changeView(){
    stop();
    const view = views.find(item => item.value === $('view').value);
    if(!view) return;
    captures = view.captures;
    const first = captures[0], last = captures.at(-1), single = captures.length < 2;
    $('reference').replaceChildren(...captures.map(photo => new Option(format(photo.date),photo.date)));
    $('reference').disabled = single || !$('compare').checked;
    $('compare').disabled = $('play').disabled = $('date').disabled = single;
    $('date').min = first.day;
    $('date').max = last.day;
    $('first').textContent = format(first.date);
    $('last').textContent = single ? '' : format(last.date);
    requested = last.day;
    render();
  }

  function step(amount){
    const index = captures.indexOf(Model.nearest(captures,requested)) + amount;
    if(!captures[index]) return false;
    requested = captures[index].day;
    render();
    return true;
  }

  function play(){
    if(timer){ stop(); return; }
    if(!stillSignedIn() || captures.length < 2) return;
    $('compare').checked = false;
    $('reference').disabled = true;
    requested = captures[0].day;
    render();
    $('play').textContent = 'Pause';
    timer = setInterval(() => { if(stillSignedIn() && !step(1)) stop(); },1500);
  }

  async function load(){
    clearPhotos();
    const accessToken = token();
    if(!accessToken){ signInPrompt(); return; }
    signedInToken = accessToken;
    authTimer = setInterval(stillSignedIn,1000);
    const loading = sequence;
    $('sign-in').hidden = $('retry').hidden = true;
    $('status').textContent = 'Loading tagged yard photos…';
    try {
      const rows = await readPhotos(accessToken);
      if(loading !== sequence || !stillSignedIn()) return;
      views = Model.viewpoints(rows);
      if(!views.length){
        $('status').textContent = 'No dated, tagged yard photos are available. Add view tags to yard photos on Plants, then reload here.';
        $('retry').hidden = false;
        return;
      }
      $('view').replaceChildren(...views.map(view => new Option(
        view.label + ' (' + view.captures.length + (view.captures.length === 1 ? ' date)' : ' dates)'),view.value
      )));
      $('view').value = views.reduce((best,view) => view.captures.length > best.captures.length ? view : best).value;
      $('status').textContent = 'Each frame uses one actual capture date. Photos share a view tag and may have different framing.';
      $('viewer').hidden = false;
      changeView();
    } catch(error){
      if(loading !== sequence || !stillSignedIn()) return;
      $('status').textContent = error.name === 'TimeoutError' ? 'The yard photo request timed out.' : error.message;
      $('retry').hidden = false;
    }
  }

  $('view').addEventListener('change',changeView);
  $('reference').addEventListener('change',render);
  $('compare').addEventListener('change',() => {
    stop();
    $('reference').disabled = !$('compare').checked || captures.length < 2;
    render();
  });
  $('date').addEventListener('input',() => { stop(); requested = Number($('date').value); render(); });
  $('split').addEventListener('input',updateSplit);
  $('previous').addEventListener('click',() => { stop(); step(-1); });
  $('next').addEventListener('click',() => { stop(); step(1); });
  $('play').addEventListener('click',play);
  $('retry').addEventListener('click',load);
  window.addEventListener('storage',() => { if(token() !== signedInToken) load(); });
  window.addEventListener('pagehide',clearPhotos);
  window.addEventListener('pageshow',event => { if(event.persisted) load(); });
  document.addEventListener('visibilitychange',() => {
    if(document.hidden) stop();
    else if(token() !== signedInToken) load();
  });
  try {
    const theme = localStorage.getItem('satownsend.theme');
    if(theme !== 'default' && window.THEMES.some(item => item.id === theme)) document.documentElement.dataset.theme = theme;
  } catch(_) {}
  updateSplit();
  load();
})();
