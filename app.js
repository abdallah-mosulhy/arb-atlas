'use strict'

;(() => {
  const $ = id => document.getElementById(id)
  const make = (tag, text, cls) => {
    const el = document.createElement(tag)
    if (text !== undefined) el.textContent = text
    if (cls) el.className = cls
    return el
  }
  const pressed = (button, value) => button.setAttribute('aria-pressed', String(value))
  const showError = message => {
    $('error').textContent = message
    $('error').hidden = !message
  }
  const labels = { direct: 'Direct', inherited: 'Inherited', fallback: 'Template fallback', blank: 'Blank' }
  const perPage = 20
  let catalog, report, selected, filter, plan, page, sample
  let loadId = 0

  function open(files, isSample) {
    const next = ArbAtlas.load(files)
    if (next.size < 2) throw Error('Choose a template and at least one other locale together.')
    const candidates = [...next.keys()].filter(k => next.get(k).messages.size)
    if (!candidates.length) throw Error('Choose a catalog with at least one message.')
    const template = candidates.includes('en') ? 'en' :
      candidates.sort((a,b) => next.get(b).messages.size - next.get(a).messages.size)[0]
    const result = ArbAtlas.audit(next, template)
    catalog = next
    sample = isSample
    $('template').replaceChildren(...[...next.keys()].sort().map(l => new Option(l,l)))
    $('source').textContent = sample ? 'Example' : 'Local files'
    $('demo').hidden = sample
    show(result)
  }

  function show(next) {
    showError('')
    report = next
    $('template').value = report.template
    $('info').textContent = report.keys.length + ' keys · ' + report.locales.length + ' targets'
    $('num').textContent = report.plan.length
    $('search').value = ''
    filter = ''
    plan = false
    page = 0
    selected = preferred(report.keys)
    const notices = [
      ...report.warnings,
      ...report.emptyTemplate.map(key => 'Blank template value for ' + key),
      ...report.extra.map(({key, locale}) => locale + ' / ' + key + ' is absent from the selected template.')
    ]
    $('alerts').hidden = !notices.length
    $('alerts').open = false
    $('alert-count').textContent = notices.length + ' catalog notes · check the template and extra keys'
    $('alert-list').replaceChildren(...notices.slice(0,100).map(n => make('li',n)))
    if (notices.length > 100) $('alert-list').append(make('li','Download the plan to see all notes.'))
    $('stats').replaceChildren()
    for (const status of ArbAtlas.statuses) {
      const button = make('button', undefined, status)
      button.append(make('span', labels[status], 'statName'), make('strong', report.counts[status]))
      button.dataset.status = status
      button.title = 'Show rows containing ' + labels[status].toLowerCase() + ' messages'
      button.onclick = () => {
        plan = false
        filter = filter === status ? '' : status
        page = 0
        paint()
      }
      $('stats').append(button)
    }
    paint()
  }

  function preferred(keys) {
    for (const key of keys) {
      const row = report.rows.get(key)
      if (filter) {
        for (const cell of row.values()) if (cell.status === filter) return cell
      } else {
        for (const cell of row.values()) if (ArbAtlas.needsReview(cell.status)) return cell
      }
    }
    return keys.length ? report.rows.get(keys[0]).get(report.locales[0]) : null
  }

  function detail() {
    const out = $('detail')
    out.replaceChildren()
    if (!selected) {
      out.append(make('p','Select a result to trace a message.', 'empty'))
      return
    }
    const {key, locale, status, origin, text, target} = selected
    const head = make('div',undefined,'dtHead')
    head.append(make('span','MESSAGE TRACE','kicker'),make('span',labels[status],'tag ' + status))
    const chain = make('div',undefined,'chain')
    const path = ArbAtlas.trace(report,locale,key)
    for (const [i, tag] of path.entries()) {
      if (i) chain.append(' → ')
      const badge = make('span',tag)
      badge.title = catalog.get(tag).name
      chain.append(badge)
    }
    out.append(head,make('h2',key),chain)
    const pair = (label, value) => {
      const group = make('div',undefined,'pair')
      const message = make('div', value.trim() ? value : '(blank)', 'message')
      message.dir = 'auto'
      group.append(make('small',label), message)
      out.append(group)
    }
    pair('Result for ' + locale + ' · ' + catalog.get(origin).name, text)
    if (origin !== report.template) pair('Template · ' + report.template, catalog.get(report.template).messages.get(key))
    const edit = report.plan.find(e => e.key === key && e.target === target && e.affects.includes(locale))
    let hint = ''
    if (edit) {
      const file = catalog.get(edit.target).name
      hint = (edit.issue === 'blank' ? 'Review the blank value in ' : 'Add a translation to ') + file +
        '. This affects ' + edit.affects.join(', ') + '.'
    } else if (status === 'direct') {
      hint = 'This locale defines its own message. Edits to a parent file will not change it.'
    } else {
      hint = 'Inherited from ' + origin + '. Add a local override only if this locale needs different wording.'
    }
    out.append(make('p',hint,'note'))
  }

  function select(button, cell) {
    for (const el of $('grid').querySelectorAll('[aria-pressed=true]')) pressed(el, false)
    for (const row of $('grid').querySelectorAll('.selected')) row.classList.remove('selected')
    selected = cell
    pressed(button,true)
    button.closest('tr')?.classList.add('selected')
    detail()
    if (window.innerWidth <= 1010) $('detail').scrollIntoView({ block:'nearest' })
  }

  function matrix(keys) {
    const table = make('table')
    table.setAttribute('aria-label','Source locale for each message')
    const tr = table.createTHead().insertRow()
    for (const title of ['Key', ...report.locales]) {
      const th = make('th',title)
      th.scope = 'col'
      th.title = catalog.get(title)?.name ?? title
      tr.append(th)
    }
    const body = table.createTBody()
    for (const key of keys) {
      const row = body.insertRow()
      const th = make('th',key)
      th.title = key
      th.scope = 'row'
      row.append(th)
      if (selected?.key === key) row.className = 'selected'
      for (const cell of report.rows.get(key).values()) {
        const button = make('button',cell.status === 'blank' ? '—' : cell.origin,'cell ' + cell.status)
        const label = key + ' · ' + cell.locale + ' · ' + labels[cell.status] + ' · ' + cell.origin
        button.title = label
        button.setAttribute('aria-label', label)
        pressed(button,selected === cell)
        button.onclick = () => select(button,cell)
        row.insertCell().append(button)
      }
    }
    $('grid').append(table)
  }

  function edits(items) {
    const box = make('div',undefined,'plan')
    box.append(make('p','Review the highest-impact entries first. The plan leaves your files untouched.'))
    for (const entry of items) {
      const item = make('button')
      const name = make('span')
      name.append(make('code',entry.key),make('small',entry.issue + ' in ' + catalog.get(entry.target).name))
      const affected = make('span',entry.affects.length + (entry.affects.length === 1 ? ' locale' : ' locales'))
      const cell = report.rows.get(entry.key).get(entry.affects[0])
      pressed(item,selected === cell)
      item.append(make('code',entry.target),name,affected)
      item.onclick = () => select(item, cell)
      box.append(item)
    }
    $('grid').append(box)
  }

  function paint() {
    for (const button of $('stats').children) pressed(button, button.dataset.status === filter)
    pressed($('work'),plan)
    pressed($('matrix'),!plan)
    const query = $('search').value.trim().toLowerCase()
    const matches = key => {
      if (!query || key.toLowerCase().includes(query)) return true
      if (catalog.get(report.template).messages.get(key).toLowerCase().includes(query)) return true
      for (const cell of report.rows.get(key).values()) if (cell.text.toLowerCase().includes(query)) return true
      return false
    }
    const rows = plan ? report.plan.filter(e => matches(e.key)) : report.keys.filter(key =>
      matches(key) && (!filter || [...report.rows.get(key).values()].some(cell => cell.status === filter)))
    const start = page * perPage
    const chunk = rows.slice(start,start + perPage)
    $('grid').replaceChildren()
    $('grid').scrollTop = 0
    $('grid').scrollLeft = 0
    if (!chunk.length) {
      selected = null
      $('grid').append(make('p',plan && !report.plan.length ? 'No missing or blank target messages.' : 'No matching results.', 'empty'))
    } else if (plan) {
      selected = report.rows.get(chunk[0].key).get(chunk[0].affects[0])
      edits(chunk)
    } else {
      selected = preferred(chunk)
      matrix(chunk)
    }
    $('page').textContent = (chunk.length ? (start + 1) + '–' + (start + chunk.length) : '0') + ' of ' + rows.length + (plan ? ' edits' : ' keys')
    $('prev').hidden = $('next').hidden = rows.length <= perPage
    $('prev').disabled = page === 0
    $('next').disabled = start + perPage >= rows.length
    $('reset').hidden = !filter && !query
    detail()
  }

  async function upload(files) {
    const ticket = ++loadId
    try {
      const entries = [...files]
      if (!entries.length) return
      if (!entries.every(f => f.name.endsWith('.arb'))) throw Error('Only .arb files are supported.')
      if (entries.reduce((total, file) => total + file.size, 0) > 32 * 1024 ** 2) throw Error('Choose up to 32 MiB of ARB files.')
      const decoder = new TextDecoder('utf-8', {fatal:true})
      const contents = await Promise.all(entries.map(async file =>
        ({name:file.name,text:decoder.decode(await file.arrayBuffer())})))
      if (ticket === loadId) open(contents,false)
    } catch (err) {
      if (ticket === loadId) showError(err.message + ' Previous results are still shown.')
    }
  }

  $('template').onchange = () => {
    try { show(ArbAtlas.audit(catalog,$('template').value)) }
    catch (err) {
      $('template').value = report.template
      showError(err.message)
    }
  }
  $('choose').onclick = () => $('files').click()
  $('files').onchange = e => { upload(e.target.files); e.target.value = '' }
  $('demo').onclick = () => { loadId++; open(sampleFiles,true) }
  document.addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('dragging') })
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('dragging') })
  document.addEventListener('drop', e => {
    e.preventDefault()
    $('drop').classList.remove('dragging')
    upload(e.dataTransfer.files)
  })
  $('matrix').onclick = () => { plan = false; page = 0; paint() }
  $('work').onclick = () => { plan = true; filter = ''; page = 0; paint() }
  $('search').oninput = () => { page = 0; paint() }
  $('prev').onclick = () => { page--; paint() }
  $('next').onclick = () => { page++; paint() }
  $('reset').onclick = () => { filter = ''; $('search').value = ''; page = 0; paint() }
  $('export').onclick = () => {
    const file = new Blob([JSON.stringify(ArbAtlas.summarize(report),null,2)], {type:'application/json'})
    const a = make('a')
    a.href = URL.createObjectURL(file)
    a.download = sample ? 'example-plan.json' : 'arb-plan.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href),1000)
  }
  open(sampleFiles,true)
})()
