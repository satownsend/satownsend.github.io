(function(){
  function captureDate(value){
    if(typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value ? date : null;
  }

  function memoriesFor(today, photos, milestones, namesFor){
    const matches = date => captureDate(date) && date.slice(0,4) < today.slice(0,4) &&
      date.slice(5) === today.slice(5);
    const items = new Map();
    for(const photo of photos){
      if(!photo.key || photo.hideFromGallery || /\.(mp4|mov|webm)$/i.test(photo.key) || !matches(photo.date)) continue;
      const names = namesFor(photo.category);
      const existing = items.get(photo.key);
      if(existing){
        existing.names = namesFor([...existing.names,...names].join(', '));
      } else {
        items.set(photo.key, {date:photo.date, key:photo.key, names, title:photo.title});
      }
    }
    return [...items.values(), ...milestones.filter(item => matches(item.date))]
      .sort((a,b) => b.date.localeCompare(a.date));
  }

  if(typeof module === 'object' && module.exports){
    module.exports = {memoriesFor};
    return;
  }

  const list = $('#cat-memories-list');
  const empty = $('#cat-memories-empty');
  const formatter = new Intl.DateTimeFormat('en-US', {dateStyle:'long', timeZone:'UTC'});
  let milestones = [];

  function element(tag, text, className){
    const node = document.createElement(tag);
    if(text) node.textContent = text;
    if(className) node.className = className;
    return node;
  }

  function card(item, thisYear){
    const article = element('article','','cat-memory');
    const copy = element('div','','cat-memory-copy');
    const names = item.names?.join(' and ');
    copy.append(element('h3',item.label || names || item.title || 'Cat photo'));
    const stamp = element('time',formatter.format(captureDate(item.date)));
    stamp.dateTime = item.date;
    const years = thisYear - Number(item.date.slice(0,4));
    const dateLine = element('p','','cat-memory-date');
    dateLine.append(stamp, ' · ' + years + (years === 1 ? ' year ago' : ' years ago'));
    copy.append(dateLine);
    if(!item.key){
      article.append(copy);
      return article;
    }
    const link = element('a');
    link.href = r2PublicUrl(item.key.split('/').map(encodeURIComponent).join('/'));
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label','Open photo of ' + (names || item.title || 'the cats') + ' from ' + stamp.textContent);
    const image = element('img');
    image.alt = item.title || names || 'Cat photo';
    image.src = link.href + '.thumb.jpg';
    image.loading = 'lazy';
    image.addEventListener('error', () => {image.src = link.href;}, {once:true});
    link.append(image,copy);
    article.append(link);
    return article;
  }

  function render(){
    const today = ymdLocal(new Date());
    const memories = memoriesFor(today,state.photos,milestones,PhotoSections.catNames);
    list.replaceChildren(...memories.map(item => card(item,Number(today.slice(0,4)))));
    empty.hidden = memories.length > 0;
    empty.textContent = 'No photos or milestones from this day in past years.';
  }

  document.addEventListener('photo-gallery-loaded',render);
  document.addEventListener('cat-public-milestones',event => {
    milestones = event.detail;
    render();
  });
  document.addEventListener('visibilitychange', () => {if(!document.hidden) render();});
  if(state.photos.length) render();
})();
