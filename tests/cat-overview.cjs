const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('shared/cat-overview.js','utf8');
const html = fs.readFileSync('cats/index.html','utf8');
const sections = ['overview','field-guide','photos','food','toys','care'];
const panels = sections.map(id => ({
  id, hidden:true, closest(){ return this; }, scrollIntoView(){},
}));
const byId = Object.fromEntries(panels.map(panel => [panel.id,panel]));
byId['medical-records'] = {
  closest:() => byId.care,
  matches:() => false,
  scrollIntoView(){},
};
const links = sections.map(id => ({
  hash:'#' + id,
  setAttribute(name,value){ this[name] = value; },
  removeAttribute(name){ delete this[name]; },
}));
const nav = {querySelectorAll:() => links,scrollIntoView(){}};
const controls = new Map();
const events = {};
const location = {hash:'',search:''};
let galleryPlaying = false;
const window = {addEventListener:(name,fn) => {events[name] = fn;}};
const document = {
  querySelector:() => nav, querySelectorAll:() => panels,
  getElementById:id => byId[id],
  addEventListener:(name,fn) => {events[name] = fn;},
};
const $ = selector => {
  if(!controls.has(selector)) controls.set(selector,{hidden:true,replaceChildren(){}});
  return controls.get(selector);
};
vm.runInNewContext(source,{
  $,document,location,window,URLSearchParams,state:{photos:[]},
  startGallery(){ galleryPlaying = true; },
  stopGallery(){ galleryPlaying = false; },
});

function verify(section){
  assert.deepEqual(panels.filter(panel => !panel.hidden).map(panel => panel.id),[section]);
  assert.deepEqual(links.filter(link => link['aria-current'] === 'page').map(link => link.hash),['#' + section]);
  assert.equal(galleryPlaying,section === 'photos');
}

verify('overview');
for(const section of sections){
  assert.ok(html.includes('href="#' + section + '"'));
  assert.ok(html.includes('id="' + section + '" data-cat-section'));
  location.hash = '#' + section;
  events.popstate();
  verify(section);
}
location.hash = '#food';
events.hashchange();
verify('food');
location.hash = '#medical-records';
events.hashchange();
verify('care');
location.hash = '';
location.search = '?photo=cat.jpg';
events.popstate();
verify('photos');
location.search = '';
events.popstate();
verify('overview');

assert.equal($('#cat-upcoming-care').hidden,true);
$('#cat-overview-medical').hidden = false;
events['cat-upcoming-care-changed']();
assert.equal($('#cat-upcoming-care').hidden,false);
$('#cat-overview-medical').hidden = true;
events['cat-upcoming-care-changed']();
assert.equal($('#cat-upcoming-care').hidden,true);
console.log('Cats sections, legacy links, direct photo links, slideshow state, and care visibility passed');
