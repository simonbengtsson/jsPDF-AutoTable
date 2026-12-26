import { jsPDF } from 'jspdf'
import assert from 'node:assert'
import { __createTable } from '../src/main'

describe('colSpan minimum width', () => {
  for (const first of [true, false]) {
    it(
      'applies minCellWidth to the whole span ' +
        (first ? 'before' : 'after') +
        ' ordinary rows',
      () => {
        const ordinary = ['a', 'b', 'c', 'd', 'e', 'f']
        const spanned = [
          { content: 'Image', colSpan: 2, styles: { minCellWidth: 67.5 } },
          'c',
          'd',
          'e',
          'f',
        ]
        const table = __createTable(new jsPDF(), {
          body: first ? [spanned, ordinary] : [ordinary, spanned],
          tableWidth: 160,
          styles: { minCellWidth: 22.62 },
        })
        const image = table.body[first ? 0 : 1].cells[0]
        assert.ok(image.width >= 67.5)
        const width = table.columns.reduce((sum, col) => sum + col.width, 0)
        assert.ok(Math.abs(width - 160) < 1e-8)
      },
    )
  }

  it('keeps fixed columns at their requested width', () => {
    const table = __createTable(new jsPDF(), {
      body: [
        ['a', 'b', 'c'],
        [{ content: 'Image', colSpan: 2, styles: { minCellWidth: 70 } }, 'c'],
      ],
      columnStyles: { 1: { cellWidth: 20 } },
      tableWidth: 90,
    })
    assert.equal(table.columns[1].width, 20)
    assert.ok(table.body[1].cells[0].width >= 70)
  })

  it('shares space between overlapping spans in either row order', () => {
    const span = { content: 'Group', colSpan: 2, styles: { minCellWidth: 80 } }
    const rows = [
      [span, 'c'],
      ['a', span],
    ]
    for (const body of [rows, [...rows].reverse()]) {
      const table = __createTable(new jsPDF({ unit: 'pt' }), {
        body: [['a', 'b', 'c'], ...body],
        styles: { minCellWidth: 10, cellPadding: 1, fontSize: 8 },
        tableWidth: 90,
      })
      assert.deepEqual(
        table.columns.map((col) => col.width),
        [10, 70, 10],
      )
    }
  })
})
