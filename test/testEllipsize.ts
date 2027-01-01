import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { jsPDF } from 'jspdf'
import { vi } from 'vitest'
import { DocHandler } from '../src/documentHandler'
import { ellipsize } from '../src/widthCalculator'

describe('ellipsize', () => {
  it('finds the longest fitting prefix without measuring every prefix', () => {
    const pdf = new jsPDF({ unit: 'pt' })
    const doc = new DocHandler(pdf)
    const measure = vi.spyOn(doc, 'getTextWidth')
    const widths = vi.spyOn(pdf, 'getCharWidthsArray')
    const text = 'AV'.repeat(512)
    const prefix = 'AV'.repeat(7)
    for (const suffix of ['...', '']) {
      measure.mockClear()
      widths.mockClear()
      // Include the kerning between the last V and the first period.
      const width = pdf.getTextWidth(prefix + suffix)
      const result = ellipsize([text], width, {}, doc, suffix)
      assert.deepEqual(result, [prefix + suffix])
      assert(measure.mock.calls.length < 20, 'too many width measurements')
      // Measure the line once and the suffix at most once per final character.
      assert(widths.mock.calls.length <= 3)
    }
  })

  it('keeps the longest fit when jsPDF shapes text internally', () => {
    const pdf = new jsPDF({ unit: 'pt' })
    // getTextWidth uses the static parser even if the instance has an override.
    Object.assign(pdf, { processArabic: (text: string) => text })
    const doc = new DocHandler(pdf)
    const prefix = 'ABالله'
    // The final letter prevents a ligature that still forms in the prefix.
    const text = prefix + 'ب'
    const width = pdf.getTextWidth(prefix)
    assert.deepEqual(ellipsize([text], width, {}, doc, ''), [prefix])
  })

  it('can fit a longer prefix when kerning reduces the width', () => {
    const pdf = new jsPDF({ unit: 'pt' })
    const font = pdf.getFont()
    const unicode = font.metadata.Unicode
    font.metadata = {
      ...font.metadata,
      Unicode: { ...unicode, widths: { ...unicode.widths, 8217: 10 } },
    }
    const doc = new DocHandler(pdf)
    const prefix = 'ABCDL’'
    const text = prefix + 'W'.repeat(10)
    const width = pdf.getTextWidth(prefix)
    assert(pdf.getTextWidth(prefix.slice(0, -1)) > width)
    assert.deepEqual(ellipsize([text], width, {}, doc, ''), [prefix])
  })

  it('keeps scanning when a custom font can give shorter prefixes more width', () => {
    const pdf = new jsPDF({ unit: 'pt' })
    const font = new URL('../examples/assets/mitubachi.ttf', import.meta.url)
    pdf.addFileToVFS('mitubachi.ttf', readFileSync(font, 'base64'))
    pdf.addFont('mitubachi.ttf', 'mitubachi', 'normal')
    pdf.setFont('mitubachi', 'normal')
    pdf.setFontSize(16)
    pdf.setCharSpace(-10)

    const doc = new DocHandler(pdf)
    const prefix = '中'.repeat(12) + 'i'.repeat(18)
    const text = prefix + '中'.repeat(32)
    const width = pdf.getTextWidth(prefix)
    assert(pdf.getTextWidth(prefix.slice(0, -1)) > width)
    assert.deepEqual(ellipsize([text], width, {}, doc, ''), [prefix])
  })

  it('trims after measuring and leaves a line that fits untouched', () => {
    const pdf = new jsPDF({ unit: 'pt' })
    const doc = new DocHandler(pdf)
    const width = pdf.getTextWidth('  first  ...')
    const lines = ['  first  ' + 'W'.repeat(100), '  ok  ', '']
    assert.deepEqual(ellipsize(lines, width, {}, doc, '...'), [
      'first...',
      '  ok  ',
      '',
    ])
    assert.deepEqual(ellipsize(lines, 0, {}, doc, ''), ['', '', ''])
    assert.deepEqual(ellipsize(['W', 'Wide'], 0, {}, doc, '...'), [
      'W...',
      'W...',
    ])
  })

  it('ellipsize string', () => {
    const doc = new DocHandler(new jsPDF())

    const text = ['lorem ipsum']
    let str = ellipsize(text, 0, {}, doc, '...')[0]
    assert(str.length < 5, `Should be reduced in length`)
    assert(str.endsWith('...'), `Should end with ...`)

    str = ellipsize(text, 100, {}, doc, '...')[0]
    assert.equal(str.length, 11, `Should not be reduced`)
  })

  it('ellipsize string array', () => {
    const doc = new DocHandler(new jsPDF())

    const text = ['lorem ipsum', 'lorem ipsum ipsum']
    let str = ellipsize(text, 0, {}, doc, '...')
    assert(str[0].length < 5, `Should be reduced in length`)
    assert(str[1].length < 5, `Should be reduced in length`)
    assert(str[0].endsWith('...'), `Should end with ...`)
    assert(str[1].endsWith('...'), `Should end with ...`)

    str = ellipsize(text, 100, {}, doc, '...')
    assert.equal(str[0].length, 11, `Should not be reduced`)
    assert.equal(str[1].length, 17, `Should not be reduced`)
  })
})
