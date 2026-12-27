/* Build the public timeline from an explicit set of collection records. */
(function(root){
  const photosApi = typeof module === 'object' && module.exports
    ? require('../shared/photo-sections.js') : root.PhotoSections;
  const collections = {
    plants:'Plants', wildlife:'Wildlife', cats:'Cats',
    photography:'Photography', beer:'Beer', instruments:'Instruments',
  };
  const text = value => String(value ?? '').trim();
  const lower = value => text(value).toLowerCase();
  const truthy = value => ['true','yes','1'].includes(lower(value));
  const isPrivate = row => truthy(row.private) || truthy(row.hidden) ||
    ['private','hidden','owner','owner-only','unlisted'].includes(lower(row.visibility));
  const hiddenPhoto = row => isPrivate(row) || truthy(row.hideFromGallery);
  const video = key => /\.(?:mp4|mov|webm|m4v)$/i.test(key);
  const knownKey = key => key && !key.split('/').some(part => !part || part === '.' || part === '..') &&
    !/[\\\x00-\x1f]/.test(key);

  function date(value){
    const raw = text(value);
    const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(raw);
    if(!match || Number(match[1]) < 1) return '';
    const [,year,month,day] = match;
    if(!month) return year;
    if(Number(month) < 1 || Number(month) > 12) return '';
    if(!day) return raw;
    const instant = new Date(raw + 'T12:00:00Z');
    return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0,10) === raw ? raw : '';
  }

  function sourceLink(collection, params = {}){
    const query = new URLSearchParams(params).toString();
    return '/' + collection + '/' + (query ? '?' + query : '') +
      (collection === 'cats' ? (params.photo ? '#photos' : '#field-guide') : '');
  }

  function build(data){
    const rows = key => Array.isArray(data[key]) ? data[key] : [];
    const entries = new Map();
    function add(collection, identity, when, title, label, href, image = ''){
      const recorded = date(when);
      if(!recorded || !title) return null;
      const id = JSON.stringify([collection,identity,recorded]);
      if(entries.has(id)) return entries.get(id);
      const entry = {id, collection, date:recorded, title, label, href, image};
      entries.set(id,entry);
      return entry;
    }
    function publicRecords(key, allowed = () => true){
      const source = rows(key);
      const excluded = new Set(source.filter(row => isPrivate(row) || !allowed(row)).map(row => row.id));
      return new Map(source.filter(row => row.id && !excluded.has(row.id)).map(row => [row.id,row]));
    }
    const plants = publicRecords('plants', row => row.id !== 'yard' && !truthy(row.wishlist));
    const brews = publicRecords('brews');
    const instruments = publicRecords('instruments');
    const sightings = publicRecords('sightings');
    const nameForInstrument = row => [text(row.make),text(row.model)].filter(Boolean).join(' ') || text(row.name);
    for(const [id,row] of plants){
      const link = sourceLink('plants',{record:id});
      add('plants',['purchased',id],row.purchased,text(row.name),'Plant acquired',link);
      if(date(row.planted) !== date(row.purchased)){
        add('plants',['planted',id],row.planted,text(row.name),'Planting',link);
      }
    }
    const plantActions = new Map([
      ['planted','Planting'],['repotted','Repotting'],['moved','Moved'],
      ['trunk measurement','Trunk measurement'],
    ]);
    for(const row of rows('plantLog')){
      const id = row.plantId || row.plant_id;
      const plant = plants.get(id);
      const action = lower(row.action);
      const label = plantActions.get(action) || (/ damage$/.test(action) ? text(row.action) : '');
      if(!plant || isPrivate(row) || !label || (action === 'planted' && date(row.date) === date(plant.purchased))) continue;
      add('plants',[action,id],row.date,text(plant.name),label,sourceLink('plants',{record:id}));
    }
    for(const [id,row] of brews){
      add('beer',['brew',id],row.brewDate,text(row.name),'Brew day',sourceLink('beer',{record:id}));
    }
    for(const [id,row] of instruments){
      add('instruments',['acquired',id],row.datePurchased,nameForInstrument(row),'Instrument acquired',sourceLink('instruments',{record:id}));
    }
    for(const row of rows('maintenance')){
      const id = row.instrument_id;
      const instrument = instruments.get(id);
      if(!instrument || isPrivate(row)) continue;
      const type = text(row.type) || 'Maintenance';
      add('instruments',['maintenance',id,lower(type),text(row.description)],row.date,
        nameForInstrument(instrument),type,sourceLink('instruments',{record:id}));
    }
    const visits = new Map();
    for(const [id,row] of sightings){
      // Preserve separate reports when their recorded location or observation differs.
      const identity = ['sighting',lower(row.species),lower(row.location),lower(row.notes),text(row.time)];
      const entry = add('wildlife',identity,row.date,text(row.species),'Wildlife sighting',sourceLink('wildlife',{sighting:id}));
      if(entry) visits.set(id,entry);
    }
    for(const row of rows('catProfiles')){
      if(isPrivate(row) || !text(row.cat)) continue;
      for(const [field,label] of [['born','Birth'],['adopted','Adoption'],['died','In memory']]){
        add('cats',[field,lower(row.cat)],row[field],text(row.cat),label,sourceLink('cats'));
      }
    }

    const photoTables = ['photos','plantPhotos','wildlifePhotos','beerPhotos','instrumentPhotos'];
    const suppressed = new Set();
    for(const table of photoTables){
      for(const row of rows(table)){
        if(hiddenPhoto(row) || (table === 'plantPhotos' && !plants.has(row.plant_id)) ||
          (table === 'wildlifePhotos' && !sightings.has(row.sighting_id)) ||
          (table === 'beerPhotos' && !brews.has(row.brew_id)) ||
          (table === 'instrumentPhotos' && !instruments.has(row.instrument_id))) suppressed.add(text(row.key));
      }
    }
    const seen = new Set();
    function addPhoto(collection,row,title,record){
      const key = text(row.key);
      const recorded = date(row.date);
      if(!recorded || !knownKey(key) || suppressed.has(key) || seen.has(key)) return;
      const params = record ? {...record, photo:key} : {photo:key};
      const isVideo = video(key);
      const visit = collection === 'wildlife' && visits.get(row.sighting_id);
      if(visit && visit.date === recorded){
        if(!visit.image && !isVideo){
          visit.image = key;
          visit.mediaHref = sourceLink(collection,params);
        }
      } else {
        add(collection,['media',key],recorded,title || (isVideo ? 'Video' : 'Photo'),
          isVideo ? 'Video' : 'Photo',sourceLink(collection,params),isVideo ? '' : key);
      }
      seen.add(key);
    }
    for(const row of rows('plantPhotos')){
      const plant = plants.get(row.plant_id);
      if(plant) addPhoto('plants',row,text(plant.name),{record:row.plant_id});
    }
    for(const row of rows('wildlifePhotos')){
      const sighting = sightings.get(row.sighting_id);
      if(sighting) addPhoto('wildlife',row,text(sighting.species),{sighting:row.sighting_id});
    }
    for(const row of rows('beerPhotos')){
      const brew = brews.get(row.brew_id);
      if(brew) addPhoto('beer',row,text(brew.name),{record:row.brew_id});
    }
    for(const row of rows('instrumentPhotos')){
      const instrument = instruments.get(row.instrument_id);
      if(instrument) addPhoto('instruments',row,nameForInstrument(instrument),{record:row.instrument_id});
    }
    for(const row of rows('photos')){
      const cat = photosApi.isCat(row);
      const category = cat ? photosApi.catNames(row.category).join(' and ') : text(row.category);
      addPhoto(cat ? 'cats' : 'photography',row,text(row.title) || category);
    }
    return [...entries.values()].sort((a,b) => b.date.localeCompare(a.date) ||
      a.collection.localeCompare(b.collection) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  }

  function filter(entries,{year = '', month = '', collection = ''} = {}){
    return entries.filter(entry => (!year || entry.date.slice(0,4) === year) &&
      (!month || entry.date.slice(5,7) === month) && (!collection || entry.collection === collection));
  }

  const api = {build, collections, date, filter};
  if(typeof module === 'object' && module.exports) module.exports = api;
  else root.SiteTimeline = api;
})(typeof window === 'undefined' ? globalThis : window);
