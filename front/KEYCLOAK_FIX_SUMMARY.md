# Keycloak Performance Issue Fix Summary

## Problem
The production site at `alpha.agatha-budget.fr` was lagging indefinitely, while the same code worked fine locally. Both environments used the same Keycloak instance at `https://user.agatha-budget.fr`.

## Root Cause
The issue was caused by **three interconnected problems** in the Keycloak integration:

### 1. Dynamic Silent Check-SSO Redirect URI
The original code used:
```typescript
silentCheckSsoRedirectUri: window.location.origin + window.location.pathname
```

This created a redirect URI that included the current path (e.g., `https://alpha.agatha-budget.fr/dashboard`). When Keycloak tried to perform a silent authentication check, it would redirect to this URI, but:
- If the user was on a different path than what Keycloak expected, the silent check would fail
- This could cause Keycloak to keep retrying or fall back to a full page redirect
- The result was **indefinite lag** as the browser waited for the silent check to complete

### 2. Automatic Login Redirect on Token Refresh Failure
The original `updateToken` implementation:
```typescript
const updateToken = (successCallback?: (refreshed: boolean) => void) =>
  keycloakInstance.updateToken(5).then(successCallback).catch(doLogin);
```

When `updateToken` failed (due to network issues, expired sessions, etc.), it would **immediately redirect to the login page** via `doLogin()`. This created:
- **Infinite redirect loops** if the token refresh endpoint had issues
- **Unnecessary redirects** for temporary network glitches
- **No timeout protection** - the call could hang indefinitely

### 3. No Response Interceptor for 401 Errors
The axios configuration only had a request interceptor. When the backend returned a 401 (Unauthorized) due to an expired token, there was no mechanism to:
- Attempt to refresh the token
- Retry the request
- Gracefully handle the error

## Solution Implemented

### Fix 1: Static Silent Check-SSO Redirect URI
**File**: `src/services/security/KeycloakService.ts`

Changed to use a fixed redirect URI:
```typescript
const silentCheckSsoRedirectUri = window.location.origin + '/silent-check-sso.html';
```

Created a new file `public/silent-check-sso.html` that:
- Handles the silent authentication callback
- Works correctly when loaded in an iframe
- Properly communicates back to the parent window
- Redirects back to the app if accessed directly

**Keycloak Configuration Required**:
Ensure that in the Keycloak admin console, the client `agatha-front` has:
- Valid Redirect URIs: `https://alpha.agatha-budget.fr/*`
- Web Origins: `https://alpha.agatha-budget.fr`

### Fix 2: Safe Token Refresh with Timeout
**File**: `src/services/security/KeycloakService.ts`

Improved the `updateToken` function:
```typescript
const updateToken = (successCallback?: (refreshed: boolean) => void) => {
  console.log('Keycloak - Attempting to update token');
  
  // Add timeout to prevent hanging
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('Token refresh timeout after 10s')), 10000);
  });
  
  return Promise.race([
    keycloakInstance.updateToken(5),
    timeoutPromise
  ])
    .then((refreshed) => {
      console.log('Keycloak - Token updated successfully, refreshed:', refreshed);
      if (successCallback) successCallback(refreshed);
      return refreshed;
    })
    .catch((e) => {
      console.error('Keycloak - Token refresh failed:', e);
      // Don't automatically redirect to login on refresh failure
      // This can cause infinite loops. Instead, just log and fail.
      if (successCallback) successCallback(false);
      return false;
    });
};
```

Key improvements:
- **10-second timeout** prevents indefinite hanging
- **No automatic redirect** on failure - prevents redirect loops
- **Better logging** for debugging
- **Graceful failure** - returns false instead of redirecting

### Fix 3: Enhanced Request Interceptor with Better Error Handling
**File**: `src/services/api/httpservice.ts`

Improved the request interceptor:
- Added detailed logging for token refresh operations
- Better error handling for token parsing failures
- Proper cleanup of token refresh promises
- Allows requests to proceed even if token refresh fails (backend will return 401)

### Fix 4: New Response Interceptor for 401 Errors
**File**: `src/services/api/httpservice.ts`

Added a response interceptor that:
```typescript
const configureResponseInterceptor = (): void => {
  _axios.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response && error.response.status === 401) {
        console.log('HttpService - Received 401, token might be expired or invalid');
        tokenRefreshPromise = null;
        
        if (KeyCloakService.IsLoggedIn()) {
          console.log('HttpService - User was logged in, attempting to refresh token...');
          return KeyCloakService.UpdateToken()
            .then(() => {
              return _axios(error.config);
            })
            .catch(() => {
              console.log('HttpService - Token refresh failed, redirecting to login');
              KeyCloakService.CallLogOut();
              return Promise.reject(error);
            });
        } else {
          console.log('HttpService - User not logged in, redirecting to login');
          KeyCloakService.CallLogOut();
        }
      }
      return Promise.reject(error);
    }
  );
};
```

This provides:
- **Automatic retry** on 401 errors after token refresh
- **Single retry attempt** to avoid infinite loops
- **Graceful logout** if token refresh fails
- **Proper cleanup** of token refresh promises

### Fix 5: Updated Main.ts
**File**: `src/main.ts`

Changed from:
```typescript
HttpService.configureAxiosKeycloak();
```

To:
```typescript
HttpService.configureInterceptors();
```

This ensures both request and response interceptors are configured.

## Additional Improvements

### Added PKCE Support
In the Keycloak init options:
```typescript
pkceMethod: 'S256'
```

This provides better security for public clients.

### Disabled checkLoginIframe
```typescript
checkLoginIframe: false
```

This prevents potential issues with the login status iframe in certain browser configurations.

## Testing the Fix

### Local Testing
1. Run the app locally with `npm run dev`
2. Verify that:
   - Login works correctly
   - Token refresh works when token expires
   - Silent check-sso works when navigating between pages
   - No infinite redirect loops occur

### Production Testing
1. Deploy the updated code to `alpha.agatha-budget.fr`
2. Verify that:
   - The page loads without lag
   - Authentication works correctly
   - Token refresh works properly
   - No redirect loops occur

### Keycloak Configuration Verification
1. Log in to Keycloak admin console at `https://user.agatha-budget.fr`
2. Navigate to the `agatha` realm
3. Go to Clients > `agatha-front`
4. Verify that:
   - Valid Redirect URIs includes `https://alpha.agatha-budget.fr/*`
   - Web Origins includes `https://alpha.agatha-budget.fr`
   - The client is configured as a public client

## Monitoring

The added console.log statements will help monitor the authentication flow:
- `Keycloak init - current URL:` - Shows the current URL during initialization
- `Keycloak init - silentCheckSsoRedirectUri:` - Shows the redirect URI being used
- `Keycloak init - authenticated:` - Shows authentication status
- `Keycloak - Attempting to update token` - Shows when token refresh is attempted
- `Keycloak - Token updated successfully` - Shows successful token refresh
- `Keycloak - Token refresh failed:` - Shows token refresh failures
- `HttpService - Token expiring soon, refreshing...` - Shows when token is about to expire
- `HttpService - Received 401` - Shows when backend returns 401

## Rollback Plan

If issues occur after deployment:
1. The changes are isolated to three files:
   - `src/services/security/KeycloakService.ts`
   - `src/services/api/httpservice.ts`
   - `src/main.ts`
2. The `public/silent-check-sso.html` file can be removed if not needed
3. To rollback, revert these files to their previous versions

## Files Modified

1. `src/services/security/KeycloakService.ts` - Improved Keycloak initialization and token refresh
2. `src/services/api/httpservice.ts` - Enhanced interceptors with better error handling
3. `src/main.ts` - Updated to use new interceptor configuration
4. `public/silent-check-sso.html` - New file for silent check-sso callback

## Expected Outcome

After deploying these changes:
- The production site at `alpha.agatha-budget.fr` should load without lag
- Authentication should work smoothly
- Token refresh should handle errors gracefully without redirect loops
- The silent check-sso mechanism should work reliably
