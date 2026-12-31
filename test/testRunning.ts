import { jsPDF } from 'jspdf'
import assert from 'node:assert'
import type { UserOptions } from '../src/config'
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

  describe('immediate horizontal page breaks with a distinct startY', () => {
    const labels = (prefix: string, start: number, count: number) =>
      Array.from({ length: count }, (_, i) => prefix + (start + i))

    function renderPages(options: UserOptions, pageHeights = [160]) {
      const doc = new jsPDF({ unit: 'pt', format: [150, pageHeights[0]] })
      for (const height of pageHeights.slice(1)) doc.addPage([150, height])
      doc.setPage(1)
      const pages: string[][] = []
      autoTable(doc, {
        margin: { top: 55, bottom: 10, left: 10, right: 10 },
        horizontalPageBreak: true,
        horizontalPageBreakBehaviour: 'immediately',
        styles: { cellWidth: 90, cellPadding: 0, fontSize: 10 },
        body: labels('L', 1, 12).map((left, i) => [left, 'R' + (i + 1)]),
        ...options,
        willDrawPage: ({ pageNumber }) => {
          assert(pageNumber <= 6)
          pages.push([])
        },
        didDrawCell: ({ pageNumber, cell }) => {
          pages[pageNumber - 1].push(...cell.text)
          assert(
            cell.y + cell.height <= doc.internal.pageSize.getHeight() - 10,
            'Cell runs below the bottom margin: ' + cell.text.join(' '),
          )
        },
      })
      assert.equal(doc.getNumberOfPages(), pages.length)
      return pages
    }

    it.each([
      [5, 8],
      [55, 8],
      [85, 5],
    ])(
      'keeps paired column groups in bounds with startY %i',
      (startY, firstSliceSize) => {
        assert.deepStrictEqual(renderPages({ startY, showHead: 'never' }), [
          labels('L', 1, firstSliceSize),
          labels('R', 1, firstSliceSize),
          labels('L', firstSliceSize + 1, 12 - firstSliceSize),
          labels('R', firstSliceSize + 1, 12 - firstSliceSize),
        ])
      },
    )

    it('reserves the repeated head and foot on each replayed page', () => {
      const pages = renderPages({
        startY: 5,
        head: [['HL1\nHL2', 'HR1\nHR2']],
        foot: [['FL', 'FR']],
        showFoot: 'everyPage',
      })
      assert.deepStrictEqual(
        pages,
        [
          [1, 5],
          [6, 5],
          [11, 2],
        ].flatMap(([start, count]) =>
          ['L', 'R'].map((side) => [
            'H' + side + '1',
            'H' + side + '2',
            ...labels(side, start, count),
            'F' + side,
          ]),
        ),
      )
    })

    it('reserves last-page footers only for the final slice of each group', () => {
      const pages = renderPages({
        startY: 5,
        showHead: 'never',
        foot: [['FL', 'FR']],
        showFoot: 'lastPage',
        body: labels('L', 1, 16).map((left, i) => [left, 'R' + (i + 1)]),
      })
      assert.deepStrictEqual(pages, [
        labels('L', 1, 8),
        labels('R', 1, 8),
        labels('L', 9, 7),
        labels('R', 9, 7),
        ['L16', 'FL'],
        ['R16', 'FR'],
      ])
    })

    it('keeps repeated columns in the same row slices as the other columns', () => {
      const pages = renderPages({
        startY: 5,
        showHead: 'never',
        styles: { cellWidth: 60, cellPadding: 0, fontSize: 10 },
        horizontalPageBreakRepeat: 0,
        body: labels('L', 1, 12).map((left, i) => [
          left,
          'R' + (i + 1),
          'M' + (i + 1),
        ]),
      })
      assert.deepStrictEqual(
        pages,
        [
          [1, 8],
          [9, 4],
        ].flatMap(([start, count]) =>
          ['R', 'M'].map((side) =>
            labels('L', start, count).flatMap((left, i) => [
              left,
              side + (start + i),
            ]),
          ),
        ),
      )
    })

    it('splits a tall row for replay without repeating the first-page head', () => {
      const pages = renderPages({
        startY: 5,
        head: [['HL', 'HR']],
        showHead: 'firstPage',
        body: [[labels('L', 1, 10).join('\n'), labels('R', 1, 10).join('\n')]],
      })
      assert.deepStrictEqual(pages, [
        ['HL', ...labels('L', 1, 8)],
        labels('R', 1, 8),
        labels('L', 9, 2),
        labels('R', 9, 2),
      ])
    })

    it.each([2, 3])(
      'uses the taller next page with %i column groups',
      (groupCount) => {
        const row = ['L1', 'R1', 'M1'].slice(0, groupCount)
        const pages = renderPages(
          {
            startY: 5,
            margin: { top: 155, bottom: 10, left: 10, right: 10 },
            body: [row],
          },
          [160, 300],
        )
        assert.deepStrictEqual(
          pages,
          row.map((label) => [label]),
        )
      },
    )

    it('uses the shortest of the upcoming pages, not just the next one', () => {
      const sides = ['L', 'R', 'M']
      const pages = renderPages(
        {
          startY: 5,
          body: Array.from({ length: 12 }, (_, i) =>
            sides.map((side) => side + (i + 1)),
          ),
        },
        [300, 280, 160],
      )
      assert.deepStrictEqual(
        pages,
        [
          [1, 8],
          [9, 4],
        ].flatMap(([start, count]) =>
          sides.map((side) => labels(side, start, count)),
        ),
      )
    })

    it('recalculates replay height after retrying on a fresh page', () => {
      const pages = renderPages({ startY: 140 }, [160, 300, 160])
      assert.deepStrictEqual(pages, [
        [],
        labels('L', 1, 8),
        labels('R', 1, 8),
        labels('L', 9, 4),
        labels('R', 9, 4),
      ])
    })

    it('keeps the extra first-page space when there is only one column group', () => {
      const rows = labels('L', 1, 12).map((left, i) => [left, 'R' + (i + 1)])
      const pages = renderPages({
        startY: 5,
        styles: { cellWidth: 60, cellPadding: 0, fontSize: 10 },
        body: rows,
      })
      assert.deepStrictEqual(pages, [rows.flat()])
    })
  })

  it('previous typing', () => {
    applyPlugin(jsPDF)
    const doc = new jsPDF()
    ;((doc as any).autoTable as autoTableInstanceType)({ body: [['test']] })
    assert(true)
  })
})
