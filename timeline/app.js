(function(){
  const {build, collections, filter} = window.SiteTimeline;
  const {parseCSV} = window.BackyardYear;
  const plants = '1Q1kRZG0jjkYF7pCSZXZIgE5B_kCorDovO2I7ATE3vUM';
  const wildlife = '1Uq2Fgzron3yDZqYFWsUx1cYigp4w8GmQP2pmk33DG54';
  const photography = '1JXlI9RgLfwrpYgMZxyo8TipEiEn675Bwpnr9ORxUJFA';
  const beer = '1BXFTqV6xCZU63IutRAeAFPrZKLyDPkuGQ-SykIdAy_k';
  const instruments = '1dWWWIFBpWvNOIBuxA1EIoaffKckDFhsHvPDzhbxdnYg';
  const media = 'https://pub-59a926166fd84970bea75caf38a52d27.r2.dev/';
  // Only public sources already read by the collection pages.
  const sources = {
    plants:[plants,0,'Plant inventory',['id','name']],
    plantPhotos:[plants,396120968,'Plant photos',['plant_id','key']],
    plantLog:[plants,322094770,'Plant journal',['date','action']],
    sightings:[wildlife,0,'Wildlife sightings',['id','species']],
    wildlifePhotos:[wildlife,518293746,'Wildlife photos',['sighting_id','key']],
    photos:[photography,'photos','Photography and Cats photos',['key','category']],
    catProfiles:[photography,'cat_profiles','Cat profiles',['cat']],
    brews:[beer,0,'Brew log',['id','name']],
    beerPhotos:[beer,1135128185,'Beer photos',['brew_id','key']],
    instruments:[instruments,0,'Instrument collection',['id','make']],
    maintenance:[instruments,834291047,'Instrument maintenance',['instrument_id','date']],
    instrumentPhotos:[instruments,617283945,'Instrument photos',['instrument_id','key']],
  };
  const get = id => document.getElementById('timeline-' + id);
  const controls = Object.fromEntries(['year','month','collection'].map(name => [name,get(name)]));
  const results = get('results');
  const status = get('status');
  const more = get('more');
  const pageSize = 30;
  const monthFormat = new Intl.DateTimeFormat(undefined,{month:'long',timeZone:'UTC'});
  const dayFormat = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
  const months = Array.from({length:12},(_,i) => [
    String(i + 1).padStart(2,'0'),monthFormat.format(new Date(Date.UTC(2000,i,1))),
  ]);
  const monthNames = new Map(months);
  const currentYear = String(new Date().getFullYear());
  let entries = [], years = [], visible = 0, loading = false, renderedGroup, renderedList;

  function node(tag,value = '',className = ''){
    const element = document.createElement(tag);
    if(value) element.textContent = value;
    if(className) element.className = className;
    return element;
  }

  async function readSource([sheet,tab,label,columns]){
    const base = 'https://docs.google.com/spreadsheets/d/' + sheet;
    const url = typeof tab === 'number' ? base + '/export?format=csv&gid=' + tab :
      base + '/gviz/tq?tqx=out:csv&sheet=' + encodeURIComponent(tab);
    const response = await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(18000)});
    if(!response.ok) throw new Error(label + ' is unavailable');
    const csv = await response.text();
    if(!csv.trim() || /^\s*</.test(csv)) throw new Error('Expected CSV for ' + label);
    const rows = parseCSV(csv);
    if(rows.length && !columns.every(column => Object.hasOwn(rows[0],column))){
      throw new Error('Unexpected columns in ' + label);
    }
    return rows;
  }

  function preferences(){
    const params = new URLSearchParams(location.search);
    const year = params.get('year');
    const month = params.get('month');
    const collection = params.get('collection');
    return {
      year:/^(?!0000)\d{4}$/.test(year || '') ? year : years[0] || currentYear,
      month:monthNames.has(month) ? month : '',
      collection:Object.hasOwn(collections,collection) ? collection : '',
    };
  }

  function setOptions(select, options, value){
    select.replaceChildren(...options.map(([key,label]) => new Option(label,key)));
    select.value = value;
  }

  function imageFor(entry){
    const img = node('img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    const original = media + entry.image.split('/').map(encodeURIComponent).join('/');
    img.src = original + '.thumb.jpg';
    img.addEventListener('error',() => { img.src = original; },{once:true});
    const figure = node(entry.mediaHref ? 'a' : 'figure');
    if(entry.mediaHref){
      figure.className = 'timeline-image-link';
      figure.href = entry.mediaHref;
      figure.setAttribute('aria-label','View ' + entry.title + ' photo');
    }
    figure.append(img);
    return figure;
  }

  function eventRow(entry){
    const item = node('li','','timeline-event');
    const when = entry.date.length === 4 ? entry.date : entry.date.length === 7 ?
      monthNames.get(entry.date.slice(5,7)) : dayFormat.format(new Date(entry.date + 'T12:00:00Z'));
    const time = node('time',when);
    time.dateTime = entry.date;
    const article = node('article','','timeline-card');
    const body = node('div');
    const heading = node('h3');
    const link = node('a',entry.title);
    link.href = entry.href;
    heading.append(link);
    body.append(node('p',collections[entry.collection] + ' · ' + entry.label),heading);
    article.append(body);
    if(entry.image) article.append(imageFor(entry));
    item.append(time,article);
    return item;
  }

  function appendPage(moveFocus = false){
    const matched = filter(entries,preferences());
    const next = matched.slice(visible,visible + pageSize);
    let firstLink;
    for(const entry of next){
      const group = entry.date.slice(0,7);
      if(group !== renderedGroup){
        const section = node('section','','timeline-month');
        const label = group.length === 4 ? group + ' · Month unknown' : monthNames.get(group.slice(5)) + ' ' + group.slice(0,4);
        renderedList = node('ol');
        section.append(node('h2',label),renderedList);
        results.append(section);
        renderedGroup = group;
      }
      const item = eventRow(entry);
      firstLink ||= item.querySelector('h3 a');
      renderedList.append(item);
    }
    visible += next.length;
    more.hidden = visible >= matched.length;
    status.textContent = !matched.length ? 'No dated entries match these filters.' :
      'Showing ' + visible + ' of ' + matched.length + (matched.length === 1 ? ' entry.' : ' entries.');
    if(moveFocus) firstLink?.focus();
  }

  function render(){
    const current = preferences();
    const options = [...new Set([...years,current.year])].sort().reverse();
    setOptions(controls.year,options.map(year => [year,year]),current.year);
    setOptions(controls.month,[['','All months'],...months],current.month);
    setOptions(controls.collection,[['','All collections'],...Object.entries(collections)],current.collection);
    visible = 0;
    renderedGroup = '';
    results.replaceChildren();
    appendPage();
  }

  function setPreferences(){
    const url = new URL(location.href);
    for(const [name,select] of Object.entries(controls)){
      if(select.value) url.searchParams.set(name,select.value);
      else url.searchParams.delete(name);
    }
    if(url.href !== location.href) history.pushState(null,'',url);
    render();
  }

  async function load(){
    if(loading) return;
    loading = true;
    get('retry').disabled = true;
    results.setAttribute('aria-busy','true');
    status.textContent = 'Loading timeline…';
    const keys = Object.keys(sources);
    try {
      const responses = await Promise.allSettled(keys.map(key => readSource(sources[key])));
      const data = {}, missing = [];
      responses.forEach((response,index) => {
        const key = keys[index];
        if(response.status === 'fulfilled') data[key] = response.value;
        else missing.push(sources[key][2]);
      });
      entries = build(data);
      years = [...new Set(entries.map(entry => entry.date.slice(0,4)))].sort().reverse();
      get('warning').hidden = !missing.length;
      get('warning-text').textContent = missing.length ?
        'Some records could not load: ' + missing.join(', ') + '.' : '';
      for(const select of Object.values(controls)) select.disabled = false;
      render();
    } finally {
      loading = false;
      get('retry').disabled = false;
      results.setAttribute('aria-busy','false');
    }
  }

  for(const select of Object.values(controls)) select.addEventListener('change',setPreferences);
  document.querySelector('.timeline-controls').addEventListener('submit',event => event.preventDefault());
  window.addEventListener('popstate',() => { if(!controls.year.disabled) render(); });
  more.addEventListener('click',() => appendPage(true));
  get('retry').addEventListener('click',load);
  try {
    const theme = localStorage.getItem('satownsend.theme');
    if(window.THEMES.some(item => item.id === theme) && theme !== 'default'){
      document.documentElement.dataset.theme = theme;
    }
  } catch(_) {}
  load();
})();
