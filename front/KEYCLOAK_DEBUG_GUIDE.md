# Keycloak Authentication Debug Guide

## Current Issue
After deploying the performance fixes, you're seeing a "non authenticated" alert on https://alpha.agatha-budget.fr/ but not locally.

## Root Cause Analysis

The "non authenticated" alert comes from `KeycloakService.ts` when `keycloakInstance.init()` returns `authenticated: false`.

This typically happens when:
1. The user doesn't have an active Keycloak session
2. The Keycloak session cookie is not being sent/received properly
3. CORS configuration is blocking the silent check SSO request
4. The redirect URI doesn't match Keycloak's configuration

## Debugging Steps

### 1. Check Browser Console
With the added logging, open the browser console (F12) on https://alpha.agatha-budget.fr/ and look for:

```
Keycloak init - current URL: https://alpha.agatha-budget.fr/
Keycloak init - silentCheckSsoRedirectUri: https://alpha.agatha-budget.fr/
Keycloak init - authenticated: false
Keycloak - User NOT authenticated
```

If you see `authenticated: false`, this confirms the issue.

### 2. Check Network Tab
In the browser's Network tab, look for requests to:
- `https://user.agatha-budget.fr/realms/agatha/.well-known/openid-configuration`
- `https://user.agatha-budget.fr/realms/agatha/protocol/openid-connect/auth`
- `https://user.agatha-budget.fr/realms/agatha/protocol/openid-connect/userinfo`

Check if these requests:
- Are being made
- Have the correct CORS headers
- Include the session cookie

### 3. Check Cookie Settings
Keycloak uses cookies to maintain sessions. Check:

**Cookie Domain:**
- The Keycloak realm should be configured to allow cookies for `.agatha-budget.fr` (not just `user.agatha-budget.fr`)
- This allows subdomains like `alpha.agatha-budget.fr` to access the cookies

**SameSite Attribute:**
- If cookies have `SameSite=Lax` or `SameSite=Strict`, they won't be sent on cross-site requests
- For cross-subdomain authentication, cookies should have `SameSite=None; Secure`

**Secure Attribute:**
- If the site uses HTTPS (which it should), cookies must have the `Secure` attribute

### 4. Check CORS Configuration
The Keycloak server at `https://user.agatha-budget.fr` must be configured to:
- Allow requests from `https://alpha.agatha-budget.fr`
- Include the `Access-Control-Allow-Origin` header
- Allow credentials (cookies)

Check the Keycloak realm settings for CORS configuration.

### 5. Check Keycloak Client Configuration
In the Keycloak admin console, check the client configuration for `agatha-front`:

**Valid Redirect URIs:**
- Should include: `https://alpha.agatha-budget.fr/*`
- Should include: `https://alpha.agatha-budget.fr`

**Web Origins:**
- Should include: `https://alpha.agatha-budget.fr`

**Access Type:**
- Should be `public` (since `public-client: true` in keycloak.json)

## Common Solutions

### Solution 1: Update Keycloak Realm CORS Settings
In the Keycloak admin console:
1. Go to your realm (agatha)
2. Go to "Realm Settings" > "Security Defenses"
3. Add `https://alpha.agatha-budget.fr` to the CORS allowed origins

### Solution 2: Update Client Valid Redirect URIs
In the Keycloak admin console:
1. Go to "Clients" > "agatha-front"
2. Add `https://alpha.agatha-budget.fr/*` to "Valid Redirect URIs"
3. Add `https://alpha.agatha-budget.fr` to "Web Origins"

### Solution 3: Check Cookie Configuration
In the Keycloak admin console:
1. Go to "Realm Settings" > "Sessions"
2. Check the "Cookie" settings
3. Ensure cookies are configured for the correct domain

### Solution 4: Test with Different onLoad Behavior
Try changing the `onLoad` parameter in `KeycloakService.ts`:

```typescript
// Instead of:
.init({ onLoad: "check-sso", silentCheckSsoRedirectUri: ... })

// Try:
.init({ onLoad: "login-required", silentCheckSsoRedirectUri: ... })
```

This will force a login redirect instead of silently checking.

## Code Changes Made

### 1. src/main.ts
Moved `HttpService.configureAxiosKeycloak()` inside `renderApp()` and before `.mount()`:

```typescript
const renderApp = () => {
  // Configure axios interceptor BEFORE mounting the app
  HttpService.configureAxiosKeycloak();
  
  createApp(App)
  .use(createPinia())
  .use(router)
  .use(i18n)
  .mount("#app");
};
```

This ensures the interceptor is configured after authentication succeeds but before the app makes any API calls.

### 2. src/services/security/KeycloakService.ts
Added debugging logs:

```typescript
console.log('Keycloak init - current URL:', window.location.href);
console.log('Keycloak init - silentCheckSsoRedirectUri:', window.location.origin + window.location.pathname);
console.log('Keycloak init - authenticated:', authenticated);
```

This helps identify why authentication is failing.

## Next Steps

1. **Deploy the current changes** (main.ts and KeycloakService.ts)
2. **Open browser console** on https://alpha.agatha-budget.fr/
3. **Check the logs** to see if authentication succeeds or fails
4. **Check the network tab** for CORS or cookie issues
5. **Update Keycloak configuration** based on the findings

## Expected Behavior After Fix

After fixing the Keycloak configuration:
- The "non authenticated" alert should not appear
- The app should load normally
- API calls should work without lag (thanks to the interceptor fix)
