const assert = require('node:assert/strict');
const {memoriesFor} = require('../shared/cat-memories.js');
const {catNames} = require('../shared/photo-sections.js');

const photos = [
  {key:'shared.jpg',category:'Clovis, Tadpole',date:'2025-11-28'},
  {key:'shared.jpg',category:'Tadpole',date:'2025-11-28'},
  {key:'old.jpg',category:'Puck',date:'2018-11-28'},
  {key:'today.jpg',category:'Puck',date:'2026-11-28'},
  {key:'future.jpg',category:'Puck',date:'2027-11-28'},
  {key:'yesterday.jpg',category:'Puck',date:'2018-11-27'},
  {key:'hidden.jpg',category:'Puck',date:'2020-11-28',hideFromGallery:true},
  {key:'video.mp4',category:'Puck',date:'2020-11-28'},
  {key:'leap.jpg',category:'Puck',date:'2020-02-29'},
  {key:'invalid.jpg',category:'Puck',date:'2021-02-29'},
];
const adoption = {cat:'Puck',label:'Puck was adopted',date:'2019-11-28'};
const matched = memoriesFor('2026-11-28',photos,[adoption],catNames);
assert.deepEqual(matched.map(item => item.key || item.label),['shared.jpg','Puck was adopted','old.jpg']);
assert.deepEqual(matched[0].names,['Clovis','Tadpole']);
assert.deepEqual(memoriesFor('2028-02-29',photos,[],catNames).map(item => item.key),['leap.jpg']);
assert.deepEqual(memoriesFor('2026-11-29',photos,[adoption],catNames),[]);
console.log('Anniversary matches, shared names, milestones, leap day, and empty dates passed');
