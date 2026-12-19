# Fix: Reactivity and State Mutation Issues

## Problem Identified
After fixing the API timeout issue, a new error appeared in the debugger stack trace:
```
getOrderedMasterCategory (https://alpha.agatha-budget.fr/assets/index-BZPCJxRg.js#21)
```

This indicated a **reactivity/state mutation issue** in the Pinia store.

## Root Cause
The `getOrderedMasterCategory()` method in `budgetStore.ts` was **mutating the store state directly**:

```typescript
getOrderedMasterCategory(): MasterCategory[] {
  return this.masterCategories.sort(function(a,b) {
    return (a.name < b.name) ? -1 : 1 
  })
}
```

**Problems:**
1. **State Mutation**: The `.sort()` method sorts the array **in place**, directly mutating `this.masterCategories`
2. **Reactivity Issues**: Mutating state outside of actions can break Vue's reactivity system
3. **No Safety Checks**: If `masterCategories` was not an array or if items were undefined, it could cause errors
4. **Similar Issues**: Other getter methods had similar problems with missing safety checks

## Changes Made

### 1. budgetStore.ts
**File:** `src/stores/budgetStore.ts`

#### Fixed `getOrderedMasterCategory()`:
- **Before**: Mutated the original array with `.sort()`
- **After**: Creates a copy with `[...this.masterCategories]` before sorting
- Added safety check to ensure `masterCategories` is an array
- Added null checks for `a.name` and `b.name`
- Fixed the sort comparison to handle equality case (returns 0)

#### Fixed `orderCategory()`:
- **Before**: Mutated the input array
- **After**: Creates a copy before sorting
- Added null checks for category names

#### Fixed All Getter Methods:
Added safety checks to all getter methods that iterate over arrays:
- `getMasterCategoryById()` - checks if `masterCategories` is an array
- `getCategoryById()` - checks if `categories` is an array
- `getCategoriesByMasterCategory()` - checks if `categories` is an array and `masterCategory?.id` exists
- `getCategoriesByArchivedStatus()` - checks if `categories` is an array
- `getAccountById()` - checks if `accounts` is an array
- `getAccountByBankAccountId()` - checks if `accounts` is an array

Added optional chaining (`?.`) to all property accesses to prevent errors on undefined/null values.

### 2. operationStore.ts
**File:** `src/stores/operationStore.ts`

#### Fixed `retrieveOperations()`:
- **Before**: Used fire-and-forget promise (no error handling)
- **After**: Made it async and added try/catch block
- Ensures `storeLoaded` is always set to true, even on error

#### Fixed Getter Methods:
- `getOperationByAccount()` - returns empty array if accountId doesn't exist
- `getOperationByAccountAndCategory()` - added null checks for operations and daughters

## Why This Fixes the Issue

### 1. No More State Mutation
By creating copies before sorting, we prevent direct state mutation:
```typescript
// Good - creates a copy
return [...this.masterCategories].sort(...)

// Bad - mutates original
return this.masterCategories.sort(...)
```

### 2. Better Error Handling
All getter methods now:
- Check if arrays are actually arrays
- Use optional chaining (`?.`) to prevent errors on undefined/null
- Return safe defaults (empty arrays, null) instead of throwing errors

### 3. Proper Async Handling
The `retrieveOperations()` method now properly handles errors and ensures the loading state is always updated.

## Testing Recommendations

### 1. Test with Empty State
Verify the app doesn't crash when stores are in their initial state:
- `masterCategories: []`
- `categories: []`
- `accounts: []`

### 2. Test with Partial Data
Verify the app handles cases where some data is loaded but not all:
- Budget loaded but masterCategories not yet
- MasterCategories loaded but categories not yet

### 3. Check Console for Errors
After deployment, check the browser console for any errors related to:
- State mutation warnings
- Undefined/null reference errors
- Array sorting errors

### 4. Verify Reactivity
Ensure that when data loads, the UI updates correctly:
- Master categories appear in the correct order
- Categories appear under their master categories
- Accounts display correctly

## Common Pinia Best Practices Applied

1. **Never mutate state outside of actions** - Use getters for computed values
2. **Always create copies before modifying arrays** - Use `[...array]` before `.sort()`, `.reverse()`, etc.
3. **Add safety checks** - Check array types, use optional chaining
4. **Handle errors in async operations** - Always catch errors in async actions
5. **Return safe defaults** - Return empty arrays or null instead of undefined

## Files Modified
1. `src/stores/budgetStore.ts` - Fixed state mutation and added safety checks
2. `src/stores/operationStore.ts` - Fixed async handling and added safety checks

## Next Steps
If issues persist after these fixes:

1. **Check for other state mutations** - Search for `.sort()`, `.reverse()`, `.push()`, `.pop()`, etc. in other stores
2. **Verify API responses** - Ensure the backend is returning valid data structures
3. **Check template bindings** - Ensure templates handle null/undefined values gracefully
4. **Add more logging** - Add console.log statements to track data flow

## Rollback Plan
If these changes cause new issues:
```bash
git checkout -- src/stores/budgetStore.ts src/stores/operationStore.ts
```
