# Commercial operations

Set `PAYMENT_MODE=local_test` on an isolated development instance to exercise course, workshop, mentorship and marketplace checkout. Test courses and marketplace orders can also follow the existing Razorpay Test Mode boundary when configured. Paid workshop and mentorship reservations use the local simulator. Checkout integrations stay disabled in the production profile.

- Course checkout snapshots the database price in integer paise. A paid course opens only after the central order is confirmed. A fully refunded order revokes that purchase entitlement. Free or classroom entitlements follow their own rules.
- Paid sessions reserve a seat inside a SQLite write transaction. Holds expire at checkout expiry or session start, whichever is earlier. The meeting link appears only after confirmation. Cancel a paid learner reservation through Orders before start. Host cancellation before a paid session begins releases pending holds and reverses confirmed local sandbox orders.
- Confirmed teaching transactions create immutable sale ledger entries. Completed refunds append reversal entries. Creator Studio shows gross, fee and net totals from these rows. The sandbox fee is zero. Settlement, taxes, shipping carrier integration, live payouts and commercial invoice issuance await operational setup.
- Existing marketplace reserve, payment reconciliation, buyer order history, seller fulfillment, verified-order feedback and inventory restoration remain in use. The current Razorpay test boundary verifies raw signed events and server totals. A pending gateway link with an uncertain result requires reconciliation against its application order reference.

[Razorpay Standard Payment Links](https://hdfcbank-collectnow-docs.razorpay.com/api/payments/payment-links/create-standard/) · [Owner activation](OWNER_ACTIVATION_CHECKLIST.md)
