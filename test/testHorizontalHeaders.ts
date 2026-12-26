import { jsPDF } from 'jspdf'
import assert from 'node:assert'
import { __createTable, __drawTable } from '../src/main'

describe('horizontal page breaks', () => {
  for (const behaviour of ['immediately', 'afterAllRows'] as const) {
    it('repeats the visible part of a grouped header with ' + behaviour, () => {
      const doc = new jsPDF({ unit: 'pt', format: [210, 300] })
      const headings: number[][] = []
      const table = __createTable(doc, {
        margin: 10,
        horizontalPageBreak: true,
        horizontalPageBreakBehaviour: behaviour,
        horizontalPageBreakRepeat: 0,
        tableWidth: 'wrap',
        bodyStyles: { cellWidth: 60 },
        head: [
          [
            { content: 'ID', rowSpan: 2 },
            { content: 'Days', colSpan: 4 },
          ],
          ['Mon', 'Tue', 'Wed', 'Thu'],
        ],
        body: [['1', '2', '3', '4', '5']],
        didDrawCell({ section, column, cell }) {
          if (section === 'head' && cell.text[0] === 'Days') {
            headings.push([column.index, cell.x, cell.width, cell.colSpan])
          }
        },
      })
      __drawTable(doc, table)
      assert.equal(doc.getNumberOfPages(), 2)
      assert.deepEqual(headings, [
        [1, 70, 120, 2],
        [3, 70, 120, 2],
      ])
      assert.equal(table.head[0].cells[1].width, 240)
      assert.equal(table.head[0].cells[1].colSpan, 4)
    })
  }
})
