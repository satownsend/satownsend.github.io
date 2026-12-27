/* Shared public data for the timeline and the discovery button. */
(function(){
  const {build} = window.SiteTimeline;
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

  let snapshot, pending;

  function load(refresh = false){
    if(pending) return pending;
    if(snapshot && !refresh) return Promise.resolve(snapshot);
    const keys = Object.keys(sources);
    pending = Promise.allSettled(keys.map(key => readSource(sources[key]))).then(responses => {
      const data = {}, missing = [];
      responses.forEach((response,index) => {
        const key = keys[index];
        if(response.status === 'fulfilled') data[key] = response.value;
        else missing.push(sources[key][2]);
      });
      snapshot = {entries:build(data),missing};
      return snapshot;
    }).finally(() => { pending = null; });
    return pending;
  }

  function imageUrl(key){
    return media + key.split('/').map(encodeURIComponent).join('/');
  }

  window.TimelineSource = {load,imageUrl};
})();
