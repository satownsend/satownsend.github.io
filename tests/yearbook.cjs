const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
const {edition,curatedParams,reference,validYear} = require('../yearbook/model.js');

const entry = (ref, collection, date, {image = '',href = '/record/' + ref,label = 'Milestone'} = {}) =>
  ({ref:ref.repeat(24),collection,date,image,href,label,title:ref});
const entries = [
  entry('a','plants','2026-10-02',{image:'tree.jpg',label:'Photo'}),
  entry('b','wildlife','2026-08-12',{image:'bird.jpg',label:'Wildlife sighting'}),
  entry('c','plants','2026-05-02'),
  entry('d','plants','2026-01'),
  entry('e','cats','2026-05',{image:'cat.jpg'}),
  entry('f','photography','2025',{image:'stars.jpg'}),
  entry('1','beer','2026-04-01',{href:'/beer/?record=one'}),
  entry('2','beer','2026-02',{href:'/beer/?record=one'}),
  entry('3','instruments','2026-03-19'),
];
const book = edition(entries,'2026',new URLSearchParams());
assert.equal(book.dated.length,8);
assert.equal(book.cover.image,'tree.jpg');
assert.deepEqual(book.sections.map(chapter => chapter.title),['Backyard','Cats','Photography','Instruments','Beer']);
assert.equal(book.sections[0].pool.length,4);
assert.equal(book.sections[0].features.length,3);
assert.equal(book.sections[2].pool.length,0);
assert.equal(book.sections[4].pool.length,1);

const direct = new URLSearchParams({
  year:'2026',cover:'e'.repeat(24),backyard:['d','c','c','f','a','b'].map(ref=>ref.repeat(24)).join('.'),
  cats:'',
});
const curated = edition(entries,'2026',direct);
assert.equal(curated.cover.image,'cat.jpg');
assert.deepEqual(curated.sections[0].features.map(entry=>entry.title),['d','c','a']);
assert.equal(curated.sections[1].features.length,0);
const shared = curatedParams(curated,new URLSearchParams('year=2026'));
assert.deepEqual(edition(entries,'2026',shared),curated);
assert.equal(edition(entries,'2025',shared).cover.image,'stars.jpg');
assert.equal(edition(entries,'2024',new URLSearchParams()).cover,null);
assert.equal(validYear('0000'),false);
assert.equal(validYear('2026'),true);
assert.equal(validYear('26'),false);

(async()=>{
  const id = 'sighting:deduplication notes should stay out of the link';
  const ref = await reference({id},webcrypto.subtle);
  assert.match(ref,/^[0-9a-f]{24}$/);
  assert.equal(await reference({id},webcrypto.subtle),ref);
  assert.notEqual(await reference({id:id+'2'},webcrypto.subtle),ref);
  console.log('Yearbook defaults, sparse years, capped chapter picks, stable opaque references, and shared state passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
