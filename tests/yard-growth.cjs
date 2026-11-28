const assert = require('node:assert/strict');

(async () => {
  const {mappedPlants, PROFILES, dimensions, calendarColor} = await import('../yard-3d/scenes/growth-model.js');
  const plants = [{id:'live'}, {id:'dead',dead:true}, {id:'bad-coordinate'}, {id:'gap'}];
  const saved = [
    {id:'live',mapPos:{x:0,y:1}},
    {id:'dead',mapPos:{x:.5,y:.5}},
    {id:'bad-coordinate',mapPos:{x:-.1,y:.5}},
    {id:'obsolete',mapPos:{x:.5,y:.5}},
  ];
  const pins = mappedPlants(plants,saved);
  assert.deepEqual([...pins.entries()],[['live',{x:0,y:1}]]);
  pins.get('live').x = 0.4;
  assert.equal(saved[0].mapPos.x,0,'sandbox positions must not mutate the source pins');
  const measured = {height:20,width:12,heightRate:1.5,widthRate:2};
  assert.deepEqual(dimensions(PROFILES.tree,measured,0).width,{now:12,low:12,mid:12,high:12});
  assert.deepEqual(dimensions(PROFILES.tree,measured,5).width,{now:12,low:17,mid:22,high:27});
  assert.deepEqual(dimensions(PROFILES.tree,{widthRate:0},10).width,{now:9,low:9,mid:9,high:9});
  assert.equal(dimensions(PROFILES.shrub,{},10).width.mid,8);
  const winter = {s:11,e:2,k:'evergreen'};
  const bloom = {s:2,e:3,k:'bloom'};
  assert.equal(calendarColor([winter,bloom],1),winter);
  assert.equal(calendarColor([winter,bloom],2),bloom);
  assert.equal(calendarColor([winter,bloom],7),null);
  console.log('Planting sandbox pins, measured dimensions, growth ranges and seasonal colors passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
