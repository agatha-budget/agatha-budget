# Fix Summary: Production Timeout Issue

## Problem Identified
Two API requests were hanging indefinitely in production:
1. `GET https://alphapi.agatha-budget.fr/budget/amount?budget_id=...&month=202612`
2. `GET https://alphapi.agatha-budget.fr/budget/data?budget_id=...&start_month=202612&end_month=202612`

These requests were initiated by the `BudgetCmpt` component but had **no timeout protection** and **no error handling**, causing the entire app to appear blank.

## Root Cause
In `BudgetCmpt.vue`, the `getBudgetData()` method was making two API calls using fire-and-forget promises:

```typescript
async getBudgetData () {
  if (this.budget) {
    BudgetDataService.getBudgetDataForMonth(this.budget, this.budgetMonth).then(
      (categoryDataList) => {
        this.categoryDataList = categoryDataList
        this.initFormerAllocation()
      }
    )
    BudgetDataService.getBudgetAmount(this.budget, this.budgetMonth).then(
      (amount) => {
        this.amountInBudget = amount
      }
    )
  }
}
```

**Issues:**
1. No `await` - calls were not waited for
2. No error handling - failures were silently ignored
3. No timeout - requests could hang forever
4. No user feedback - users saw a blank/loading screen

## Changes Made

### 1. BudgetCmpt.vue
**File:** `src/components/BudgetCmpt.vue`

**Changes:**
- Replaced fire-and-forget promises with `Promise.all()` to wait for both calls
- Added 10-second timeout to each API call using a new `withTimeout()` helper method
- Added try/catch block to handle errors gracefully
- Added user-friendly error message via `alert()`

**Before:**
```typescript
async getBudgetData () {
  if (this.budget) {
    BudgetDataService.getBudgetDataForMonth(this.budget, this.budgetMonth).then(...)
    BudgetDataService.getBudgetAmount(this.budget, this.budgetMonth).then(...)
  }
}
```

**After:**
```typescript
async getBudgetData () {
  if (this.budget) {
    try {
      const [categoryDataList, amount] = await Promise.all([
        this.withTimeout(BudgetDataService.getBudgetDataForMonth(this.budget, this.budgetMonth), 10000, 'getBudgetDataForMonth'),
        this.withTimeout(BudgetDataService.getBudgetAmount(this.budget, this.budgetMonth), 10000, 'getBudgetAmount')
      ])
      this.categoryDataList = categoryDataList
      this.amountInBudget = amount
      this.initFormerAllocation()
    } catch (error) {
      console.error('BudgetCmpt - Failed to load budget data:', error)
      alert('Échec du chargement des données budgétaires. Veuillez rafraîchir la page.')
    }
  }
}

// New helper method
withTimeout<T>(promise: Promise<T>, ms: number, operationName: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error(`Timeout after ${ms}ms for ${operationName}`))
    }, ms)
    promise
      .then((result) => {
        clearTimeout(timeoutId)
        resolve(result)
      })
      .catch((error) => {
        clearTimeout(timeoutId)
        reject(error)
      })
  })
}
```

### 2. BudgetDataService.ts
**File:** `src/services/BudgetDataService.ts`

**Changes:**
- Converted promise chains to async/await for better error handling
- Added try/catch blocks to properly log and propagate errors
- Improved error logging with context

**Before:**
```typescript
public static async getBudgetDataForMonth(...) {
  return budgetDataApi
    .findBudgetData(budget.id, month, month)
    .then((r: AxiosResponse) => {
      return r.data[month]
    })
    .catch((e: AxiosError) => {
      redirectOnApiError(e)
    })
}
```

**After:**
```typescript
public static async getBudgetDataForMonth(...) {
  if (budget.id == null) {
    return {}
  }
  try {
    const r = await budgetDataApi.findBudgetData(budget.id, month, month)
    return r.data[month]
  } catch (e) {
    console.error('BudgetDataService - Failed to get budget data for month:', e)
    if (e instanceof AxiosError) {
      redirectOnApiError(e)
    }
    throw e
  }
}
```

### 3. Home.vue
**File:** `src/views/Home.vue`

**Changes:**
- Fixed duplicate `data()` function definition
- Merged both data properties into a single `data()` function

**Before:**
```typescript
data() {
  return {
    loadingTimeout: null as ReturnType<typeof setTimeout> | null
  }
}
// ... later in the file ...
data () {
  return {
    currentMonth: Time.getCurrentMonth()
  }
}
```

**After:**
```typescript
data() {
  return {
    currentMonth: Time.getCurrentMonth(),
    loadingTimeout: null as ReturnType<typeof setTimeout> | null
  }
}
```

## Additional Context

### Previous Fixes (from earlier)
These changes build upon previous fixes that added timeout protection to:
1. Keycloak initialization (15s timeout)
2. Token refresh operations (10s timeout in KeycloakService, 15s in HttpService)
3. All axios requests (30s timeout)
4. HomeView loading (30s timeout)
5. Global Vue error handler

### Why This Fixes the Issue
The hanging requests were specifically from `BudgetCmpt` which is rendered on the Home page. When these requests hung:
1. The component's data (`categoryDataList` and `amountInBudget`) were never populated
2. The computed properties that depend on these (`totalAllocated`, `totalSpent`, `totalAvailable`, etc.) remained empty
3. The template rendered but with no data, appearing blank
4. No error was shown to the user

With the new changes:
1. Both API calls have a 10-second timeout
2. If either call fails or times out, the error is caught and logged
3. A user-friendly error message is displayed
4. The app doesn't hang indefinitely

## Testing Recommendations

### 1. Test in Production
Deploy these changes and verify:
- The blank screen issue is resolved
- Either the data loads successfully, or an error message appears
- The error message is user-friendly

### 2. Simulate Timeout
To test the timeout handling locally:
```javascript
// In browser console, override the API to simulate timeout
window.BudgetDataService.getBudgetDataForMonth = async () => {
  await new Promise(resolve => setTimeout(resolve, 15000)) // 15s delay
  throw new Error('Simulated timeout')
}
```

### 3. Check Network Tab
Verify that:
- Both `/budget/amount` and `/budget/data` requests complete within 10 seconds
- If they timeout, the error is properly caught and displayed

### 4. Server-Side Investigation
Since the requests were hanging, investigate the server (`alphapi.agatha-budget.fr`):
- Check server logs for these specific endpoints
- Verify the endpoints are responding correctly
- Check for database timeouts or slow queries
- Verify CORS headers are properly configured

## Next Steps if Issue Persists

If the requests are still timing out after these client-side fixes:

1. **Check Server Logs** - Look for errors on `alphapi.agatha-budget.fr`
2. **Test API Endpoints Directly** - Use curl or Postman to call the endpoints
3. **Database Performance** - Check for slow queries on the budget data
4. **Network Issues** - Verify network connectivity between frontend and API
5. **CORS Configuration** - Ensure CORS is properly configured on the API server
6. **Load Testing** - The server might be under heavy load

## Files Modified
1. `src/components/BudgetCmpt.vue` - Added timeout and error handling
2. `src/services/BudgetDataService.ts` - Improved error handling
3. `src/views/Home.vue` - Fixed duplicate data function
