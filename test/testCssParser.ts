import assert from 'node:assert'
import { Window } from 'happy-dom'
import { parseCss } from '../src/cssParser'

const window = new Window() as unknown as globalThis.Window
const table = window.document.createElement('table')
window.document.body.appendChild(table)

describe('css parser', () => {
  it('normal styles', () => {
    const style = {
      fontFamily: 'Times',
      borderColor: 'rgba(0, 0, 0, 0)',
      fontStyle: 'italic',
      fontWeight: 'bold',
      backgroundColor: 'rgba(240, 255, 255, 1)',
      color: 'rgb(50, 50, 50)',
      textAlign: 'center',
      verticalAlign: 'top',
      fontSize: '16px',
      paddingTop: '5px',
      paddingLeft: '5px',
      paddingRight: '5px',
      paddingBottom: '5px',
      borderTopWidth: '2px',
      borderBottomWidth: '2px',
      borderLeftWidth: '2px',
      borderRightWidth: '2px',
    }
    const pxScaleFactor = 96 / 72
    let element = table.insertRow()
    for (const [prop, value] of Object.entries(style)) {
      element.style[prop] = value
    }
    const styles = parseCss([], element, 1, element.style, window)
    assert(styles, 'Should have result')
    assert(styles.fillColor, 'Parse color')
    assert(styles.halign === 'center', 'Horizontal align')
    assert(styles.valign === 'top', 'String value')
    assert.equal(
      (styles as any).cellPadding.top,
      5 / pxScaleFactor,
      'Cell padding',
    )
    assert.equal(typeof styles.lineWidth, 'number', 'Line width number')
    assert.equal(styles.lineWidth, 2 / pxScaleFactor, 'Line width')
    assert(styles.fontSize === 16 / pxScaleFactor, 'No font size')
  })

  it('keeps fractional CSS pixels when converting font and padding sizes', () => {
    const cell = table.insertRow().insertCell()
    cell.style.fontSize = '13.5px'
    cell.style.lineHeight = '21.5px'
    cell.style.padding = '1px 2.25px 5.5px 0.5px'

    for (const scaleFactor of [1, 2]) {
      const styles = parseCss([], cell, scaleFactor, cell.style, window)
      assert.equal(styles.fontSize, 10.125)
      assert.deepStrictEqual(styles.cellPadding, {
        top: 3 / scaleFactor,
        right: 1.6875 / scaleFactor,
        bottom: 4.125 / scaleFactor,
        left: 0.375 / scaleFactor,
      })
    }
  })

  it('individual border sides', () => {
    const style = {
      borderRightWidth: '2px',
      borderBottomWidth: '3px',
      borderLeftWidth: '4px',
    }
    const pxScaleFactor = 96 / 72
    const scaleFactor = 2
    let element = table.insertRow()
    for (const [prop, value] of Object.entries(style)) {
      element.style[prop] = value
    }
    const styles = parseCss([], element, scaleFactor, element.style, window)
    assert.equal(typeof styles.lineWidth, 'object', 'Line width object')
    assert.deepStrictEqual(
      styles.lineWidth,
      {
        top: 0,
        right: 2 / pxScaleFactor / scaleFactor,
        bottom: 3 / pxScaleFactor / scaleFactor,
        left: 4 / pxScaleFactor / scaleFactor,
      },
      'Line widths',
    )
  })

  it('minimal styles', () => {
    let element = table.insertRow()
    const styles = parseCss([], element, 1, element.style, window)
    assert(styles, 'Should have result')
    assert.strictEqual(styles.fillColor, undefined, 'Transparent')
    assert(styles.halign == null, 'Empty string halign')
    assert(styles.valign == null, 'Empty tring valign')
    assert((styles as any).cellPadding?.top == 0, 'Empty string padding')
    assert(styles.fontStyle == null, 'No font style')
  })
})
