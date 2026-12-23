import test from 'node:test'
import assert from 'node:assert/strict'
import { trackingProgress } from '../../KRAHILACLOTHINGcustomer-main/src/lib/order-tracking.ts'
test('tracking reflects recorded fulfillment without inventing later progress', () => {
  assert.deepEqual(trackingProgress('Pending').stages.map(stage => stage.state), ['active', 'upcoming', 'upcoming', 'upcoming'])
  assert.match(trackingProgress('Pending').description, /awaiting processing/)
  assert.deepEqual(trackingProgress('Shipped').stages.map(stage => stage.state), ['done', 'done', 'active', 'upcoming'])
  assert.equal(trackingProgress('Delivered').stages.at(-1).state, 'active')
})
test('voided and unknown statuses do not produce fictitious shipment progress', () => {
  assert.equal(trackingProgress('Voided').stages.length, 0)
  assert.match(trackingProgress('Voided').description, /voided/)
  assert.equal(trackingProgress('Unknown').stages.length, 0)
})
