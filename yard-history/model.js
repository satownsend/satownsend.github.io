(function(root){
  const tags = typeof module === 'object' && module.exports
    ? require('../shared/yard-photo-views.js') : root.YardPhotoViews;
  const day = 86400000;
  const truthy = value => /^(true|yes|1)$/i.test(String(value ?? '').trim());
  const privateRow = row => truthy(row.private) || truthy(row.hidden) ||
    /^(private|hidden|owner|owner-only|unlisted)$/i.test(String(row.visibility ?? '').trim());

  function dayNumber(date){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return null;
    const value = Date.parse(date + 'T00:00:00Z');
    return Number.isFinite(value) && new Date(value).toISOString().slice(0,10) === date ? value / day : null;
  }

  const dateAtDay = value => new Date(value * day).toISOString().slice(0,10);

  function viewpoints(rows){
    const photos = new Map();
    const blocked = new Set(rows.filter(row => truthy(row.hideFromGallery) || privateRow(row)).map(row => row.key));
    for(const row of rows){
      if(row.plant_id !== 'yard' || blocked.has(row.key) || !row.key ||
        /\.(mp4|mov|webm|m4v)$/i.test(row.key) ||
        row.key.split('/').some(part => !part || part === '.' || part === '..')) continue;
      const captureDay = dayNumber(row.date);
      if(captureDay === null) continue;
      if(photos.has(row.key)){
        const existing = photos.get(row.key);
        existing.viewTags = tags.normalize([...existing.viewTags,...tags.read(row.viewTags)]);
      } else {
        photos.set(row.key,{key:row.key,date:row.date,day:captureDay,caption:row.caption || '',viewTags:tags.read(row.viewTags)});
      }
    }
    const values = [...photos.values()];
    return tags.choices(values).map(view => {
      const byDay = new Map();
      for(const photo of tags.filter(values,view.value)){
        // Use the latest row for each viewpoint and capture date.
        byDay.set(photo.day,photo);
      }
      const captures = [...byDay.values()].sort((a,b) => a.day - b.day);
      return {value:view.value,label:view.label,captures};
    });
  }

  function nearest(captures, target){
    let lo = 0, hi = captures.length;
    while(lo < hi){
      const mid = Math.floor((lo + hi) / 2);
      if(captures[mid].day < target) lo = mid + 1;
      else hi = mid;
    }
    if(lo === 0) return captures[0] || null;
    if(lo === captures.length) return captures[lo - 1];
    const previous = captures[lo - 1], next = captures[lo];
    return target - previous.day <= next.day - target ? previous : next;
  }

  function pair(selected, reference){
    if(!selected || !reference || selected.day === reference.day) return null;
    return selected.day < reference.day ? [selected,reference] : [reference,selected];
  }

  function observations({plants = [], log = [], sightings = []}){
    const names = new Map(plants.filter(plant => plant.id && plant.id !== 'yard' && plant.name &&
      !truthy(plant.wishlist) && !privateRow(plant)).map(plant => [plant.id,plant.name]));
    const byDate = new Map();
    const group = date => {
      if(!byDate.has(date)) byDate.set(date,{blooms:new Map(),wildlife:new Map()});
      return byDate.get(date);
    };
    for(const row of log){
      const id = row.plantId || row.plant_id;
      if(!names.has(id) || privateRow(row) || dayNumber(row.date) === null ||
        !/^(first bloom|bloom|bloomed|flowered|flowering)$/i.test(String(row.action || '').trim())) continue;
      group(row.date).blooms.set(id,{name:names.get(id),href:'/plants/?' + new URLSearchParams({record:id})});
    }
    for(const row of sightings){
      if(!row.species || !row.id || privateRow(row) || dayNumber(row.date) === null) continue;
      const species = row.species.trim(), key = species.toLowerCase();
      if(!key) continue;
      const records = group(row.date).wildlife;
      if(!records.has(key)) records.set(key,{name:species,href:'/wildlife/?' + new URLSearchParams({sighting:row.id})});
    }
    return byDate;
  }

  const api = {dayNumber,dateAtDay,viewpoints,nearest,pair,observations};
  if(typeof module === 'object' && module.exports) module.exports = api;
  else root.YardHistory = api;
})(typeof window === 'undefined' ? globalThis : window);
