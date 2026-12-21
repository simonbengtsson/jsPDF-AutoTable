import { jsPDF } from 'jspdf'
import assert from 'node:assert'
import autoTable from '../src/main'

type DrawOp =
  | { kind: 'rect'; style: string; page: number; x: number; y: number }
  | {
      kind: 'line'
      style: string
      page: number
      x1: number
      y1: number
      x2: number
      y2: number
      lineWidth: number
      drawColor: string
    }
  | { kind: 'addPage'; page: number }

function recordDrawOps(doc: jsPDF): DrawOp[] {
  const ops: DrawOp[] = []
  const origRect = doc.rect.bind(doc)
  const origLine = doc.line.bind(doc)
  const origAddPage = doc.addPage.bind(doc)

  doc.rect = ((x: number, y: number, w: number, h: number, style?: string) => {
    ops.push({
      kind: 'rect',
      style: style || '',
      page: doc.getCurrentPageInfo().pageNumber,
      x,
      y,
    })
    return origRect(x, y, w, h, style)
  }) as typeof doc.rect

  doc.line = ((
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    style?: string,
  ) => {
    ops.push({
      kind: 'line',
      style: style || '',
      page: doc.getCurrentPageInfo().pageNumber,
      x1,
      y1,
      x2,
      y2,
      lineWidth: doc.getLineWidth(),
      drawColor: doc.getDrawColor(),
    })
    return origLine(x1, y1, x2, y2, style)
  }) as typeof doc.line

  doc.addPage = ((...args: Parameters<typeof doc.addPage>) => {
    const res = origAddPage(...args)
    ops.push({
      kind: 'addPage',
      page: doc.getCurrentPageInfo().pageNumber,
    })
    return res
  }) as typeof doc.addPage

  return ops
}

describe('tableDrawer border layering', () => {
  it('draws object bottom borders after subsequent filled cells', () => {
    const doc = new jsPDF()
    const ops = recordDrawOps(doc)

    autoTable(doc, {
      theme: 'plain',
      body: [
        [
          {
            content: 'Cell with 2 pt border',
            styles: {
              fillColor: [240, 240, 240],
              lineColor: [0, 0, 0],
              lineWidth: { bottom: 2 },
            },
          },
          {
            content: 'Cell with 2 pt border',
            styles: {
              fillColor: [240, 240, 240],
              lineColor: [0, 0, 0],
              lineWidth: { bottom: 2 },
            },
          },
        ],
        [
          {
            content: 'Filled',
            styles: { fillColor: [200, 200, 255] },
          },
          {
            content: 'Transparent cell',
            styles: { fillColor: false },
          },
        ],
      ],
    })

    const lastFillIndex = ops.reduce(
      (last, op, idx) => (op.kind === 'rect' && op.style === 'F' ? idx : last),
      -1,
    )
    const borderIndices = ops
      .map((op, idx) => (op.kind === 'line' ? idx : -1))
      .filter((idx) => idx >= 0)

    assert.equal(borderIndices.length, 2)
    assert(
      borderIndices.every((idx) => idx > lastFillIndex),
      `expected all borders (${borderIndices.join(',')}) after last fill (${lastFillIndex})`,
    )
  })

  it('draws head bottom border after body cell fills', () => {
    const doc = new jsPDF()
    const ops = recordDrawOps(doc)

    autoTable(doc, {
      head: [['H1', 'H2']],
      body: [['B1', 'B2']],
      foot: [['F1', 'F2']],
      headStyles: {
        fillColor: [255, 255, 255],
        lineColor: [0, 0, 0],
        lineWidth: { bottom: 2 },
      },
      footStyles: {
        fillColor: [255, 255, 255],
        lineColor: [0, 0, 0],
        lineWidth: { top: 2 },
      },
    })

    const lastFillIndex = ops.reduce(
      (last, op, idx) => (op.kind === 'rect' && op.style === 'F' ? idx : last),
      -1,
    )
    const borderIndices = ops
      .map((op, idx) => (op.kind === 'line' ? idx : -1))
      .filter((idx) => idx >= 0)

    assert.equal(borderIndices.length, 4)
    assert(
      borderIndices.every((idx) => idx > lastFillIndex),
      `expected all section borders after last fill (${lastFillIndex})`,
    )
  })

  it('draws object right borders after the next filled cell', () => {
    const doc = new jsPDF()
    const ops = recordDrawOps(doc)

    autoTable(doc, {
      theme: 'plain',
      body: [
        [
          {
            content: 'Left',
            styles: {
              fillColor: [240, 240, 240],
              lineColor: [0, 0, 0],
              lineWidth: { right: 2 },
            },
          },
          {
            content: 'Right',
            styles: {
              fillColor: [200, 200, 255],
            },
          },
        ],
      ],
    })

    const lastFillIndex = ops.reduce(
      (last, op, idx) => (op.kind === 'rect' && op.style === 'F' ? idx : last),
      -1,
    )
    const borderIndex = ops.findIndex((op) => op.kind === 'line')

    assert(borderIndex > lastFillIndex)
  })

  it('draws numeric borders after all filled cell backgrounds', () => {
    const doc = new jsPDF()
    const ops = recordDrawOps(doc)

    autoTable(doc, {
      theme: 'plain',
      body: [
        [
          {
            content: 'Bordered',
            styles: {
              fillColor: [240, 240, 240],
              lineColor: [0, 0, 0],
              lineWidth: 2,
            },
          },
          {
            content: 'Adjacent',
            styles: { fillColor: [200, 200, 255] },
          },
        ],
        [
          {
            content: 'Below',
            styles: { fillColor: [200, 255, 200] },
          },
          {
            content: 'Plain',
            styles: { fillColor: false },
          },
        ],
      ],
    })

    const lastFillIndex = ops.reduce(
      (last, op, idx) => (op.kind === 'rect' && op.style === 'F' ? idx : last),
      -1,
    )
    const strokeIndices = ops
      .map((op, idx) =>
        op.kind === 'rect' && (op.style === 'S' || op.style === 'DF')
          ? idx
          : -1,
      )
      .filter((idx) => idx >= 0)

    assert.equal(strokeIndices.length, 1)
    assert(
      strokeIndices[0] > lastFillIndex,
      `expected border rect (${strokeIndices[0]}) after last fill (${lastFillIndex})`,
    )
    assert.equal(
      ops[strokeIndices[0]].kind === 'rect' && ops[strokeIndices[0]].style,
      'S',
    )
  })

  it('flushes borders per page on multi-page tables', () => {
    const doc = new jsPDF()
    const ops = recordDrawOps(doc)

    const body = Array.from({ length: 40 }, (_, i) => [
      {
        content: `Row ${i}`,
        styles: {
          fillColor: [240, 240, 240] as [number, number, number],
          lineColor: [0, 0, 0] as [number, number, number],
          lineWidth: { bottom: 2 },
        },
      },
    ])

    autoTable(doc, { theme: 'plain', body })

    const pageCount = doc.getNumberOfPages()
    assert(pageCount >= 2)

    for (let page = 1; page <= pageCount; page++) {
      const pageOps = ops.filter((op) => op.page === page)
      const lastFill = pageOps.reduce(
        (last, op, idx) =>
          op.kind === 'rect' && op.style === 'F' ? idx : last,
        -1,
      )
      const firstLine = pageOps.findIndex((op) => op.kind === 'line')
      assert(lastFill >= 0, `expected fills on page ${page}`)
      assert(
        firstLine > lastFill,
        `expected borders after fills on page ${page}`,
      )
    }
  })

  it('preserves willDrawCell draw color override and didDrawCell timing', () => {
    const doc = new jsPDF()
    const ops = recordDrawOps(doc)
    const hookOrder: string[] = []

    autoTable(doc, {
      theme: 'plain',
      body: [
        [
          {
            content: 'A',
            styles: {
              fillColor: [240, 240, 240],
              lineColor: [0, 0, 0],
              lineWidth: { bottom: 2 },
            },
          },
          {
            content: 'B',
            styles: { fillColor: [200, 200, 255] },
          },
        ],
      ],
      willDrawCell: (data) => {
        hookOrder.push(`will:${data.column.index}`)
        if (data.column.index === 0) {
          data.doc.setDrawColor(255, 0, 0)
        }
      },
      didDrawCell: (data) => {
        hookOrder.push(`did:${data.column.index}`)
      },
    })

    assert.deepEqual(hookOrder, ['will:0', 'did:0', 'will:1', 'did:1'])
    const lineOp = ops.find((op) => op.kind === 'line')
    assert(lineOp && lineOp.kind === 'line')
    assert.equal(lineOp.drawColor, '#ff0000')
  })

  it('draws deferred border on the page where the cell was rendered when didDrawCell adds a page', () => {
    const doc = new jsPDF()
    const ops = recordDrawOps(doc)

    autoTable(doc, {
      theme: 'plain',
      body: [
        [
          {
            content: 'First',
            styles: {
              fillColor: [240, 240, 240],
              lineColor: [0, 0, 0],
              lineWidth: { bottom: 2 },
            },
          },
          {
            content: 'Second',
            styles: {
              fillColor: [200, 200, 255],
              lineColor: [0, 0, 0],
              lineWidth: { bottom: 2 },
            },
          },
        ],
      ],
      didDrawCell: (data) => {
        if (data.column.index === 0) {
          data.doc.addPage()
        }
      },
    })

    const lineOps = ops.filter((op) => op.kind === 'line')
    assert.equal(lineOps.length, 2)
    assert.equal(lineOps[0].page, 1)
    assert.equal(lineOps[1].page, 2)
  })

  it('keeps borders above fills with horizontalPageBreak and nested tables', () => {
    const doc = new jsPDF()
    const ops = recordDrawOps(doc)

    autoTable(doc, {
      theme: 'plain',
      horizontalPageBreak: true,
      body: [
        [
          {
            content: 'Parent',
            styles: {
              fillColor: [240, 240, 240],
              lineColor: [0, 0, 0],
              lineWidth: { bottom: 2 },
              minCellHeight: 40,
            },
          },
          {
            content: 'Wide '.repeat(60),
            styles: {
              fillColor: [200, 200, 255],
              lineColor: [0, 0, 0],
              lineWidth: { bottom: 2 },
            },
          },
        ],
        [
          {
            content: 'Row 2 Col 1',
            styles: { fillColor: [200, 255, 200] },
          },
          {
            content: 'Row 2 Col 2',
            styles: { fillColor: [200, 255, 200] },
          },
        ],
      ],
      didDrawCell: (data) => {
        if (data.row.index === 0 && data.column.index === 0) {
          autoTable(doc, {
            startY: data.cell.y + 2,
            margin: { left: data.cell.x + 2 },
            tableWidth: data.cell.width - 4,
            theme: 'grid',
            body: [['Inner 1'], ['Inner 2']],
          })
        }
      },
    })

    for (let page = 1; page <= doc.getNumberOfPages(); page++) {
      const pageOps = ops.filter((op) => op.page === page)
      const lastFill = pageOps.reduce(
        (last, op, idx) =>
          op.kind === 'rect' && op.style === 'F' ? idx : last,
        -1,
      )
      const lines = pageOps
        .map((op, idx) => (op.kind === 'line' ? idx : -1))
        .filter((idx) => idx >= 0)
      if (lines.length > 0) {
        assert(
          lines.every((idx) => idx > lastFill),
          `expected all lines after last fill on page ${page}`,
        )
      }
    }
  })
})
