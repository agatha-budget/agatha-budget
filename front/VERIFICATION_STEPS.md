# Verification Steps for Production Fix

## Quick Test (After Deployment)

### 1. Check if the blank screen is fixed
- Open `https://alpha.agatha-budget.fr/` in your browser
- **Expected:** Either the app loads with data, OR you see an error message in French
- **If you see a blank screen:** Check browser console (F12) for errors

### 2. Check Browser Console
Open Developer Tools (F12) and check the Console tab:
- Look for messages like:
  - `BudgetCmpt - Failed to load budget data:` (if API calls fail)
  - `Timeout after 10000ms for getBudgetDataForMonth` (if API is too slow)
  - `HomeView - Loading timed out after 30 seconds` (if overall loading is too slow)

### 3. Check Network Tab
In Developer Tools, go to the Network tab and refresh the page:
- Look for the two requests:
  - `budget/amount?budget_id=...&month=202612`
  - `budget/data?budget_id=...&start_month=202612&end_month=202612`
- **Expected:** Both should either:
  - Complete successfully (200 status) within ~10 seconds
  - Fail with an error (4xx or 5xx) and show an alert to the user
  - **NOT** hang indefinitely (pending state)

## Detailed Debugging

### If You See Error Messages

#### Error: "Échec du chargement des données budgétaires"
This means the budget data failed to load. Check:
1. Are the API endpoints working?
   - Try accessing them directly in your browser or with curl:
     ```bash
     curl -H "Authorization: Bearer YOUR_TOKEN" \
       "https://alphapi.agatha-budget.fr/budget/amount?budget_id=32b1f39c-4549-4de9-ae1f-1422b13ba63d&month=202612"
     ```
2. Is the API server responding?
   - Check server logs on `alphapi.agatha-budget.fr`
3. Is there a database issue?
   - Check database connection and query performance

#### Error: "Le chargement prend trop de temps"
This means the overall app loading timed out after 30 seconds. Check:
1. Is Keycloak authentication working?
   - Check if `https://user.agatha-budget.fr` is accessible
2. Are there other slow API calls?
   - Check the Network tab for other pending requests

### If Requests Are Still Hanging

#### Check Server-Side
1. **API Server Logs**
   - Look for errors in the logs for `alphapi.agatha-budget.fr`
   - Check for timeouts or slow database queries

2. **Database Performance**
   - The `/budget/data` endpoint might be running slow queries
   - Check for missing indexes on budget-related tables

3. **Network Connectivity**
   - Verify the frontend can reach the API server
   - Check for firewall rules blocking requests

4. **CORS Configuration**
   - Ensure the API server has proper CORS headers:
     ```
     Access-Control-Allow-Origin: https://alpha.agatha-budget.fr
     Access-Control-Allow-Credentials: true
     Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS
     Access-Control-Allow-Headers: Authorization, Content-Type
     ```

#### Test API Endpoints Directly

Use curl to test the endpoints with a valid token:

```bash
# Get a valid token first (from your browser's localStorage or by authenticating)
TOKEN="eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9..."

# Test budget/amount endpoint
curl -v -H "Authorization: Bearer $TOKEN" \
  "https://alphapi.agatha-budget.fr/budget/amount?budget_id=32b1f39c-4549-4de9-ae1f-1422b13ba63d&month=202612"

# Test budget/data endpoint
curl -v -H "Authorization: Bearer $TOKEN" \
  "https://alphapi.agatha-budget.fr/budget/data?budget_id=32b1f39c-4549-4de9-ae1f-1422b13ba63d&start_month=202612&end_month=202612"
```

**Expected:** Both should return JSON data within a few seconds.

**If they hang:** The issue is server-side (API or database).

**If they return errors:** Check the error message and fix accordingly.

### If Everything Works

✅ The fix is successful! The app should now:
1. Load data successfully, OR
2. Show a user-friendly error message if something fails, OR
3. Show a timeout message if the API is too slow

The blank screen issue should be resolved.

## Monitoring in Production

### Add Error Tracking (Optional)
Consider adding error tracking to monitor issues in production:

```typescript
// In main.ts or a separate error tracking service
import { globalAxios } from '@/services/api/httpservice'

// Track axios errors
globalAxios.interceptors.response.use(
  response => response,
  error => {
    console.error('API Error:', error)
    // Send to error tracking service (Sentry, etc.)
    if (error.config) {
      console.error('Failed request:', {
        url: error.config.url,
        method: error.config.method,
        status: error.response?.status,
        message: error.message
      })
    }
    return Promise.reject(error)
  }
)
```

### Log to Server (Optional)
Add server-side logging for client errors:

```typescript
// In your error handlers, add:
const logErrorToServer = async (error: Error, context: string) => {
  try {
    await globalAxios.post('/api/logs/client-error', {
      error: error.message,
      stack: error.stack,
      context,
      userAgent: navigator.userAgent,
      url: window.location.href,
      timestamp: new Date().toISOString()
    })
  } catch (e) {
    console.error('Failed to log error to server:', e)
  }
}

// Then call it in your catch blocks:
catch (error) {
  console.error('BudgetCmpt - Failed to load budget data:', error)
  await logErrorToServer(error, 'BudgetCmpt.getBudgetData')
  alert('Échec du chargement des données budgétaires. Veuillez rafraîchir la page.')
}
```

## Rollback Plan

If the changes cause new issues:

1. **Revert the changes:**
   ```bash
   git checkout -- src/components/BudgetCmpt.vue src/services/BudgetDataService.ts src/views/Home.vue
   ```

2. **Deploy the reverted code**

3. **Investigate further:**
   - The issue might be server-side (API or database)
   - Check server logs for the hanging requests
   - Test API endpoints directly

## Summary

The fix addresses the immediate client-side issue (hanging requests with no error handling). However, if the API endpoints themselves are slow or failing, you'll need to investigate the server-side as well.

**Client-side fixes (completed):**
- ✅ Added timeout protection to API calls in BudgetCmpt
- ✅ Added error handling for failed API calls
- ✅ Added user-friendly error messages
- ✅ Fixed duplicate data function in HomeView

**Server-side to check:**
- ⚠️ API endpoint performance (`/budget/amount` and `/budget/data`)
- ⚠️ Database query performance
- ⚠️ Server logs for errors
- ⚠️ CORS configuration
