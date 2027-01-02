# V22 Security Checklist

- [ ] Apply the migration in a backup-protected test project.
- [ ] Verify migration-owned function ownership.
- [ ] Verify `PUBLIC` and `anon` cannot execute the RPC.
- [ ] Verify `authenticated` can execute the RPC.
- [ ] Verify authenticated users have no UPDATE or DELETE grant on transactions.
- [ ] Verify audit table has authenticated SELECT only.
- [ ] Verify audit table has no direct INSERT, UPDATE, or DELETE grants.
- [ ] Verify L can edit F and F can edit L within the household.
- [ ] Verify cross-household edits are rejected.
- [ ] Verify stale edit versions are rejected.
- [ ] Verify audit entries are created only for successful edits.
- [ ] Verify SGD and foreign-currency conversion validation.
- [ ] Verify recurring transaction IDs and occurrence links remain unchanged.
- [ ] Verify CSV formula sanitisation in browser downloads.
- [ ] Verify mobile dialog, keyboard focus, and dark mode.
