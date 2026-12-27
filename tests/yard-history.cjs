const assert = require('node:assert/strict');
const {dayNumber,dateAtDay,viewpoints,nearest,pair,observations} = require('../yard-history/model.js');
const day = dayNumber;

assert.equal(dateAtDay(day('2024-02-29')),'2024-02-29');
assert.equal(day('2023-02-29'),null);
assert.equal(day('2024-02'),null);
const rows = [
  {plant_id:'yard',key:'photos/first.jpg',date:'2023-04-08',viewTags:'Porch'},
  {plant_id:'yard',key:'photos/middle.jpg',date:'2024-04-08',viewTags:'porch | Office'},
  {plant_id:'yard',key:'photos/later.jpg',date:'2025-10-11',viewTags:' PORCH '},
  {plant_id:'yard',key:'photos/update.jpg',date:'2025-10-11',viewTags:'Porch'},
  {plant_id:'plant',key:'photos/not-yard.jpg',date:'2025-10-11',viewTags:'Porch'},
  {plant_id:'yard',key:'photos/invalid.jpg',date:'2025-11-31',viewTags:'Porch'},
  {plant_id:'yard',key:'photos/hidden.jpg',date:'2024-05-01',viewTags:'Porch',hideFromGallery:'TRUE'},
  {plant_id:'yard',key:'photos/hidden.jpg',date:'2024-05-01',viewTags:'Porch'},
  {plant_id:'yard',key:'photos/untagged.jpg',date:'2024-05-01',viewTags:''},
  {plant_id:'yard',key:'photos/video.mov',date:'2024-05-01',viewTags:'Porch'},
];
const built = viewpoints(rows);
assert.deepEqual(built.map(row => [row.label,row.captures.length]),[['Office',1],['Porch',3]]);
const [first,middle,last] = built[1].captures;
assert.equal(last.key,'photos/update.jpg');
assert.equal(nearest([first,middle,last],day('2024-01-02')),middle);
assert.equal(nearest([first,middle,last],day('2024-10-09')),middle);
assert.equal(nearest([first,middle,last],day('2022-01-01')),first);
assert.equal(nearest([],day('2024-10-09')),null);
assert.equal(nearest([{day:10},{day:20}],15).day,10);
assert.deepEqual(pair(last,first),[first,last]);
assert.deepEqual(pair(first,last),[first,last]);
assert.equal(pair(first,first),null);
assert.doesNotMatch(JSON.stringify(built),/hidden|untagged|not-yard|video|invalid/);

const obs = observations({
  plants:[{id:'p',name:'Witch hazel'},{id:'q',name:'Wishlist',wishlist:'TRUE'}],
  log:[
    {plantId:'p',date:'2024-02-29',action:'First bloom'},
    {plantId:'p',date:'2024-02-29',action:'flowered'},
    {plantId:'p',date:'2024-03-01',action:'watered',note:'Could be blooming'},
    {plantId:'q',date:'2024-02-29',action:'bloom'},
    {plantId:'yard',date:'2024-02-29',action:'bloom'},
  ],
  sightings:[
    {id:'a&b',species:'Junco',date:'2024-02-29'},
    {id:'c',species:'junco',date:'2024-02-29'},
    {id:'d',species:'Titmouse',date:'2024-02-28',visibility:'private'},
  ],
});
assert.equal(obs.size,1);
assert.deepEqual([...obs.get('2024-02-29').blooms.values()],[{name:'Witch hazel',href:'/plants/?record=p'}]);
assert.deepEqual([...obs.get('2024-02-29').wildlife.values()],[{name:'Junco',href:'/wildlife/?sighting=a%26b'}]);
console.log('Yard history matches viewpoints, preserves dates and gaps, and filters observations');

const fs = require('node:fs');
const vm = require('node:vm');
const Model = require('../yard-history/model.js');
const {parseCSV} = require('../backyard-year/model.js');

function stub(id){
  return {
    id, dataset:{}, hidden:false, children:[], attrs:{}, handlers:{}, isConnected:true,
    classList:{toggle(){}},style:{setProperty(){}},
    addEventListener(type,listener){ this.handlers[type] = listener; },
    setAttribute(name,value){ this.attrs[name] = value; },
    append(...kids){ this.children.push(...kids); },
    replaceChildren(...kids){ this.children = kids; },
    removeAttribute(name){ delete this[name]; },
  };
}

async function verifyViewer(){
  const nodes = new Map();
  const get = id => {
    if(!nodes.has(id)) nodes.set(id,stub(id));
    return nodes.get(id);
  };
  const page = {};
  const intervals = new Map();
  let renderTimer = 0, access = null, authenticatedReads = 0;
  const gauth = {token:() => access};
  const historical = {
    dateAt:() => '2026-12-27',shift:() => '2026-12-26',
    context:(_,year) => ({year}),
    loadComparison:async ({year}) => ({items:[{date:year+'-04-08',hi:62,lo:43,pcp:0}]}),
  };
  vm.runInNewContext(fs.readFileSync('yard-history/app.js','utf8'),{
    window:{GAuth:gauth,YardHistory:Model,BackyardYear:{parseCSV},THEMES:[],
      addEventListener(type,listener){ page[type] = listener; }},
    document:{getElementById:get,createElement:() => stub(''),addEventListener(){}},
    HistoricalWeather:historical,
    Option:function(label,value){ this.label = label; this.value = value; },
    AbortSignal,URLSearchParams,
    setInterval(fn){ intervals.set(++renderTimer,fn); return renderTimer; },
    clearInterval(id){ intervals.delete(id); },
    fetch:async (url,options) => {
      if(url.startsWith('https://sheets.googleapis.com/')){
        authenticatedReads++;
        assert.equal(options.headers.Authorization,'Bearer fixture-token');
        assert.equal(options.cache,'no-store');
        return {ok:true,json:async () => ({values:[
          ['plant_id','key','date','viewTags'],
          ['yard','fixture/spring.jpg','2023-04-08','Porch'],
          ['yard','fixture/fall.jpg','2024-10-11','Porch'],
        ]})};
      }
      assert.equal(options.credentials,'omit');
      return {ok:true,text:async () => 'id,name,species,date'};
    },
  });
  const $ = key => get('history-' + key);
  assert.equal(authenticatedReads,0);
  assert.equal($('viewer').hidden,true);
  assert.equal($('sign-in').hidden,false);

  access = 'fixture-token';
  $('compare').checked = true;
  page.storage();
  await new Promise(setImmediate);
  assert.equal(authenticatedReads,1);
  assert.equal($('viewer').hidden,false);
  assert.equal($('reference').children.length,2);
  // The DOM normally selects the first option when it is inserted.
  $('reference').value = '2023-04-08';
  $('reference').handlers.change();
  assert.equal($('split').hidden,false);
  assert.match($('before').src,/spring\.jpg$/);
  assert.match($('after').src,/fall\.jpg$/);

  $('date').value = day('2024-10-01');
  $('date').handlers.input();
  assert.match($('gap').textContent,/No photo on the selected date.*10 days later/);

  $('play').handlers.click();
  assert.equal($('split').hidden,true);
  assert.match($('after').src,/spring\.jpg$/);
  [...intervals.values()].at(-1)();
  assert.match($('after').src,/fall\.jpg$/);

  access = null;
  page.storage();
  assert.equal($('viewer').hidden,true);
  assert.equal($('sign-in').hidden,false);
  assert.equal($('after').src,undefined);
  assert.equal($('context').children.length,0);
  console.log('Yard history viewer gates photo loads, compares and plays captures, and clears on sign-out');
}
verifyViewer().catch(error => { console.error(error); process.exitCode = 1; });
