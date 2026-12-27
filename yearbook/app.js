(function(){
  const Model = window.SiteYearbook;
  const Source = window.TimelineSource;
  const $ = id => document.getElementById('book-' + id);
  const dateFormat = new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeZone:'UTC'});
  const monthFormat = new Intl.DateTimeFormat(undefined,{year:'numeric',month:'long',timeZone:'UTC'});
  const yearNow = String(new Date().getFullYear());
  let entries = [], years = [], book, pending = false;

  function node(tag,value = '',className = ''){
    const element = document.createElement(tag);
    if(value) element.textContent = value;
    if(className) element.className = className;
    return element;
  }

  function dateLabel(date){
    if(date.length === 4) return date;
    if(date.length === 7) return monthFormat.format(new Date(date + '-01T12:00:00Z'));
    return dateFormat.format(new Date(date + 'T12:00:00Z'));
  }

  function description(entry){
    return entry.title + ' · ' + dateLabel(entry.date) + ' · ' + entry.label;
  }

  function setOptions(select, options, selected){
    select.replaceChildren(...options.map(([key,label]) => new Option(label,key)));
    select.value = selected;
  }

  function sourceLink(entry,value = entry.title, photo = false){
    const link = node('a',value);
    link.href = (photo && entry.mediaHref) || entry.href;
    return link;
  }

  function picture(entry, eager = false){
    const img = node('img');
    img.alt = '';
    img.loading = eager ? 'eager' : 'lazy';
    img.decoding = 'async';
    const original = Source.imageUrl(entry.image);
    img.dataset.original = original;
    img.src = Source.imageUrl(entry.image + '.thumb.jpg');
    img.addEventListener('error',() => {
      img.addEventListener('error',() => {
        img.hidden = true;
        img.closest('.book-cover')?.classList.remove('has-photo');
      },{once:true});
      img.src = original;
    },{once:true});
    return img;
  }

  function cover(){
    const section = node('section','',book.cover ? 'book-cover has-photo' : 'book-cover');
    const copy = node('div','','book-cover-copy');
    const heading = node('h1','Yearbook ');
    heading.append(node('span',book.year,'book-cover-year'));
    copy.append(heading);
    if(book.cover){
      section.append(picture(book.cover,true));
      const credit = node('p','','book-cover-caption');
      credit.append(sourceLink(book.cover,book.cover.title,true),' · ' + dateLabel(book.cover.date));
      copy.append(credit);
    }
    section.append(copy);
    return section;
  }

  function feature(entry){
    const article = node('article','','book-feature');
    if(entry.image){
      const figure = node('figure');
      figure.append(picture(entry));
      article.append(figure);
    }
    const time = node('time',dateLabel(entry.date));
    time.dateTime = entry.date;
    const meta = node('p');
    meta.append(time,' · ' + entry.label);
    const title = node('h3');
    title.append(sourceLink(entry));
    article.append(meta,title);
    return article;
  }

  function chapter(section){
    const container = node('section','','book-chapter');
    const heading = node('div','','book-chapter-header');
    heading.append(node('h2',section.title));
    if(section.features.length){
      const count = section.pool.length;
      heading.append(node('p',count + (count === 1 ? ' dated record' : ' dated records')));
      const grid = node('div','','book-features');
      grid.append(...section.features.map(feature));
      container.append(heading,grid);
    } else {
      container.append(heading,node('p',section.pool.length ?
        'No entries featured in this edition.' : 'No dated records for this year.','book-empty'));
    }
    return container;
  }

  function selectedChapter(){
    return book.sections.find(section => section.key === $('chapter').value) || book.sections[0];
  }

  function updateEditor(){
    $('editor').hidden = !book.dated.length;
    if(!book.dated.length) return;
    const coverOptions = [['','Automatic cover'],...book.coverOptions.map(entry => [entry.ref,description(entry)])];
    const coverValue = new URLSearchParams(location.search).get('cover');
    setOptions($('cover'),coverOptions,book.cover?.ref === coverValue ? coverValue : '');
    $('cover').disabled = !book.coverOptions.length;
    const key = selectedChapter().key;
    setOptions($('chapter'),book.sections.map(section => [section.key,section.title]),key);
    const section = selectedChapter();
    const featured = new Set(section.features.map(entry => entry.ref));
    const available = section.pool.filter(entry => !featured.has(entry.ref));
    setOptions($('entry'),[['','Choose an entry'],...available.map(entry => [entry.ref,description(entry)])],'');
    $('entry').disabled = !available.length || featured.size >= Model.limit;
    $('add').disabled = true;
    $('features').replaceChildren(...section.features.map(entry => {
      const item = node('li');
      const label = node('span',description(entry));
      const button = node('button','Remove','ghost');
      button.type = 'button';
      button.dataset.ref = entry.ref;
      button.setAttribute('aria-label','Remove ' + description(entry));
      item.append(label,button);
      return item;
    }));
  }

  function render(message = ''){
    const params = new URLSearchParams(location.search);
    const requested = params.get('year');
    const year = Model.validYear(requested) ? requested : years[0] || yearNow;
    book = Model.edition(entries,year,params);
    const options = [...new Set([...years,year])].sort().reverse();
    setOptions($('year'),options.map(value => [value,value]),year);
    $('year').disabled = false;
    $('print').disabled = $('share').disabled = !book.dated.length;
    document.title = year + ' Yearbook · satownsend.com';
    $('edition').replaceChildren(cover(),...book.sections.map(chapter));
    updateEditor();
    $('status').textContent = message || (!book.dated.length ? 'No dated public records were found for ' + year + '.' : '');
  }

  function editParam(name,value,message){
    const url = new URL(location.href);
    url.searchParams.set('year',book.year);
    if(value === null) url.searchParams.delete(name);
    else url.searchParams.set(name,value);
    history.replaceState(null,'',url);
    render(message);
  }

  $('year').addEventListener('change',() => {
    const url = new URL(location.href);
    url.searchParams.set('year',$('year').value);
    url.searchParams.delete('cover');
    for(const chapter of Model.chapters) url.searchParams.delete(chapter.key);
    history.pushState(null,'',url);
    render();
  });
  window.addEventListener('popstate',() => { if(book) render(); });
  $('cover').addEventListener('change',() => editParam('cover',$('cover').value || null,'Cover updated.'));
  $('chapter').addEventListener('change',updateEditor);
  $('entry').addEventListener('change',() => { $('add').disabled = !$('entry').value; });
  $('add').addEventListener('click',() => {
    const chapter = selectedChapter();
    const entry = chapter.pool.find(entry => entry.ref === $('entry').value);
    if(!entry || chapter.features.length >= Model.limit || chapter.features.includes(entry)) return;
    editParam(chapter.key,[...chapter.features,entry].map(entry => entry.ref).join('.'),'Featured ' + entry.title + '.');
    ($('entry').disabled ? $('chapter') : $('entry')).focus();
  });
  $('features').addEventListener('click',event => {
    const button = event.target.closest('[data-ref]');
    if(!button) return;
    const chapter = selectedChapter();
    editParam(chapter.key,chapter.features.filter(entry => entry.ref !== button.dataset.ref)
      .map(entry => entry.ref).join('.'),'Entry removed.');
    ($('entry').disabled ? $('chapter') : $('entry')).focus();
  });
  $('reset').addEventListener('click',() => {
    const url = new URL(location.href);
    url.searchParams.delete('cover');
    for(const chapter of Model.chapters) url.searchParams.delete(chapter.key);
    history.replaceState(null,'',url);
    render('Automatic picks restored.');
  });
  $('share').addEventListener('click',async () => {
    const url = new URL(location.href);
    url.search = Model.curatedParams(book,url.searchParams).toString();
    try {
      await navigator.clipboard.writeText(url.href);
      $('status').textContent = 'Yearbook link copied.';
    } catch(_) {
      const label = node('label','Copy this yearbook link ');
      const input = node('input');
      input.readOnly = true;
      input.value = url.href;
      label.append(input);
      $('status').replaceChildren(label);
      input.focus();
      input.select();
    }
  });

  function loadPrintImage(img){
    if(img.hidden) return Promise.resolve();
    return new Promise(resolve => {
      const full = new Image();
      const done = () => {
        clearTimeout(timeout);
        full.onload = full.onerror = null;
        resolve();
      };
      const timeout = setTimeout(done,6000);
      full.onload = () => {
        img.loading = 'eager';
        img.src = full.src;
        done();
      };
      full.onerror = done;
      full.src = img.dataset.original;
    });
  }

  $('print').addEventListener('click',async () => {
    const edition = book;
    $('print').disabled = true;
    $('status').textContent = 'Preparing photos for print…';
    try {
      await Promise.all([...$('edition').querySelectorAll('img[data-original]')].map(loadPrintImage));
      if(book === edition){
        $('status').textContent = '';
        window.print();
      }
    } finally {
      $('print').disabled = !book.dated.length;
    }
  });

  async function load(refresh = false){
    if(pending) return;
    pending = true;
    $('retry').disabled = true;
    $('edition').setAttribute('aria-busy','true');
    $('status').textContent = 'Loading the yearbook…';
    try {
      const result = await Source.load(refresh);
      entries = await Promise.all(result.entries.map(async entry => ({...entry,ref:await Model.reference(entry)})));
      years = [...new Set(entries.map(entry => entry.date.slice(0,4)))].sort().reverse();
      $('warning').hidden = !result.missing.length;
      $('warning-text').textContent = result.missing.length ? 'Some records could not load: ' + result.missing.join(', ') + '.' : '';
      render();
    } catch(error){
      $('warning').hidden = false;
      $('warning-text').textContent = 'The yearbook could not be assembled.';
      $('status').textContent = '';
      console.warn('Yearbook load failed',error);
    } finally {
      pending = false;
      $('retry').disabled = false;
      $('edition').setAttribute('aria-busy','false');
    }
  }

  $('retry').addEventListener('click',() => load(true));
  try {
    const theme = localStorage.getItem('satownsend.theme');
    if(theme !== 'default' && window.THEMES.some(item => item.id === theme)) document.documentElement.dataset.theme = theme;
  } catch(_) {}
  load();
})();
