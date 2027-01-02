# V22 Transaction Editing

## RPC

`public.ledger_edit_transaction(...)` is a controlled, `SECURITY DEFINER`
function with an empty `search_path`. It requires authentication and verifies
the caller is a member of the transaction household.

It never accepts or changes `household_id` or `created_by`. It updates only
supported transaction fields and increments `transactions.edit_version`.

## Audit

`public.transaction_edit_audit` stores previous and updated values as JSONB,
the editor identity, and the edit timestamp. It is RLS-protected and
authenticated users receive SELECT only. There are no direct INSERT, UPDATE,
or DELETE grants.

The edit and audit insert run in the same PostgreSQL transaction.

## Concurrency

The caller supplies `p_expected_edit_version`. The RPC locks the transaction
row and rejects mismatched versions. A successful RPC increments the version
exactly once.

## Recurring transactions

Editing a transaction created by a recurring occurrence changes the transaction
only. The occurrence row, `transaction_id` linkage, status, schedule, and
recurring history are not modified or duplicated.
