import { jsPDF } from 'jspdf'
import assert from 'node:assert'
import autoTable, { applyPlugin, autoTableInstanceType } from '../src/main'

applyPlugin(jsPDF)

describe('runner', () => {
  it('prototype', () => {
    const doc: any = new jsPDF()
    doc.autoTable({ body: [['cell']] })
    assert(true)
  })

  it('export', () => {
    const doc = new jsPDF()
    autoTable(doc, { body: [['cell']] })
    assert(true)
  })

  it('add page in hook', () => {
    const doc = new jsPDF()
    autoTable(doc, {
      body: [['test']],
      willDrawCell: () => {
        doc.addPage()
      },
    })
    assert.equal(doc.getCurrentPageInfo().pageNumber, 2)
  })

  it('moves both column groups to fresh pages when the first row cannot fit', () => {
    const doc = new jsPDF({ unit: 'pt', format: [150, 160] })
    const cells: [number, string][] = []
    autoTable(doc, {
      startY: 120,
      margin: 10,
      horizontalPageBreak: true,
      horizontalPageBreakBehaviour: 'immediately',
      styles: { cellWidth: 90 },
      head: [['A', 'B']],
      body: [['left', 'right']],
      willDrawPage: ({ pageNumber }) => assert(pageNumber <= 3),
      didDrawCell: ({ pageNumber, cell }) => {
        cells.push([pageNumber, cell.text[0]])
      },
    })
    assert.deepStrictEqual(cells, [
      [1, 'A'],
      [2, 'A'],
      [2, 'left'],
      [3, 'B'],
      [3, 'right'],
    ])
  })

  it('prints each slice of a tall row across all column groups before continuing', () => {
    const doc = new jsPDF({ unit: 'pt', format: [150, 160] })
    const lines = Array.from({ length: 30 }, (_, i) => String(i))
    const drawn: string[][] = [[], []]
    const pages: number[] = []
    const footerPages: number[] = []
    autoTable(doc, {
      margin: 10,
      horizontalPageBreak: true,
      horizontalPageBreakBehaviour: 'immediately',
      styles: { cellWidth: 90 },
      body: [
        ['first', 'second'],
        [lines.join('\n'), lines.join('\n')],
        ['last', 'end'],
      ],
      foot: [['total', 'total']],
      showFoot: 'lastPage',
      willDrawPage: ({ pageNumber }) => assert(pageNumber <= 10),
      didDrawCell: ({ column, cell, pageNumber, section }) => {
        if (section === 'foot') {
          footerPages.push(pageNumber)
          return
        }
        drawn[column.index].push(...cell.text)
        if (cell.text.length > 1) pages.push(pageNumber)
      },
    })
    assert.deepStrictEqual(drawn, [
      ['first', ...lines, 'last'],
      ['second', ...lines, 'end'],
    ])
    assert.deepStrictEqual(pages, [3, 4, 5, 6, 7, 8])
    assert.deepStrictEqual(footerPages, [9, 10])
  })

  it('stops if even a full page cannot hold one line', () => {
    const doc = new jsPDF({ unit: 'pt', format: [150, 160] })
    assert.throws(() => {
      autoTable(doc, {
        margin: { top: 75, bottom: 75, left: 10, right: 10 },
        styles: { cellWidth: 90 },
        horizontalPageBreak: true,
        horizontalPageBreakBehaviour: 'immediately',
        body: [['a', 'b']],
        willDrawPage: ({ pageNumber }) => assert(pageNumber <= 2),
      })
    }, RangeError)
  })

  it('previous typing', () => {
    applyPlugin(jsPDF)
    const doc = new jsPDF()
    ;((doc as any).autoTable as autoTableInstanceType)({ body: [['test']] })
    assert(true)
  })
})
