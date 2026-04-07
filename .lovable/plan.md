

## Fix: Remove overly permissive RLS INSERT policy on `loyalty_progress`

### Problem
The `loyalty_progress` table has a `Public can upsert loyalty` INSERT policy with `WITH CHECK (true)`, allowing anyone to insert arbitrary rows directly. This triggers the `SUPA_rls_policy_always_true` warning.

### Why it's safe to remove
All loyalty operations go through two `SECURITY DEFINER` functions — `increment_loyalty()` and `check_loyalty()` — which bypass RLS entirely. No client code inserts into `loyalty_progress` directly. The permissive INSERT policy is unused and unnecessary.

### Change
One database migration:

```sql
DROP POLICY "Public can upsert loyalty" ON public.loyalty_progress;
```

This removes the only `WITH CHECK (true)` write policy flagged by the scanner. The SELECT policy (`USING (true)`) is intentionally excluded from this warning per the scanner's own rules, and the admin/super_admin policies remain unchanged.

### Files changed
- Database migration only (1 SQL statement). No frontend code changes needed.

