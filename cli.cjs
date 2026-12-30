#!/usr/bin/env node
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { parseArgs } = require('node:util')
const atlas = require('./atlas.js')

function read(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.name.endsWith('.arb')).sort((a,b) => a.name.localeCompare(b.name))
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let total = 0
  return atlas.load(entries.map(entry => {
    if (!entry.isFile()) throw Error('Expected a regular file: ' + entry.name)
    const target = path.join(dir, entry.name)
    total += fs.statSync(target).size
    if (total > 32 * 1024 ** 2) throw Error('Select a smaller catalog (32 MiB maximum).')
    return { name: entry.name, text: decoder.decode(fs.readFileSync(target)) }
  }))
}

function printPlan(result) {
  const { counts, plan, template, keys, locales, changes, compared } = result
  const clean = text => String(text).replace(/[\p{Cc}\p{Cf}]/gu, '?')
  const lines = [
    'ARB Atlas  /  template ' + template + '  /  ' + keys + ' messages  /  ' + locales.length + ' targets',
    Object.entries(counts).map(([k,v]) => k + ' ' + v).join('  ·  '),
    '', 'Suggested edits for the current catalog (' + plan.length + ')'
  ]
  for (const edit of plan) {
    lines.push('  ' + edit.target + '   ' + clean(edit.key) + '   ' + edit.issue + ' → ' + edit.affects.join(', '))
  }
  for (const warning of result.warnings) lines.push('Warning: ' + clean(warning))
  for (const entry of result.extra) lines.push('Outside template: ' + entry.locale + ' / ' + clean(entry.key))
  for (const key of result.emptyTemplate) lines.push('Blank template message: ' + clean(key))
  for (const key of result.removedKeys) lines.push('Removed key: ' + clean(key))
  for (const locale of result.removedLocales) lines.push('Removed locale: ' + locale)
  if (compared) {
    lines.push('', 'New fallback or blank results (' + changes.length + ')')
    for (const c of changes) {
      lines.push('  ' + c.locale + '   ' + clean(c.key) + '   ' + (c.previous ?? 'new') + ' → ' + c.status)
    }
  }
  console.log(lines.join('\n'))
}

function main() {
  const {values:v, positionals} = parseArgs({allowPositionals:true, options:{
    demo:{type:'boolean'}, template:{type:'string'}, base:{type:'string'},
    check:{type:'boolean'}, json:{type:'boolean'}, help:{type:'boolean', short:'h'}
  }})
  if (v.help) {
    console.log('node cli.cjs DIR --template en [--base OLD_DIR] [--check] [--json]\n' +
      'node cli.cjs --demo [--json]\nReads a single folder of .arb files. --base compares issues by locale and key.')
    return
  }
  if (v.demo ? positionals.length || v.base !== undefined : positionals.length !== 1 || !v.template) {
    throw Error('Provide one directory and --template LOCALE, or use --demo. See --help.')
  }
  const template = v.template ?? 'en'
  const bundles = v.demo ? atlas.load(require('./sample.js')) : read(positionals[0])
  const report = atlas.audit(bundles, template)
  const before = v.base !== undefined ? atlas.audit(read(v.base), template) : null
  if (!report.locales.length) throw Error('Include at least one target locale.')
  const result = atlas.summarize(report, before)
  if (v.json) console.log(JSON.stringify(result, null, 2))
  else printPlan(result)
  if (v.check && (result.changes.length || result.newBlankTemplate.length)) process.exitCode = 1
}

try { main() } catch (error) {
  console.error('arb-atlas:', error.message.replace(/[\p{Cc}\p{Cf}]/gu, '?'))
  process.exitCode = 2
}
