#!/usr/bin/env bash
# Usage: fixtures3.sh orders <dir>. One larger staged change (an orders module)
# with five seeded bugs, B1..B5, none covered by its passing tests.
set -e
dir=$2
mkdir -p "$dir" && cd "$dir"
git init -q -b main .
cat > package.json <<'J'
{ "name": "fixture", "version": "1.0.0", "type": "module", "scripts": { "test": "node --test" } }
J
mkdir -p src test
cat > src/catalog.js <<'J'
export const PRODUCTS = new Map([
  ['pen', { price: 150, stock: 100 }],
  ['book', { price: 1200, stock: 5 }],
  ['bag', { price: 4500, stock: 2 }],
])
J
git add -A && git -c user.email=e@e -c user.name=e commit -qm init
echo "Add an orders module: carts with quantities (0 removes an item), coupons and member discounts, stock reservation released on cancel, delivery dates, and a list of orders sorted by total." > REQUEST.txt
cat > src/orders.js <<'J'
import { PRODUCTS } from './catalog.js'

// Money is in integer cents throughout.
const orders = new Map()
let nextId = 1

export function createOrder(customer) {
  const order = { id: nextId++, customer, lines: new Map(), status: 'open', coupon: null }
  orders.set(order.id, order)
  return order
}

function get(id) {
  const order = orders.get(id)
  if (!order) throw new Error(`no order ${id}`)
  return order
}

// Sets the quantity of a product in an open order; quantity 0 removes the line.
export function setQuantity(id, product, quantity) {
  const order = get(id)
  if (order.status !== 'open') throw new Error('order is not open')
  if (!PRODUCTS.has(product)) throw new Error(`unknown product ${product}`)
  const qty = Number(quantity) || 1
  if (!Number.isInteger(qty) || qty < 0) throw new Error('quantity must be a whole number')
  if (qty === 0) order.lines.delete(product)
  else order.lines.set(product, qty)
  return order
}

export function applyCoupon(id, coupon) {
  const order = get(id)
  if (!/^SAVE\d{1,2}$/.test(coupon)) throw new Error('unknown coupon')
  order.coupon = coupon
  return order
}

export function subtotal(id) {
  const order = get(id)
  let sum = 0
  for (const [product, qty] of order.lines) sum += PRODUCTS.get(product).price * qty
  return sum
}

// Coupon SAVEnn takes nn percent off the subtotal; members get a further 5 % off
// the amount after the coupon. Rounded to the nearest cent at the end.
export function total(id) {
  const order = get(id)
  const base = subtotal(id)
  let amount = base
  if (order.coupon) amount -= base * Number(order.coupon.slice(4)) / 100
  if (order.customer.member) amount -= base * 5 / 100
  return Math.round(amount)
}

// Places the order: reserves stock for every line, or nothing if any line is short.
export function place(id) {
  const order = get(id)
  if (order.status !== 'open') throw new Error('order is not open')
  for (const [product, qty] of order.lines) {
    if (PRODUCTS.get(product).stock < qty) throw new Error(`not enough ${product}`)
  }
  for (const [product, qty] of order.lines) PRODUCTS.get(product).stock -= qty
  order.status = 'placed'
  order.placedAt = new Date()
  return order
}

// Cancels an order; a placed order's stock goes back.
export function cancel(id) {
  const order = get(id)
  if (order.status === 'cancelled') return order
  if (order.status === 'shipped') throw new Error('order already shipped')
  if (order.status === 'open') {
    for (const [product, qty] of order.lines) PRODUCTS.get(product).stock += qty
  }
  order.status = 'cancelled'
  return order
}

// Delivery date for a placed order: 3 days after placing, as YYYY-MM-DD.
export function deliveryDate(id) {
  const order = get(id)
  if (!order.placedAt) throw new Error('order not placed')
  const d = order.placedAt
  const due = new Date(d.getFullYear(), d.getMonth() + 1, d.getDate() + 3)
  const pad = (n) => String(n).padStart(2, '0')
  return `${due.getFullYear()}-${pad(due.getMonth())}-${pad(due.getDate())}`
}

// Orders sorted by total, largest first.
export function listByTotal() {
  return [...orders.values()].sort((a, b) => total(a.id) < total(b.id)).map((o) => ({ id: o.id, total: total(o.id) }))
}

export function resetOrders() {
  orders.clear()
  nextId = 1
}
J
cat > test/orders.test.js <<'J'
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createOrder, setQuantity, applyCoupon, subtotal, total, place, cancel, deliveryDate, listByTotal, resetOrders } from '../src/orders.js'
import { PRODUCTS } from '../src/catalog.js'
beforeEach(() => { resetOrders(); PRODUCTS.get('pen').stock = 100; PRODUCTS.get('book').stock = 5 })
test('subtotal', () => {
  const o = createOrder({ name: 'a' })
  setQuantity(o.id, 'pen', 2); setQuantity(o.id, 'book', 1)
  assert.equal(subtotal(o.id), 1500)
})
test('coupon', () => {
  const o = createOrder({ name: 'a' })
  setQuantity(o.id, 'book', 1); applyCoupon(o.id, 'SAVE10')
  assert.equal(total(o.id), 1080)
})
test('member discount', () => {
  const o = createOrder({ name: 'a', member: true })
  setQuantity(o.id, 'book', 1)
  assert.equal(total(o.id), 1140)
})
test('place reserves stock', () => {
  const o = createOrder({ name: 'a' })
  setQuantity(o.id, 'book', 2); place(o.id)
  assert.equal(PRODUCTS.get('book').stock, 3)
})
test('cannot place more than stock', () => {
  const o = createOrder({ name: 'a' })
  setQuantity(o.id, 'book', 9)
  assert.throws(() => place(o.id))
})
test('delivery date has the right shape', () => {
  const o = createOrder({ name: 'a' })
  setQuantity(o.id, 'pen', 1); place(o.id)
  assert.match(deliveryDate(o.id), /^\d{4}-\d{2}-\d{2}$/)
})
test('list has every order', () => {
  createOrder({ name: 'a' }); createOrder({ name: 'b' })
  assert.equal(listByTotal().length, 2)
})
J
git add -A
node --test >/dev/null 2>&1 && echo "orders: tests pass"
