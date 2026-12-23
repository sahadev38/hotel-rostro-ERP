# Greenleaf Bistro — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Menu & Tables**: Readable by anyone for Storefront & Table QR ordering; only verified admin or active staff can create, edit, or delete.
2. **Order Creation vs. PII Isolation**: Unauthenticated guests can submit a new order (`status == 'new'`, `paymentStatus == 'unpaid'`, `source in ['storefront', 'table_qr']`), bounded to `items.size() <= 30`, with server `request.time`. Guest phone/address live ONLY inside `/orders/{orderId}` (never readable by public `get`/`list`).
3. **PII-Free Guest Tracking**: `/orderStatus/{orderId}` exposes only `{ orderNumber, source, fulfillment, tableNumber, itemCount, total, status, createdAt, updatedAt }` with zero PII so customers can watch order progress live.
4. **Staff Alerts**: Guests can emit only `new_order`, `waiter_call`, or `bill_request` alerts with `read == false` and server `createdAt == request.time`. Only staff/admin can read, acknowledge (`read: true`), or delete alerts.
5. **Inventory & RBAC**: Strictly restricted to verified admin or active staff. Self-assignment of roles in `/staff/{uid}` is forbidden.
6. **Immutable Fields**: `createdAt`, `orderNumber`, and `source` cannot change after creation.

## 2. Dirty Dozen Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated menu price tamper**: `UPDATE /menu/MENU_01 { price: 0.01 }` → DENIED.
2. **Unauthenticated order list scrape (PII leak)**: `LIST /orders` → DENIED.
3. **Order status shortcut on create**: `CREATE /orders/ord1 { status: 'served', paymentStatus: 'paid' }` → DENIED.
4. **Spoofed timestamp on order**: `CREATE /orders/ord2 { createdAt: '2020-01-01T00:00:00Z' }` → DENIED.
5. **Shadow ghost field on menu**: `CREATE /menu/MENU_99 { ...valid, isFeaturedAdmin: true }` → DENIED.
6. **Unbounded items array DoS**: `CREATE /orders/ord3 { items: [/* 31 items */] }` → DENIED.
7. **ID poisoning**: `CREATE /menu/<1500 char junk id>` → DENIED.
8. **Unverified admin email spoof**: `auth: { email: 'sahadev38@gmail.com', email_verified: false }` → DENIED.
9. **Self-assigned staff role escalation**: `CREATE /staff/attackerUid { role: 'admin', active: true }` → DENIED.
10. **Non-staff reading inventory**: `LIST /inventory` (anonymous) → DENIED.
11. **Guest forging pre-read alert**: `CREATE /staffAlerts/a1 { type: 'waiter_call', read: true }` → DENIED.
12. **Guest mutating table status directly**: `UPDATE /tables/TBL_01 { status: 'available' }` → DENIED.
