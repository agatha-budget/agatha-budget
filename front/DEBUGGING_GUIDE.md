# Debugging Guide for Production Timeout Issue

## Problem
The application works locally but shows a blank page in production with a timeout error:
```
Script terminated by timeout at:
lt@https://alpha.agatha-budget.fr/assets/index-BNVIsnbX.js:1:10129
```

## Root Cause Analysis
The timeout occurs during the authentication and initialization flow:

1. Keycloak initialization (`KeycloakService.CallLogin`)
2. Token refresh during API calls (`KeycloakService.UpdateToken`)
3. Axios interceptor waiting for token refresh
4. App initialization hanging on API calls

## Changes Made

### 1. KeycloakService.ts
- Added timeout protection to `init()` method (15 seconds)
- Improved error logging in `updateToken()` to identify timeout errors
- Better error handling for token refresh failures

### 2. httpservice.ts
- Added 30-second timeout to all axios requests
- Added timeout protection to token refresh in interceptor (15 seconds)
- Improved error messages when token refresh fails

### 3. PersonService.ts
- Better error handling with try/catch
- Proper error logging
- Ensures errors are propagated correctly

### 4. main.ts
- Added global error handler for Vue app
- Better error logging during app initialization

### 5. Home.vue
- Added 30-second loading timeout
- Better error handling in created hook
- User-friendly error messages

## Additional Debugging Steps

### 1. Check Browser Console
Open the browser console on your production site and look for:
- Keycloak initialization errors
- Token refresh failures
- API call timeouts
- CORS errors

### 2. Verify Keycloak Configuration
Ensure that:
- The Keycloak server (`https://user.agatha-budget.fr`) is accessible from the browser
- The realm (`agatha`) and client (`agatha-front`) are correctly configured
- CORS is properly set up on the Keycloak server
- The `public-client` setting is correct

### 3. Network Tab Analysis
In Chrome DevTools:
1. Open the Network tab
2. Refresh the page
3. Look for:
   - Failed requests to `/keycloak.json`
   - Failed requests to Keycloak auth server
   - Pending requests that never complete
   - 401/403 errors on API calls

### 4. Check for Mixed Content Issues
If your site is HTTPS but making HTTP requests, browsers will block them. Check:
- All API endpoints use HTTPS
- Keycloak server uses HTTPS
- No mixed content warnings in console

### 5. Test Token Refresh Manually
Add this to your console to test token refresh:
```javascript
keycloak.updateToken(5).then(refreshed => console.log('Refreshed:', refreshed)).catch(e => console.error('Error:', e))
```

### 6. Verify Environment Configuration
Check that your production environment has:
- Correct API base URLs
- Correct Keycloak configuration
- No firewall blocking requests
- Proper CORS headers on all API endpoints

### 7. Check for Ad Blockers
Some ad blockers or privacy extensions might block:
- Keycloak authentication flows
- API requests
- Third-party cookies

Try disabling extensions to test.

### 8. Server-Side Logging
Check your server logs for:
- Failed authentication attempts
- Token validation errors
- API request timeouts
- CORS-related errors

## Common Production-Specific Issues

### 1. Third-Party Cookies Blocked
Keycloak uses cookies for authentication. If third-party cookies are blocked:
- Authentication will fail silently
- Token refresh will timeout

**Solution:** Ensure your Keycloak server is on the same domain or configure it properly for cross-domain use.

### 2. CORS Configuration
If CORS is not properly configured:
- API calls will fail
- Keycloak initialization might fail

**Solution:** Verify CORS headers on both your API server and Keycloak server.

### 3. Session Storage Issues
If the browser's session storage is blocked or full:
- Keycloak tokens won't be stored
- Authentication state will be lost

**Solution:** Check for quota exceeded errors in console.

### 4. Clock Skew
If the client's clock is out of sync with the server:
- Tokens might appear expired when they're not
- Token validation will fail

**Solution:** Ensure all servers and client machines have synchronized clocks.

## Monitoring and Alerts

Consider adding these to detect issues in production:

```javascript
// In main.ts or similar
window.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled rejection:', event.reason);
  // Send to error tracking service
});

window.addEventListener('error', (event) => {
  console.error('Unhandled error:', event.error);
  // Send to error tracking service
});
```

## Rollback Plan

If the changes don't resolve the issue:
1. Revert the changes: `git checkout -- .`
2. Test with simpler authentication flow
3. Implement a fallback UI for when authentication fails
4. Add more detailed error messages for users
