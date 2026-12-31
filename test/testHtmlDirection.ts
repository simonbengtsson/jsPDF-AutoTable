import { Window } from 'happy-dom'
import { jsPDF } from 'jspdf'
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it, vi } from 'vitest'
import autoTable from '../src/main'

function tableWith(rows: string) {
  const window = new Window()
  vi.stubGlobal('window', window)
  window.document.body.style.direction = 'rtl'
  window.document.body.innerHTML = '<table>' + rows + '</table>'
  return new jsPDF({ unit: 'pt' })
}

afterEach(() => vi.unstubAllGlobals())

describe('HTML table direction', () => {
  it('preserves the emitted glyph order of LTR text in RTL cells', () => {
    const doc = tableWith('<tr><td>学校</td><td>你好</td></tr>')
    const font = readFileSync('examples/assets/mitubachi.ttf')
    doc.addFileToVFS('mitubachi.ttf', font.toString('base64'))
    doc.addFont('mitubachi.ttf', 'mitubachi', 'normal')
    autoTable(doc, {
      html: 'table',
      useCss: true,
      styles: { font: 'mitubachi' },
    })

    // Compare the actual PDF text operators with the font's glyphs in
    // logical order, independent of the table's column positions.
    doc.setFont('mitubachi')
    doc.text('学校', 10, 200)
    doc.text('你好', 10, 220)
    const operators = doc.output().match(/<[0-9a-f]+> Tj/gi) || []
    assert.equal(operators.length, 4)
    assert.deepStrictEqual(operators.slice(0, 2), operators.slice(2))
  })

  it('positions spans from the right without changing hook indexes', () => {
    const doc = tableWith(
      '<thead><tr><td colspan="2">AB</td><td>C</td></tr></thead>' +
        '<tbody><tr><td rowspan="2">A</td><td>B</td><td>C</td></tr>' +
        '<tr><td colspan="2">BC</td></tr></tbody>',
    )
    const drawn: [string, number, number, number][] = []
    autoTable(doc, {
      html: 'table',
      useCss: true,
      margin: 20,
      tableWidth: 300,
      columnStyles: {
        0: { cellWidth: 120 },
        1: { cellWidth: 100 },
        2: { cellWidth: 80 },
      },
      didDrawCell({ cell, cursor, column }) {
        assert.equal(cursor?.x, cell.x)
        drawn.push([cell.text[0], column.index, cell.x, cell.width])
      },
    })
    assert.deepStrictEqual(drawn, [
      ['AB', 0, 100, 220],
      ['C', 2, 20, 80],
      ['A', 0, 200, 120],
      ['B', 1, 100, 100],
      ['C', 2, 20, 80],
      ['BC', 1, 20, 180],
    ])
  })

  it('resolves alignment and text direction for each cell', () => {
    const doc = tableWith(
      '<tr><td style="text-align:start">أ</td>' +
        '<td style="text-align:end">ب</td>' +
        '<td style="direction:ltr;text-align:start">ABC</td>' +
        '<td style="text-align:center">123</td></tr>',
    )
    const styles: [string, boolean | undefined, boolean | undefined][] = []
    autoTable(doc, {
      html: 'table',
      useCss: true,
      didDrawCell({ cell }) {
        const { halign, textOptions } = cell.styles
        styles.push([
          halign,
          textOptions.isInputRtl,
          textOptions.isOutputVisual,
        ])
      },
    })
    assert.deepStrictEqual(styles, [
      ['right', true, true],
      ['left', true, true],
      ['left', false, undefined],
      ['center', false, undefined],
    ])
    assert.equal(doc.getR2L(), false)
  })

  it('keeps the repeated column on the right on each horizontal page', () => {
    const doc = tableWith('<tr><td>A</td><td>B</td><td>C</td></tr>')
    const drawn: number[][] = []
    autoTable(doc, {
      html: 'table',
      useCss: true,
      margin: 20,
      horizontalPageBreak: true,
      horizontalPageBreakRepeat: 0,
      styles: { cellWidth: 200 },
      didDrawCell({ pageNumber, column, cell }) {
        drawn.push([pageNumber, column.index, cell.x])
      },
    })
    assert.deepStrictEqual(drawn, [
      [1, 0, 220],
      [1, 1, 20],
      [2, 0, 220],
      [2, 2, 20],
    ])
  })

  it('keeps the original order when CSS is disabled', () => {
    const doc = tableWith('<tr><td>A</td><td>B</td></tr>')
    const positions: number[] = []
    autoTable(doc, {
      html: 'table',
      didDrawCell({ cell }) {
        positions.push(cell.x)
      },
    })
    assert(positions[0] < positions[1])
  })
})
