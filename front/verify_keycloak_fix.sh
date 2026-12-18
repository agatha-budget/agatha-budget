#!/bin/bash

# Verification script for Keycloak performance fix

echo "=== Keycloak Performance Fix Verification ==="
echo ""

# Check if required files exist
echo "1. Checking required files..."
files=(
    "src/services/security/KeycloakService.ts"
    "src/services/api/httpservice.ts"
    "src/main.ts"
    "public/silent-check-sso.html"
)

all_files_exist=true
for file in "${files[@]}"; do
    if [ -f "$file" ]; then
        echo "   ✓ $file exists"
    else
        echo "   ✗ $file missing"
        all_files_exist=false
    fi
done

if [ "$all_files_exist" = false ]; then
    echo "   ERROR: Some required files are missing"
    exit 1
fi

echo ""
echo "2. Checking KeycloakService.ts for fixes..."

# Check for fixed silentCheckSsoRedirectUri
if grep -q "silentCheckSsoRedirectUri = window.location.origin + '/silent-check-sso.html'" src/services/security/KeycloakService.ts; then
    echo "   ✓ Fixed silentCheckSsoRedirectUri found"
else
    echo "   ✗ Fixed silentCheckSsoRedirectUri not found"
fi

# Check for timeout in updateToken
if grep -q "Token refresh timeout after 10s" src/services/security/KeycloakService.ts; then
    echo "   ✓ Token refresh timeout added"
else
    echo "   ✗ Token refresh timeout not found"
fi

# Check for no automatic redirect on failure
if grep -q "Don't automatically redirect to login on refresh failure" src/services/security/KeycloakService.ts; then
    echo "   ✓ Automatic redirect removed from updateToken"
else
    echo "   ✗ Automatic redirect still present"
fi

# Check for PKCE
if grep -q "pkceMethod: 'S256'" src/services/security/KeycloakService.ts; then
    echo "   ✓ PKCE support added"
else
    echo "   ✗ PKCE support not found"
fi

echo ""
echo "3. Checking httpservice.ts for fixes..."

# Check for response interceptor
if grep -q "configureResponseInterceptor" src/services/api/httpservice.ts; then
    echo "   ✓ Response interceptor added"
else
    echo "   ✗ Response interceptor not found"
fi

# Check for configureInterceptors
if grep -q "configureInterceptors" src/services/api/httpservice.ts; then
    echo "   ✓ configureInterceptors function added"
else
    echo "   ✗ configureInterceptors function not found"
fi

# Check for 401 handling
if grep -q "Received 401" src/services/api/httpservice.ts; then
    echo "   ✓ 401 error handling added"
else
    echo "   ✗ 401 error handling not found"
fi

echo ""
echo "4. Checking main.ts for fixes..."

# Check for configureInterceptors usage
if grep -q "HttpService.configureInterceptors()" src/main.ts; then
    echo "   ✓ Using configureInterceptors in main.ts"
else
    echo "   ✗ Not using configureInterceptors in main.ts"
fi

echo ""
echo "5. Checking silent-check-sso.html..."

# Check for keycloak script
if grep -q "keycloak.js" public/silent-check-sso.html; then
    echo "   ✓ Keycloak script included"
else
    echo "   ✗ Keycloak script not found"
fi

# Check for silent check handling
if grep -q "silent-check-sso" public/silent-check-sso.html; then
    echo "   ✓ Silent check handling present"
else
    echo "   ✗ Silent check handling not found"
fi

echo ""
echo "=== Verification Complete ==="
echo ""
echo "Next steps:"
echo "1. Ensure Keycloak client 'agatha-front' has these settings:"
echo "   - Valid Redirect URIs: https://alpha.agatha-budget.fr/*"
echo "   - Web Origins: https://alpha.agatha-budget.fr"
echo "   - Public client: true"
echo ""
echo "2. Test locally with: npm run dev"
echo ""
echo "3. Deploy to production and test at: https://alpha.agatha-budget.fr"
