(function(){
  function choose(entries, previous, random = Math.random){
    // Multiple milestones can lead to the same record. Give that link one chance.
    const unique = [...new Map(entries.map(entry => [entry.href,entry])).values()];
    const alternatives = unique.filter(entry => entry.href !== previous);
    const pool = alternatives.length ? alternatives : unique;
    if(!pool.length) return null;
    const groups = new Map();
    for(const entry of pool){
      if(!groups.has(entry.collection)) groups.set(entry.collection,[]);
      groups.get(entry.collection).push(entry);
    }
    const collections = [...groups.values()];
    const group = collections[Math.floor(random() * collections.length)];
    return group[Math.floor(random() * group.length)];
  }

  if(typeof module === 'object' && module.exports){
    module.exports = {choose};
    return;
  }

  const triggers = document.querySelectorAll('[data-discover]');
  if(!triggers.length) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'discover-dialog';
  dialog.setAttribute('aria-labelledby','discover-title');
  dialog.innerHTML = `
    <div class="discover-top">
      <h2 id="discover-title">Something interesting</h2>
      <form method="dialog"><button class="ghost" type="submit">Close</button></form>
    </div>
    <p class="discover-status" role="status"></p>
    <article hidden>
      <img alt="" hidden>
      <div class="discover-copy">
        <p class="discover-meta"></p>
        <h3></h3>
        <a class="discover-source">Open original entry <span aria-hidden="true">→</span></a>
      </div>
    </article>
    <div class="discover-actions"><button type="button" class="ghost" data-another>Try another</button></div>`;
  document.body.append(dialog);

  const status = dialog.querySelector('[role="status"]');
  const another = dialog.querySelector('[data-another]');
  const card = dialog.querySelector('article');
  const image = card.querySelector('img');
  const meta = card.querySelector('.discover-meta');
  const title = card.querySelector('h3');
  const link = card.querySelector('a');
  const key = 'satownsend.lastDiscovery';
  let previous = '', trigger, pending = false, retry = false;
  try { previous = sessionStorage.getItem(key) || ''; } catch(_) {}

  function formatDate(value){
    if(value.length === 4) return value;
    const options = {year:'numeric',month:'long',timeZone:'UTC'};
    if(value.length === 10) options.day = 'numeric';
    return new Intl.DateTimeFormat(undefined,options)
      .format(new Date(value + (value.length === 7 ? '-01' : '') + 'T12:00:00Z'));
  }

  function render(entry){
    const {collections} = window.SiteTimeline;
    const context = [collections[entry.collection],entry.label,formatDate(entry.date)].join(' · ');
    title.textContent = entry.title;
    meta.textContent = context;
    link.href = entry.href;
    image.hidden = !entry.image;
    if(entry.image){
      const original = window.TimelineSource.imageUrl(entry.image);
      const thumb = original + '.thumb.jpg';
      image.onerror = () => {
        if(image.src === thumb) image.src = original;
        else image.hidden = true;
      };
      image.src = thumb;
    } else {
      image.removeAttribute('src');
    }
    card.hidden = false;
    status.textContent = entry.title + '. ' + context;
  }

  async function discover(){
    if(pending) return;
    pending = true;
    // Keep focus on this control while loading, including when it caused the refresh.
    another.setAttribute('aria-disabled','true');
    status.textContent = 'Looking through the collections…';
    card.hidden = true;
    try {
      const {entries,missing} = await window.TimelineSource.load(retry);
      if(!dialog.open) return;
      const entry = choose(entries,previous);
      retry = !entry && missing.length > 0;
      another.textContent = retry ? 'Retry' : 'Try another';
      if(!entry){
        status.textContent = retry ? 'The collections could not be loaded yet.' :
          'There are no dated public entries to show.';
        another.hidden = !retry;
        return;
      }
      previous = entry.href;
      try { sessionStorage.setItem(key,previous); } catch(_) {}
      render(entry);
      another.hidden = !entries.some(item => item.href !== previous);
    } catch(error){
      retry = true;
      another.textContent = 'Retry';
      status.textContent = 'Something went wrong loading the collections.';
      console.warn('Discovery load failed',error);
    } finally {
      pending = false;
      another.removeAttribute('aria-disabled');
    }
  }

  for(const button of triggers){
    button.addEventListener('click',() => {
      trigger = button;
      another.hidden = false;
      dialog.showModal();
      discover();
    });
  }
  another.addEventListener('click',discover);
  dialog.addEventListener('close',() => trigger?.focus());
})();
