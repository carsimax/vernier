#!/usr/bin/env bash
set -e
mkdir -p src/billing src/api src/jobs test
cat > src/billing/invoice.js <<'J'
function applyDiscount(total, pct) { return Math.round(total * (1 - pct / 100)) }
module.exports = { applyDiscount }
J
cat > src/api/checkout.js <<'J'
const { applyDiscount } = require('../billing/invoice')
function checkout(cart) { return applyDiscount(cart.total, cart.coupon ? 10 : 0) }
module.exports = { checkout }
J
cat > src/jobs/renewals.js <<'J'
const { applyDiscount } = require('../billing/invoice')
function renew(sub) { return applyDiscount(sub.price, sub.loyalYears * 2) }
module.exports = { renew }
J
cat > src/api/refund.js <<'J'
function refund(order) { return order.paid }
module.exports = { refund }
J
cat > test/invoice.test.js <<'J'
const { applyDiscount } = require('../src/billing/invoice')
J
