const assert = require('node:assert/strict');
const {build,date,filter} = require('../timeline/model.js');

assert.equal(date('1999'),'1999');
assert.equal(date('2024-02'),'2024-02');
assert.equal(date('2024-02-29'),'2024-02-29');
for(const invalid of ['','2025-02-29','2024-04-31','2024-00','2024-13','2024-03-00','0000','October 2024']){
  assert.equal(date(invalid),'');
}

const data = {
  plants:[
    {id:'tree',name:'Maple',purchased:'2024-02',planted:'2024-04-09'},
    {id:'yard',name:'Private yard',planted:'2024-01-02'},
    {id:'wish',name:'Wishlist only',wishlist:'TRUE',planted:'2024-01-02'},
    {id:'private',name:'Hidden plant',visibility:'private',planted:'2024-01-02'},
  ],
  plantLog:[
    {plantId:'tree',date:'2024-04-09',action:'planted'},
    {plantId:'tree',date:'2024-05-09',action:'repotted',note:'Internal note'},
    {plantId:'yard',date:'2024-05-09',action:'repotted'},
  ],
  plantPhotos:[
    {plant_id:'yard',key:'yard/secret.jpg',date:'2024-01-02'},
    {plant_id:'tree',key:'plants/maple.jpg',date:'2024-05-01'},
    {plant_id:'tree',key:'plants/hidden.jpg',date:'2024-05-01',hideFromGallery:'TRUE'},
  ],
  sightings:[
    {id:'bird',species:'Pileated woodpecker',date:'2024-06-10',location:'Feeder'},
    {id:'duplicate',species:'Pileated woodpecker',date:'2024-06-10',location:'Feeder'},
    {id:'second',species:'Pileated woodpecker',date:'2024-06-10',location:'Woods'},
  ],
  wildlifePhotos:[
    {sighting_id:'duplicate',key:'wildlife/woodpecker.jpg',date:'2024-06-10'},
    {sighting_id:'bird',key:'wildlife/older.jpg',date:'2024-06-09'},
  ],
  photos:[
    {key:'photography/cats/a.jpg',category:'Tadpole, Clovis, tadpole',date:'2024-06-10'},
    {key:'photography/cats/a.jpg',category:'Clovis',date:'2024-06-10'},
    {key:'photography/trips/b&c.jpg',title:'Mountain walk',date:'2023'},
    {key:'photography/no-date.jpg',date:''},
    {key:'plants/hidden.jpg',date:'2024-05-01'},
  ],
  catProfiles:[{cat:'Puck',born:'2007',adopted:'2008-05',died:'2021-05-30'}],
  brews:[{id:'brew&1',name:'Porter',brewDate:'2024-06-12'}],
  beerPhotos:[{brew_id:'brew&1',key:'beer/porter.webm',date:'2024-06-13'}],
  instruments:[{id:'guitar',make:'Fender',model:'Telecaster',datePurchased:'2019-06'}],
  maintenance:[{instrument_id:'guitar',type:'Strings',date:'2024-06-23'}],
  medical:[{cat:'Puck',title:'Private medical',date:'2024-01-02'}],
};
const entries = build(data);
assert.deepEqual(new Set(entries.map(row => row.collection)),new Set(['plants','wildlife','cats','photography','beer','instruments']));
assert.equal(entries.filter(row => row.title === 'Maple' && row.label === 'Planting').length,1);
assert.equal(entries.filter(row => row.image === 'photography/cats/a.jpg').length,1);
assert.equal(entries.find(row => row.image === 'photography/cats/a.jpg').title,'Tadpole and Clovis');
assert.equal(filter(entries,{year:'2024',month:'06',collection:'wildlife'}).length,3);
const visit = entries.find(row => row.image === 'wildlife/woodpecker.jpg');
assert.equal(visit.href,'/wildlife/?sighting=bird');
assert.match(visit.mediaHref,/sighting=duplicate&photo=wildlife%2Fwoodpecker.jpg/);
assert.equal(entries.find(row => row.title === 'Mountain walk').href,'/photography/?photo=photography%2Ftrips%2Fb%26c.jpg');
assert.equal(entries.find(row => row.title === 'Porter' && row.label === 'Brew day').href,'/beer/?record=brew%261');
assert.equal(entries.find(row => row.label === 'Video').image,'');
assert.equal(filter(entries,{year:'2023',month:'01'}).length,0);
assert.equal(filter(entries,{year:'2023'}).length,1);
assert.deepEqual(entries.map(row => row.date),entries.map(row => row.date).sort().reverse());
assert.doesNotMatch(JSON.stringify(entries),/private|secret|wishlist|hidden\.jpg|Internal note/i);
assert.deepEqual(build({}),[]);
console.log('Site timeline date precision, public filtering, deduplication, source links, and collection filters passed');
