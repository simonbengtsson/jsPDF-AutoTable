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

    for (const [overflow, repeats, startY = 10, pageBreak = 'auto'] of [
      ['linebreak', 1],
      ['linebreak', 1, 280],
      ['linebreak', 1, 190, 'always'],
      ['linebreak', 1, 210, 'avoid'],
      ['linebreak', 5],
      ['linebreak', 40],
      ['ellipsize', 1],
      ['hidden', 1],
    ] as const) {
      it(
        `fits ${overflow} headers (${repeats}) with ${behaviour} ` +
          `at startY ${startY} with pageBreak ${pageBreak}`,
        () => {
          const doc = new jsPDF({ unit: 'pt', format: [210, 300] })
          const title = Array(repeats)
            .fill('Total days in the working schedule')
            .join(' ')
          const widths: number[] = []
          let bodyCells = 0
          let idBottom = 0
          let titleBottom = 0
          const table = __createTable(doc, {
            margin: 10,
            startY,
            pageBreak,
            horizontalPageBreak: true,
            horizontalPageBreakBehaviour: behaviour,
            horizontalPageBreakRepeat: 0,
            tableWidth: 'wrap',
            bodyStyles: { cellWidth: 60 },
            headStyles: { overflow },
            head: [
              [
                { content: 'ID', rowSpan: 2 },
                { content: title, colSpan: 5 },
              ],
              ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
            ],
            body: [['A', '1', '2', '3', '4', '5']],
            willDrawPage({ pageNumber }) {
              assert(
                pageNumber <= 3,
                'The header must leave room for a body row',
              )
            },
            didDrawCell({ section, cell, row, column }) {
              if (section === 'body') {
                bodyCells++
                assert.equal(cell.y, idBottom)
                assert(cell.y + cell.height <= 290)
              } else if (column.index === 0) {
                idBottom = cell.y + cell.height
              } else if (row.index === 0) {
                widths.push(cell.width)
                assert.equal(cell.y, 10)
                const space = cell.width - cell.padding('horizontal')
                for (const line of cell.text) {
                  assert(doc.getTextWidth(line) <= space)
                }
                if (overflow === 'linebreak') {
                  if (repeats === 40 || (repeats === 5 && cell.width === 60)) {
                    assert(cell.text[cell.text.length - 1].endsWith('...'))
                  } else {
                    assert.equal(cell.text.join(' '), title)
                  }
                  assert(cell.text.length > 1)
                } else {
                  assert.equal(
                    cell.text[0].endsWith('...'),
                    overflow === 'ellipsize',
                  )
                }
                assert.equal(cell.contentHeight, cell.getContentHeight(1))
                assert(cell.height >= cell.contentHeight)
                titleBottom = cell.y + cell.height
              } else {
                assert.equal(cell.y, titleBottom)
                assert.equal(cell.y + cell.height, idBottom)
              }
            },
          })
          const original = table.head[0].cells[1].text.slice()
          __drawTable(doc, table)
          assert.equal(table.startPageNumber, startY === 10 ? 1 : 2)
          assert.deepEqual(widths, [60, 120, 120])
          assert.equal(bodyCells, 8)
          assert.deepEqual(table.head[0].cells[1].text, original)
        },
      )
    }
  }
})
