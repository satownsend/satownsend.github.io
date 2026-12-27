const assert = require('node:assert/strict');
const {choose} = require('../shared/discover.js');

const plant = {href:'/plants/?record=maple',collection:'plants',label:'Planting'};
const plantingPhoto = {href:'/plants/?record=maple&photo=maple.jpg',collection:'plants'};
const plantAgain = {...plant,label:'Repotting'};
const cat = {href:'/cats/?photo=tadpole.jpg#photos',collection:'cats'};
const entries = [plant,plantAgain,plantingPhoto,cat];

assert.equal(choose([],'',() => 0),null);
assert.equal(choose([plant],plant.href,() => 0),plant);
assert.equal(choose(entries,plant.href,() => 0),plantingPhoto);
assert.equal(choose(entries,cat.href,() => .999),plantingPhoto);
assert.equal(choose(entries,'',() => .55),cat);
assert.equal(choose(entries,plant.href,() => .999),cat);
console.log('Discovery handles sparse collections and avoids repeated source links');
