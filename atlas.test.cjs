'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { spawnSync } = require('node:child_process')
const path = require('node:path')
const { tmpdir } = require('node:os')
const atlas = require('./atlas.js')
const sample = require('./sample.js')
const bundle = require('./bundle.cjs')

const files = data => Object.entries(data).map(([tag,entries]) =>
  ({name:'app_' + tag + '.arb', text: JSON.stringify(entries)}))
const audit = (data, template = 'en') => atlas.audit(atlas.load(files(data)), template)
const cell = (r,key,locale) => r.rows.get(key).get(locale)
const cli = args => spawnSync(process.execPath, [path.join(__dirname,'cli.cjs'), ...args], { encoding:'utf8' })

test('example accounts for all 56 results and four edits', () => {
  const r = atlas.audit(atlas.load(sample),'en')
  assert.deepEqual(r.counts,{direct:32, inherited:18, fallback:5, blank:1})
  assert.equal(r.plan.length,4)
  assert.deepEqual(r.plan.find(edit=>edit.target === 'ar' && edit.key === 'eta').affects,['ar','ar_EG'])
  assert.deepEqual(atlas.trace(r,'ar_EG','eta'), ['ar_EG','ar','en'])
  assert.deepEqual(atlas.trace(r,'zh_Hant_TW','checkout'), ['zh_Hant_TW','zh_Hant'])
  assert.deepEqual(atlas.trace(r,'zh_Hant_TW','gift'), ['zh_Hant_TW','zh_Hant','zh'])
})

test('inherits from the base even when that base is the template', () => {
  const r = audit({ en:{title:'Name'}, en_GB:{} })
  assert.equal(cell(r,'title','en_GB').status,'inherited')
  assert.equal(r.plan.length,0)
})

test('language-script-region never jumps sideways to language-region', () => {
  const r = audit({ en:{x:'X'}, zh:{x:'base'}, zh_TW:{x:'region'}, zh_Hant_TW:{} })
  assert.equal(cell(r,'x','zh_Hant_TW').text,'base')
  assert.deepEqual(atlas.trace(r,'zh_Hant_TW','x'),['zh_Hant_TW','zh'])
})

test('a blank override suppresses its ancestors and affects its descendants', () => {
  const r = audit({en:{x:'Yes'}, zh:{x:'base'}, zh_Hant:{x:'   '}, zh_Hant_TW:{} })
  assert.equal(cell(r,'x','zh_Hant_TW').status,'blank')
  assert.deepEqual(r.plan,[{target:'zh_Hant', key:'x', issue:'blank', affects:['zh_Hant','zh_Hant_TW']}])
})

test('one empty template message does not mask a missing base edit', () => {
  const r = audit({ en:{x:''}, fr:{}, fr_CA:{x:'Bon'} })
  assert.deepEqual(r.emptyTemplate,['x'])
  assert.equal(r.plan[0].issue,'missing')
  assert.equal(r.plan[0].target,'fr')
  assert.deepEqual(r.plan[0].affects,['fr'])
})

test('only template keys count and metadata is ignored', () => {
  const r = audit({en:{x:'{n, plural, other{# items}}', '@x':{description:'An example'}},
    ar:{extra:'مفتاح', '@@last_modified':'2020-01-01'}})
  assert.deepEqual(r.keys,['x'])
  assert.deepEqual(r.extra,[{locale:'ar',key:'extra'}])
})

test('safe arbitrary message IDs and nested metadata', () => {
  const bundles = atlas.load([
    {name:'app_en.arb',text:'\uFEFF{"__proto__":"a","constructor":"x","@k":{"name":"n","nested":[{"x":1}]}}'},
    {name:'app_fr.arb',text:'{"constructor":"c"}'}
  ])
  const r = atlas.audit(bundles,'en')
  assert.equal(cell(r,'constructor','fr').status,'direct')
  assert.equal(cell(r,'__proto__','fr').status,'fallback')
})

test('escaped duplicate top-level keys are rejected', () => {
  assert.throws(()=>atlas.load([{name:'app_en.arb',text:'{"hello":"A","h\\u0065llo":"B"}'}]),/Duplicate top-level/)
})

test('checks locale hints, duplicate locales and missing base files', () => {
  assert.throws(()=>audit({en:{x:'Hi'},fr:{'@@locale':'it'}}),/Filename suggests/)
  assert.throws(()=>atlas.load([{name:'a.arb',text:'{}'}]),/Add @@locale/)
  assert.throws(()=>atlas.load([...files({en:{}}),...files({en:{}})]),/Duplicate locale/)
  assert.throws(()=>audit({en:{x:'Hi'},es_MX:{}}),/Missing es base/)
  assert.throws(()=>audit({en:{x:'Hi'},zh_Hant:{}}),/Missing zh base/)
  assert.throws(()=>audit({en:{}}),/no messages/)
  assert.throws(()=>audit({en:{x:'Hi'}},'es'),/not found/)
})

test('bad JSON and non-string messages fail without echoing the value', () => {
  assert.throws(()=>atlas.load([{name:'en.arb',text:'{"hello": "PRIVATE" "oops"}'}]),
    err=>/Invalid JSON/.test(err.message) && !err.message.includes('PRIVATE'))
  for (const value of [null,1,true,[],{}]) assert.throws(()=>audit({en:{x:value}}), /string message/)
})

test('script and numeric region normalization with explicit locale', () => {
  assert.equal(atlas.normalize('ZH-hant-tw'),'zh_Hant_TW')
  assert.equal(atlas.normalize('es-419'),'es_419')
  assert.throws(()=>atlas.normalize('x_invalid'),/Expected a locale/)
  const a = atlas.load([{name:'strings.arb',text:'{"@@locale":"fil","ok":"Oo"}'}])
  assert.ok(a.has('fil'))
  const r = audit({en:{x:'Hi'},es:{},es_419:{'@@locale':'es-419'}})
  assert.equal(r.warnings.length,1)
})

test('baseline reports only new or changed failures and removals separately', () => {
  const previous = audit({en:{a:'A',b:'B',c:'C'},fr:{a:'une'},es:{}})
  const current = audit({en:{a:'A',b:'B'},fr:{}})
  const report = atlas.summarize(current,previous)
  assert.deepEqual(report.changes,[{key:'a',locale:'fr',status:'fallback',origin:'en',previous:'direct'}])
  assert.deepEqual(report.removedKeys,['c'])
  assert.deepEqual(report.removedLocales,['es'])
  assert.deepEqual(atlas.summarize(current,current).changes,[])
})

test('exports omit message text and metadata', () => {
  const r = audit({en:{title:'secret-template', '@title':{description:'secret-hint'}},fr:{title:'secret-value'}})
  assert.doesNotMatch(JSON.stringify(atlas.summarize(r)), /secret-/)
})

test('one-file build embeds all local modules with no external resources', () => {
  const html = bundle()
  assert.doesNotMatch(html, /<script src=|<link rel="stylesheet"/)
  assert.match(html,/connect-src 'none'/)
  assert.match(html,/const ArbAtlas =/)
  assert.equal((html.match(/<script>/g)||[]).length,3)
})

test('CI uses exit 1 only for findings and 2 for malformed inputs', t => {
  const root = fs.mkdtempSync(path.join(tmpdir(),'arb-atlas-'))
  t.after(()=>fs.rmSync(root,{recursive:true, force:true}))
  const before = path.join(root,'before')
  const now = path.join(root,'now')
  for(const folder of [before, now]) {
    fs.mkdirSync(folder)
    for (const f of files({en:{x:'X',y:'Y'},fr:{x:'F'}})) fs.writeFileSync(path.join(folder,f.name),f.text)
  }
  const args = [now,'--template','en','--check','--json']
  assert.equal(cli(args).status,1)
  const compareArgs = [...args,'--base',before]
  assert.equal(cli(compareArgs).status,0)
  fs.writeFileSync(path.join(now,'app_fr.arb'),'{}')
  const result = cli(compareArgs)
  assert.equal(result.status,1)
  assert.equal(JSON.parse(result.stdout).changes.length,1)
  fs.writeFileSync(path.join(now,'app_fr.arb'),'bad json')
  assert.equal(cli(args).status,2)
  assert.equal(cli(['--demo']).status,0)
  assert.equal(cli(['--demo','--check']).status,1)
})

test('every suggested edit removes its listed findings without changing unrelated direct values', () => {
  for(let i = 0; i < 81; i++) {
    let seed = i
    const data = {en:{greeting:'Hi'}}
    for (const locale of ['zh','zh_Hant','zh_Hant_TW','zh_TW']) {
      data[locale] = [{},{greeting:''},{greeting:locale}][seed%3]
      seed = Math.floor(seed/3)
    }
    const before = audit(data)
    for(const edit of before.plan) data[edit.target][edit.key] = 'Translated'
    const after = audit(data)
    assert.equal(after.plan.length,0)
    for(const locale of before.locales) {
      const original = cell(before,'greeting',locale)
      if (!atlas.needsReview(original.status)) assert.equal(cell(after,'greeting',locale).text,original.text)
    }
  }
})
