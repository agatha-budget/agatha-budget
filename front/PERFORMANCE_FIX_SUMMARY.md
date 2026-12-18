# Performance Fix Summary - Agatha Budget

## Problem
The deployed version at https://alpha.agatha-budget.fr/ was experiencing severe lag that blocked the page, while the local development version at http://localhost:5173 worked fine.

## Root Causes Identified

### 1. **CRITICAL: Axios Interceptor Token Refresh Storm** ⚠️
**File:** `src/services/api/httpservice.ts`

**Issue:** The axios interceptor was calling `KeyCloakService.UpdateToken(undefined)` on **every single HTTP request**. This triggered:
- An asynchronous `keycloakInstance.updateToken(5)` call for each request
- Multiple concurrent token refresh operations
- A cascading effect that blocked the UI thread
- Severe performance degradation, especially with multiple API calls

**Before:**
```typescript
_axios.interceptors.request.use(
  (config: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
    let _config = config
    if (KeyCloakService.IsLoggedIn()) {
      KeyCloakService.UpdateToken(undefined);  // ❌ Called on EVERY request
      _config = cb(config);
    }
    return _config;
  }
);
```

**After:**
```typescript
let tokenRefreshPromise: Promise<boolean> | null = null;

_axios.interceptors.request.use(
  async (config: InternalAxiosRequestConfig): Promise<InternalAxiosRequestConfig> => {
    let _config = config;
    if (KeyCloakService.IsLoggedIn()) {
      const token = KeyCloakService.GetAccesToken();
      if (token) {
        try {
          const tokenPayload = JSON.parse(atob(token.split('.')[1]));
          const expiresAt = tokenPayload.exp * 1000;
          const now = Date.now();
          const buffer = 5000; // 5 seconds buffer
          
          // Only refresh if token is about to expire
          if (expiresAt - now < buffer) {
            // Use singleton promise to prevent concurrent refreshes
            if (!tokenRefreshPromise) {
              tokenRefreshPromise = new Promise((resolve) => {
                KeyCloakService.UpdateToken((refreshed) => {
                  tokenRefreshPromise = null;
                  resolve(refreshed);
                });
              });
            }
            await tokenRefreshPromise;
          }
        } catch (e) {
          console.error('Error parsing token:', e);
          // If token is invalid, try to refresh it
          if (!tokenRefreshPromise) {
            tokenRefreshPromise = new Promise((resolve) => {
              KeyCloakService.UpdateToken((refreshed) => {
                tokenRefreshPromise = null;
                resolve(refreshed);
              });
            });
          }
          await tokenRefreshPromise;
        }
      }
      _config = cb(config);
    }
    return _config;
  }
);
```

**Improvements:**
- ✅ Token only refreshed when actually expiring (within 5 seconds)
- ✅ Singleton promise prevents concurrent refresh operations
- ✅ Error handling for malformed tokens
- ✅ Async/await properly implemented

### 2. **Bootstrap JS Bundle Blocking Main Thread** ⚠️
**File:** `src/main.ts`

**Issue:** The `import 'bootstrap'` statement was synchronously importing the entire Bootstrap JavaScript bundle, which:
- Blocked the main thread during initialization
- Added unnecessary weight since only Bootstrap CSS is used
- Delayed app rendering

**Before:**
```typescript
import 'bootstrap'
```

**After:**
```typescript
// Removed the import entirely since only CSS is used
// CSS is already imported in App.vue via @import
```

**Note:** Bootstrap CSS is still properly imported in `App.vue` via the `<style>` tag.

## Additional Recommendations

### 3. **Large OpenAPI Client File**
**File:** `src/services/api/openApi/api.ts` (176KB, 4290 lines)

This is the auto-generated OpenAPI client. Consider:
- Using dynamic imports for API modules that are not always needed
- Lazy-loading API clients for specific features
- Example: `const api = await import('@/services/api/openApi/api')`

### 4. **Keycloak Initialization**
The Keycloak initialization in `main.ts` uses `onLoad: "check-sso"` which is appropriate. However, ensure that:
- The `/keycloak.json` file is properly configured on the server
- CORS headers are correctly set for the Keycloak endpoint
- The `silentCheckSsoRedirectUri` is correctly configured

### 5. **Build Optimization**
Consider adding these to your `vite.config.ts`:
```typescript
// Add to defineConfig
export default defineConfig({
  build: {
    // Enable minification
    minify: true,
    // Use terser for better minification
    // (already enabled by default in Vite)
    
    // Enable chunk splitting
    rollupOptions: {
      output: {
        manualChunks: {
          // Split large dependencies
          bootstrap: ['bootstrap'],
          keycloak: ['keycloak-js'],
          axios: ['axios'],
        }
      }
    }
  }
})
```

## Testing the Fix

1. **Local Testing:**
   ```bash
   npm run dev
   ```
   Verify that the app loads quickly and API calls don't cause lag.

2. **Production Build:**
   ```bash
   npm run build
   npm run preview
   ```
   Test the production build locally.

3. **Deploy and Verify:**
   Deploy to https://alpha.agatha-budget.fr/ and verify:
   - Page loads without blocking
   - API calls are responsive
   - Token refresh happens only when needed

## Expected Results

After applying these fixes:
- ✅ No more UI blocking/lag on the deployed version
- ✅ Token refresh happens only when the token is about to expire
- ✅ No concurrent token refresh operations
- ✅ Faster initial page load (Bootstrap JS no longer blocking)
- ✅ Better error handling for token parsing

## Files Modified

1. `src/services/api/httpservice.ts` - Fixed axios interceptor
2. `src/main.ts` - Removed synchronous Bootstrap JS import

## Monitoring

Add these logs to monitor token refresh behavior:
```typescript
// In httpservice.ts
console.log('Token expires in:', expiresAt - now, 'ms');
console.log('Token refresh triggered');
```

This will help verify that token refresh only happens when expected.
