/* Editorial selection for the annual recap. Source records stay in the timeline. */
(function(root){
  const chapters = [
    {key:'backyard',title:'Backyard',collections:['plants','wildlife']},
    {key:'cats',title:'Cats',collections:['cats']},
    {key:'photography',title:'Photography',collections:['photography']},
    {key:'instruments',title:'Instruments',collections:['instruments']},
    {key:'beer',title:'Beer',collections:['beer']},
  ];
  const limit = 3;
  const validYear = year => /^(?!0000)\d{4}$/.test(year || '');
  const validRef = ref => /^[a-f0-9]{24}$/.test(ref || '');

  async function reference(entry, subtle = root.crypto.subtle){
    // Keep record identities, which may include deduplication notes, out of links.
    const bytes = await subtle.digest('SHA-256',new TextEncoder().encode(entry.id));
    return Array.from(new Uint8Array(bytes,0,12),byte => byte.toString(16).padStart(2,'0')).join('');
  }

  function unique(entries){
    const seen = new Set();
    return entries.filter(entry => {
      if(seen.has(entry.href)) return false;
      seen.add(entry.href);
      return true;
    });
  }

  function defaultFeatures(pool,cover){
    const lead = pool.find(entry => entry.image && entry !== cover) || pool.find(entry => entry.image) || pool[0];
    if(!lead) return [];
    const others = pool.filter(entry => entry !== lead && entry !== cover);
    const milestone = others.find(entry => entry.label !== 'Photo' && entry.label !== 'Video');
    const picked = milestone ? [lead,milestone] : [lead];
    const spare = others.filter(entry => !picked.includes(entry));
    // Prefer another part of the year if there is one.
    const differentMonth = spare.find(entry => entry.date.slice(0,7) !== lead.date.slice(0,7));
    if(differentMonth) picked.push(differentMonth);
    for(const entry of spare){
      if(picked.length >= limit) break;
      if(!picked.includes(entry)) picked.push(entry);
    }
    if(picked.length < Math.min(pool.length,limit) && cover && !picked.includes(cover) && pool.includes(cover)){
      picked.push(cover);
    }
    return picked;
  }

  function edition(entries,year,params){
    const dated = entries.filter(entry => entry.date.slice(0,4) === year);
    const coverOptions = unique(dated.filter(entry => entry.image));
    const cover = coverOptions.find(entry => entry.ref === params.get('cover')) || coverOptions[0] || null;
    const sections = chapters.map(chapter => {
      const pool = unique(dated.filter(entry => chapter.collections.includes(entry.collection)));
      const byRef = new Map(pool.map(entry => [entry.ref,entry]));
      const requested = params.get(chapter.key);
      const features = requested === null ? defaultFeatures(pool,cover) :
        [...new Set(requested.split('.'))].filter(validRef).map(ref => byRef.get(ref)).filter(Boolean).slice(0,limit);
      return {...chapter,pool,features};
    });
    return {year,dated,cover,coverOptions,sections};
  }

  function curatedParams(book, original){
    const params = new URLSearchParams(original);
    params.set('year',book.year);
    if(book.cover) params.set('cover',book.cover.ref);
    else params.delete('cover');
    for(const section of book.sections){
      // An empty value is intentional. Omission means automatic selection.
      params.set(section.key,section.features.map(entry => entry.ref).join('.'));
    }
    return params;
  }

  const api = {chapters,limit,validYear,reference,edition,curatedParams};
  if(typeof module === 'object' && module.exports) module.exports = api;
  else root.SiteYearbook = api;
})(typeof window === 'undefined' ? globalThis : window);
