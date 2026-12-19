# Deployment Checklist

## Changes to Deploy

### Already Committed (afbe784f)
✅ These changes are already in the repository and will be deployed:
- `src/components/BudgetCmpt.vue` - Timeout and error handling for API calls
- `src/services/BudgetDataService.ts` - Improved error handling
- `src/views/Home.vue` - Fixed duplicate data function
- `src/services/security/KeycloakService.ts` - Timeout protection for Keycloak
- `src/services/api/httpservice.ts` - Timeout protection for axios
- `src/main.ts` - Global error handler
- `src/services/PersonService.ts` - Improved error handling

### To Be Committed and Deployed
⚠️ These changes are in your working directory and need to be committed:
- `src/stores/budgetStore.ts` - Fixed state mutation issues
- `src/stores/operationStore.ts` - Fixed async handling issues

## Pre-Deployment Steps

### 1. Commit the Store Changes
```bash
cd /home/erica/_Agatha/code/app/front
git add src/stores/budgetStore.ts src/stores/operationStore.ts
git commit -m "Fix state mutation and reactivity issues in stores"
```

### 2. Verify All Changes
```bash
git status  # Should show no uncommitted changes
git log --oneline -2  # Should show both commits
```

### 3. Test Locally
```bash
npm run dev
```
- Open `http://localhost:5173` (or your dev server URL)
- Test all functionality
- Check browser console for errors
- Test with slow network (Chrome DevTools > Network > Throttling)

## Deployment Steps

### 1. Build for Production
```bash
npm run build
```

### 2. Deploy to alpha.agatha-budget.fr
Use your normal deployment process:
- Copy built files to server
- Restart services if needed
- Clear cache if needed

## Post-Deployment Verification

### 1. Basic Functionality
- [ ] Open `https://alpha.agatha-budget.fr/`
- [ ] Verify the page loads (not blank)
- [ ] Verify data appears (budget, categories, accounts)

### 2. Error Handling
- [ ] If API fails, verify error message appears
- [ ] If timeout occurs, verify timeout message appears
- [ ] Check that app doesn't hang indefinitely

### 3. Console Checks
- [ ] Open browser console (F12)
- [ ] Check for any errors (red messages)
- [ ] Check for any warnings (yellow messages)
- [ ] Look for our debug messages:
  - `BudgetCmpt - Failed to load budget data:`
  - `budgetStore - masterCategories is not an array:`
  - `operationStore - Failed to retrieve operations:`

### 4. Network Tab Checks
- [ ] Open Network tab (F12 > Network)
- [ ] Refresh the page
- [ ] Verify all API requests complete (no pending requests)
- [ ] Check for failed requests (red status codes)
- [ ] Verify timeout behavior (requests should fail after ~10-30s, not hang forever)

### 5. Specific Feature Tests
- [ ] Test month navigation (previous/next month buttons)
- [ ] Test account switching
- [ ] Test category editing
- [ ] Test master category creation
- [ ] Test archive show/hide

## Expected Behavior After Deployment

### Success Case
1. User opens `https://alpha.agatha-budget.fr/`
2. Keycloak authenticates the user
3. App loads and displays:
   - Budget data for current month
   - Master categories (sorted alphabetically)
   - Categories under each master category
   - Accounts in the sidebar
   - Navigation menu
4. User can interact with all features normally

### Error Cases
1. **API Timeout**
   - After 10 seconds: User sees "Échec du chargement des données budgétaires. Veuillez rafraîchir la page."
   - Console shows: `Timeout after 10000ms for getBudgetDataForMonth`

2. **API Error**
   - User sees appropriate error message
   - Console shows detailed error
   - User can refresh the page

3. **Authentication Error**
   - User is redirected to login
   - Console shows Keycloak error

4. **Overall Loading Timeout**
   - After 30 seconds: User sees "Le chargement prend trop de temps. Veuillez rafraîchir la page."
   - Console shows: `HomeView - Loading timed out after 30 seconds`

## Troubleshooting

### If You See a Blank Screen
1. **Check Console** for errors
2. **Check Network Tab** for pending requests
3. **Check Server Logs** on `alphapi.agatha-budget.fr`
4. **Test API Endpoints** directly:
   ```bash
   curl -H "Authorization: Bearer YOUR_TOKEN" \
     "https://alphapi.agatha-budget.fr/budget/amount?budget_id=32b1f39c-4549-4de9-ae1f-1422b13ba63d&month=202612"
   ```

### If You See Errors in Console
1. **"masterCategories is not an array"**
   - This should not happen with our fixes
   - If it does, check the budgetStore initialization

2. **"Cannot read property 'name' of undefined"**
   - This should not happen with our optional chaining fixes
   - If it does, check the data structure returned from API

3. **"Timeout after Xms for Y"**
   - This is expected behavior for slow APIs
   - Investigate why the API is slow

### If API Requests Are Still Hanging
1. **Check Server-Side**
   - Is the API server running?
   - Are the database queries slow?
   - Are there network issues between frontend and API?

2. **Check CORS Configuration**
   - Ensure `alphapi.agatha-budget.fr` has proper CORS headers
   - Check for preflight (OPTIONS) request failures

3. **Check Authentication**
   - Verify the Bearer token is valid
   - Check Keycloak token expiration

## Rollback Plan

If the deployment causes issues:

### Quick Rollback
```bash
# Revert the last commit
git revert HEAD

# Rebuild and redeploy
npm run build
# Deploy as usual
```

### Partial Rollback
If only some changes are problematic:
```bash
# Revert specific commit
git revert afbe784f

# Or checkout specific files from previous commit
git checkout afbe784f^ -- src/components/BudgetCmpt.vue
```

## Monitoring After Deployment

### Short-Term (First 24 Hours)
- Monitor error rates
- Check user reports
- Watch server logs for new errors

### Long-Term
- Set up error tracking (Sentry, etc.)
- Monitor API response times
- Track user sessions and drop-offs

## Success Criteria

✅ **Minimum Viable Fix**
- App loads without blank screen
- Either data appears or error message is shown
- No JavaScript errors in console

✅ **Good Fix**
- All features work correctly
- Error messages are user-friendly
- App handles edge cases gracefully

✅ **Excellent Fix**
- App is faster and more reliable
- Users report no issues
- Error tracking shows no new errors

## Contact Information

If you need help with deployment or encounter issues:
- Check this documentation first
- Review the error messages in console
- Check server logs
- Test API endpoints directly

## Files Summary

### Committed Changes (afbe784f)
- 7 files modified
- ~478 lines added, ~30 lines removed
- Focus: Timeout protection and error handling

### Uncommitted Changes (to be committed)
- 2 files modified
- ~59 lines added, ~22 lines removed
- Focus: State mutation fixes and safety checks

### Total Impact
- 9 files modified
- ~537 lines added, ~52 lines removed
- Comprehensive fix for production issues
