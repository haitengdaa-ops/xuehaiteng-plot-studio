import assert from 'node:assert/strict'
import { arrowEndpoints, arrowFromPoints, newObject, objectMarkup, objectsSvg, snapObjectPosition } from '../src/charts/canvasObjects'
import { matplotlibObjectCode } from '../src/export/canvasObjectPython'
import { defaultStyle } from '../src/theme/presets'

const rect = newObject('rect', 'r', 'Arial')
const ellipse = newObject('ellipse', 'e', 'Arial')
const arrow = newObject('arrow', 'a', 'Arial')
const text = newObject('text', 't', 'Arial')

for (const object of [rect, ellipse, arrow, text]) {
  const markup = objectMarkup(object, 720, 456, true)
  assert.ok(markup.includes('data-object-hit="true"'), object.kind + ' needs a hit target')
  assert.ok(markup.includes('pointer-events:all') || markup.includes('pointer-events="all"'), object.kind + ' must receive interior hits')
  assert.ok(markup.includes('cursor:grab'), object.kind + ' needs a grab cursor')
  const exported = objectMarkup(object, 720, 456)
  assert.equal(exported.includes('data-object-hit'), false, object.kind + ' export must stay visual only')
}
assert.ok(objectMarkup(arrow, 720, 456, true).includes('data-endpoint="start"'))
assert.ok(objectMarkup(arrow, 720, 456, true).includes('data-endpoint="end"'))

assert.deepEqual(snapObjectPosition(42.3, 1.0), { x: 42.5, y: 0 })
assert.deepEqual(snapObjectPosition(50.8, 12.2), { x: 50, y: 12 })

const ends = arrowEndpoints(arrow, 720, 456)
const moved = arrowFromPoints(ends.start, { x: ends.end.x + 36, y: ends.end.y - 18 }, 720, 456, arrow.h / arrow.w)
const next = { ...arrow, ...moved }
const after = arrowEndpoints(next, 720, 456)
assert.ok(Math.hypot(after.start.x - ends.start.x, after.start.y - ends.start.y) < 8, 'arrow start stays put when the end moves')
assert.ok(Math.hypot(after.end.x - (ends.end.x + 36), after.end.y - (ends.end.y - 18)) < 10, 'arrow end follows the pointer')

const style = { ...defaultStyle('multi-line-ci'), canvasObjects: [text, arrow, rect, ellipse].map((object, index) => ({ ...object, x: 20 + index * 12, y: 30 + index * 8 })) }
const svg = objectsSvg(style)
assert.ok(svg.includes('<rect') && svg.includes('<ellipse') && svg.includes('<polygon') && svg.includes('<text'))
assert.equal(svg.includes('data-object-hit'), false)
assert.ok(matplotlibObjectCode(style).includes(String(style.canvasObjects[1].x)))
console.log('Annotation hit targets, snapping, arrow endpoints and export positions passed')
