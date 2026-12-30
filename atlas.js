'use strict'

// The browser and CLI share this code. No filesystem or DOM access here.
const ArbAtlas = (() => {
  const MAX_CELLS = 500000
  const statuses = ['direct', 'inherited', 'fallback', 'blank']
  const needsReview = status => status === 'fallback' || status === 'blank'
  const language = locale => locale.split('_')[0]

  function normalize(tag) {
    if (typeof tag !== 'string') throw Error('Expected a locale string.')
    const match = /^([a-z]{2,3})(?:[-_]([a-z]{4}))?(?:[-_]([a-z]{2}|\d{3}))?$/i.exec(tag)
    if (!match) throw Error('Expected a locale such as en, ar_EG or zh_Hant_TW.')
    const [, lang, script, region] = match
    return [lang.toLowerCase(), script && script[0].toUpperCase() + script.slice(1).toLowerCase(),
      region?.toUpperCase()].filter(Boolean).join('_')
  }

  function filenameLocale(filename) {
    // Two-letter language suffixes only. Prefer an explicit @@locale for
    // languages with three letters or ambiguous project naming conventions.
    const stem = filename.replace(/\.arb$/i, '')
    const suffix = /(?:^|_)([a-z]{2}(?:[-_][A-Za-z]{4})?(?:[-_](?:[A-Za-z]{2}|\d{3}))?)$/.exec(stem)
    return suffix ? normalize(suffix[1]) : null
  }

  // JSON.parse validates syntax first. A second pass preserves visibility of
  // duplicate resource IDs, including equivalent Unicode escape spellings.
  function rejectDuplicates(text) {
    const keys = new Set()
    let depth = 0
    for (const match of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
      const token = match[0]
      if (token === '{' || token === '[') depth++
      else if (token === '}' || token === ']') depth--
      else if (depth === 1) {
        let index = match.index + token.length
        while (index < text.length && /\s/.test(text[index])) index++
        if (text[index] === ':') {
          const key = JSON.parse(token)
          if (keys.has(key)) throw Error('Duplicate top-level key ' + JSON.stringify(key))
          keys.add(key)
        }
      }
    }
  }

  function parseFile(name, raw) {
    const text = raw.replace(/^\uFEFF/, '')
    let obj
    try { obj = JSON.parse(text) } catch {
      throw Error('Invalid JSON. Check quotes, commas and encoding.')
    }
    if (!obj || Array.isArray(obj) || typeof obj !== 'object') throw Error('Expected one ARB object.')
    rejectDuplicates(text)
    const hint = filenameLocale(name)
    const tag = Object.hasOwn(obj, '@@locale') ? obj['@@locale'] : hint
    if (tag == null) throw Error('Add @@locale or use a filename like app_en.arb.')
    const locale = normalize(tag)
    if (hint && hint !== locale) throw Error('Filename suggests ' + hint + ' but @@locale is ' + locale + '.')
    const messages = new Map()
    for (const [key, value] of Object.entries(obj)) {
      if (key.startsWith('@')) continue
      if (!key || typeof value !== 'string') throw Error('Expected a string message for ' + JSON.stringify(key))
      messages.set(key, value)
    }
    const warnings = []
    if (Object.hasOwn(obj, '@@locale') && tag !== locale) {
      warnings.push('Use the canonical @@locale ' + locale + ' to avoid filename conflicts.')
    }
    return { locale, name, messages, warnings }
  }

  function load(files) {
    const bundles = new Map()
    for (const { name, text } of files) {
      try {
        const b = parseFile(name, text)
        if (bundles.has(b.locale)) throw Error('Duplicate locale ' + b.locale + ' with ' + bundles.get(b.locale).name)
        bundles.set(b.locale, b)
      } catch (err) {
        throw Error(name + ' — ' + err.message)
      }
    }
    if (!bundles.size) throw Error('Choose .arb files from one Flutter localization directory.')
    for (const locale of bundles.keys()) {
      const base = language(locale)
      if (!bundles.has(base)) throw Error('Missing ' + base + ' base for ' + locale + '. Include its language file.')
    }
    return bundles
  }

  function parents(bundles, locale) {
    const parts = locale.split('_')
    const result = [locale]
    if (parts.length === 3) {
      const script = parts.slice(0, 2).join('_')
      if (bundles.has(script)) result.push(script)
    }
    if (parts.length > 1) result.push(parts[0])
    return result
  }

  function audit(bundles, template) {
    template = normalize(template)
    const source = bundles.get(template)
    if (!source) throw Error('Template ' + template + ' was not found.')
    const keys = [...source.messages.keys()]
    if (!keys.length) throw Error('Template contains no messages.')
    if (keys.length * bundles.size > MAX_CELLS) throw Error('Limit the selection to 500,000 key-locale pairs.')
    const locales = Array.from(bundles.keys()).sort().filter(l => l !== template)
    const counts = Object.fromEntries(statuses.map(k => [k, 0]))
    const warnings = []
    const extra = []
    const rows = new Map(keys.map(key => [key, new Map()]))
    const work = new Map()
    for (const b of bundles.values()) {
      for (const warning of b.warnings) warnings.push(b.name + ' — ' + warning)
      for (const key of b.messages.keys()) if (!rows.has(key)) extra.push({ key, locale: b.locale })
    }
    for (const locale of locales) {
      const path = parents(bundles, locale)
      for (const [key, row] of rows) {
        const from = path.find(id => bundles.get(id).messages.has(key))
        const origin = from ?? template
        const text = bundles.get(origin).messages.get(key)
        const status = !text.trim() ? 'blank' : !from ? 'fallback' : origin === locale ? 'direct' : 'inherited'
        const target = from ?? language(locale)
        const cell = { locale, key, origin, status, text, target }
        counts[status]++
        row.set(locale, cell)
        if (needsReview(status)) {
          const id = JSON.stringify([target, key])
          if (!work.has(id)) work.set(id, { target, key, issue: from ? 'blank' : 'missing', affects: [] })
          work.get(id).affects.push(locale)
        }
      }
    }
    const plan = [...work.values()].sort((a,b) => b.affects.length - a.affects.length || a.target.localeCompare(b.target))
    const emptyTemplate = keys.filter(k => !source.messages.get(k).trim())
    return { bundles, template, keys, locales, counts, rows, plan, warnings, extra, emptyTemplate }
  }

  function trace(report, locale, key) {
    const cell = report.rows.get(key)?.get(locale)
    if (!cell) throw Error('Unknown message or locale.')
    const path = parents(report.bundles, locale)
    if (!path.includes(report.template)) path.push(report.template)
    return path.slice(0, path.indexOf(cell.origin) + 1)
  }

  function summarize(report, before = null) {
    if (before && report.template !== before.template) throw Error('Use the same template for both inputs.')
    const changes = []
    for (const [key, row] of report.rows) {
      for (const cell of row.values()) {
        const previous = before?.rows.get(key)?.get(cell.locale)
        if (!needsReview(cell.status)) continue
        if (previous && previous.status === cell.status) continue
        changes.push({ key, locale: cell.locale, status: cell.status, origin: cell.origin,
          previous: previous?.status ?? null })
      }
    }
    const newBlankTemplate = report.emptyTemplate.filter(k => !before?.emptyTemplate.includes(k))
    return {
      template: report.template, locales: report.locales, keys: report.keys.length,
      counts: report.counts, plan: report.plan, extra: report.extra, warnings: report.warnings,
      emptyTemplate: report.emptyTemplate, compared: !!before, changes, newBlankTemplate,
      removedLocales: before?.locales.filter(l => !report.bundles.has(l)) ?? [],
      removedKeys: before?.keys.filter(k => !report.rows.has(k)) ?? []
    }
  }

  return { normalize, load, parents, audit, trace, summarize, needsReview, statuses }
})()

if (typeof module !== 'undefined') module.exports = ArbAtlas
