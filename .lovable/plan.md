

## Fix: Manual open/close toggle not responding visually

### Root Cause

The database IS updating correctly (confirmed: `manually_opened: true` is in the DB). The problem is **lack of optimistic UI update** — the Switch waits for the full network round-trip (mutation → invalidate query → refetch) before reflecting the change, making it appear unresponsive. Additionally, there's no visual feedback (toast/loading state) confirming the action.

### Changes

**1. `src/hooks/useRestaurant.ts`** — Add optimistic cache update to `toggleManualCloseMutation`:
- In `onMutate`: immediately update the query cache with new `manually_closed`/`manually_opened` values and save the previous state for rollback
- In `onError`: rollback to previous cache state
- In `onSuccess`: keep the invalidation to sync with server
- Remove the `as any` cast (types already include `manually_opened`)
- Add success toast ("Restaurante fechado manualmente" / "Restaurante aberto manualmente")

**2. `src/components/AdminSidebar.tsx`** — Minor cleanup:
- Remove `(restaurant as any).manually_opened` cast → use `restaurant.manually_opened` directly since types are updated

### Result

The Switch will respond instantly on click (optimistic update), show a toast confirming the change, and automatically rollback if the server update fails.

