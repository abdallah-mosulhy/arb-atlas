'use strict'

const fs = require('node:fs')
const path = require('node:path')

function build() {
  const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8').replaceAll('\r\n', '\n')
  let html = read('index.html').replace('<link rel="stylesheet" href="style.css">', () => '<style>' + read('style.css') + '</style>')
  for (const file of ['atlas.js','sample.js','app.js']) {
    html = html.replace('<script src="' + file + '"></script>', () => '<script>' + read(file) + '</script>')
  }
  if (/<script src=|<link rel="stylesheet"/.test(html)) throw Error('Unbundled resource')
  return html.replaceAll("'self' 'unsafe-inline'", "'unsafe-inline'")
}

module.exports = build
if (require.main === module) fs.writeFileSync(path.join(__dirname, 'arb-atlas.html'), build())
