import { Window } from 'happy-dom'
import { jsPDF } from 'jspdf'
import assert from 'node:assert'
import { __createTable } from '../src/main'

describe('HTML cell styles', () => {
  beforeEach(() => {
    vi.stubGlobal('window', new Window())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function tableWithRows(rows: string) {
    const table = window.document.createElement('table')
    window.document.body.appendChild(table)
    table.innerHTML = rows
    return table
  }

  it('includes the requested padding when measuring unstyled cells', () => {
    const html = tableWithRows('<tr><td>First</td><td>Second</td></tr>')
    const doc = new jsPDF({ unit: 'pt' })
    const options = { html, useCss: true, tableWidth: 'wrap' as const }
    const zero = __createTable(doc, { ...options, styles: { cellPadding: 0 } })
    const padded = __createTable(doc, {
      ...options,
      styles: { cellPadding: { left: 3, right: 7 } },
    })

    assert.equal(padded.body[0].cells[0].padding('left'), 3)
    assert.equal(padded.body[0].cells[0].padding('vertical'), 0)
    assert.equal(padded.columns[0].width, zero.columns[0].width + 10)
  })

  it('resolves padding by section, alternate row and body column', () => {
    const html = tableWithRows(`
      <thead><tr><th>A</th><th>B</th></tr></thead>
      <tbody><tr><td>A</td><td>B</td></tr><tr><td>C</td><td>D</td></tr></tbody>
      <tfoot><tr><td>A</td><td>B</td></tr></tfoot>
    `)
    const table = __createTable(new jsPDF(), {
      html,
      useCss: true,
      styles: { cellPadding: 1 },
      headStyles: { cellPadding: 2 },
      bodyStyles: { cellPadding: 3 },
      footStyles: { cellPadding: 4 },
      alternateRowStyles: { cellPadding: 5 },
      columnStyles: { 1: { cellPadding: 6 } },
    })

    assert.equal(table.head[0].cells[1].padding('left'), 2)
    assert.equal(table.body[0].cells[0].padding('left'), 5)
    assert.equal(table.body[0].cells[1].padding('left'), 6)
    assert.equal(table.body[1].cells[0].padding('left'), 3)
    assert.equal(table.foot[0].cells[1].padding('left'), 4)
  })

  it('keeps CSS padding unless specified and preserves CSS backgrounds', () => {
    const html = tableWithRows(`
      <tr>
        <td style="padding-left: 8px">A</td>
        <td style="padding-left: 8px; background-color: rgb(10, 20, 30)">B</td>
      </tr>
    `)
    const table = __createTable(new jsPDF({ unit: 'pt' }), {
      html,
      useCss: true,
      bodyStyles: { fillColor: 100 },
      columnStyles: { 1: { cellPadding: 0 } },
    })

    const { cells } = table.body[0]
    assert.equal(cells[0].padding('left'), 6)
    assert.equal(cells[0].styles.fillColor, 100)
    assert.equal(cells[1].padding('left'), 0)
    assert.deepStrictEqual(cells[1].styles.fillColor, [10, 20, 30])
  })

  it('keeps object padding local to each parsed cell', () => {
    const html = tableWithRows('<tr><td>A</td><td>B</td></tr>')
    const cellPadding = { left: 7, right: 11 }
    const table = __createTable(new jsPDF(), {
      html,
      useCss: true,
      styles: { cellPadding },
      didParseCell({ cell, column }) {
        const padding = cell.styles.cellPadding
        if (
          column.index === 0 &&
          typeof padding === 'object' &&
          !Array.isArray(padding)
        ) {
          padding.left = 20
        }
      },
    })

    assert.equal(table.body[0].cells[0].padding('left'), 20)
    assert.equal(table.body[0].cells[1].padding('left'), 7)
    assert.equal(cellPadding.left, 7)
  })
})
