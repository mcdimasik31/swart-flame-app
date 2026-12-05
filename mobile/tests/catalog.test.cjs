const test=require('node:test');
const assert=require('node:assert/strict');
const {parseCatalog,safeHttps,MAX_CATALOG_BYTES}=require('../src/catalogSchema.ts');
const empty=require('../src/catalog.local.json');
const example=()=>({...empty,books:[{id:'one',titleRu:'Книга',read:'https://example.com/book'}]});
test('local fallback is valid',()=>assert.equal(parseCatalog(JSON.stringify(empty)).author.name,'Swart Flame'));
test('valid catalog preserves Cyrillic and HTTPS',()=>assert.equal(parseCatalog(JSON.stringify(example())).books[0].titleRu,'Книга'));
test('rejects duplicate IDs',()=>{const v=example();v.books.push({...v.books[0]});assert.throws(()=>parseCatalog(JSON.stringify(v)));});
test('rejects blank IDs',()=>{const v=example();v.books[0].id='   ';assert.throws(()=>parseCatalog(JSON.stringify(v)));});
test('rejects missing sections',()=>{const v=example();delete v.tracks;assert.throws(()=>parseCatalog(JSON.stringify(v)));});
test('rejects unsupported schema',()=>assert.throws(()=>parseCatalog(JSON.stringify({...empty,schemaVersion:2}))));
test('rejects unsafe URLs',()=>{for(const u of ['http://example.com','javascript:alert(1)','file:///tmp','https://user:pass@example.com']){assert.equal(safeHttps(u),false);const v=example();v.books[0].read=u;assert.throws(()=>parseCatalog(JSON.stringify(v)));}});
test('rejects oversized UTF-8 data',()=>assert.throws(()=>parseCatalog('я'.repeat(MAX_CATALOG_BYTES/2+1)),/too large/));

test('supports new sections without breaking existing catalogs',()=>{const v=example();delete v.merch;delete v.treasure;delete v.tournament;delete v.game;const c=parseCatalog(JSON.stringify(v));for(const key of ['merch','treasure','tournament','game'])assert.deepEqual(c[key],[]);});
test('new sections reject invalid links',()=>{const v=example();v.merch=[{id:'m1',titleRu:'Футболка',buy:'http://example.com'}];assert.throws(()=>parseCatalog(JSON.stringify(v)));});
test('Russian catalog title required',()=>{const v=example();v.books=[{id:'en',titleEn:'Only English'}];assert.throws(()=>parseCatalog(JSON.stringify(v)));});

test('new home sections default to empty',()=>{const v=example();delete v.promotions;delete v.results;const c=parseCatalog(JSON.stringify(v));assert.deepEqual(c.promotions,[]);assert.deepEqual(c.results,[]);});
test('product identifiers are optional',()=>assert.equal(parseCatalog(JSON.stringify(example())).books[0].productId,''));
