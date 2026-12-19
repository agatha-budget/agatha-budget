import Keycloak from "keycloak-js";

const keycloakInstance = new Keycloak('/keycloak.json');

interface CallbackOneParam<T1 = void, T2 = void> {
  (param1: T1): T2;
}
/**
 * Initializes Keycloak instance and calls the provided callback function if successfully authenticated.
 *
 * @param onAuthenticatedCallback
 */
const Login = (onAuthenticatedCallback: CallbackOneParam): void => {
  console.log('Keycloak init - current URL:', window.location.href);
  
  // Use the root URL as silent check-sso redirect URI
  // This is the most reliable approach as it always exists
  const silentCheckSsoRedirectUri = window.location.origin + '/';
  console.log('Keycloak init - silentCheckSsoRedirectUri:', silentCheckSsoRedirectUri);
  
  // Add a timeout to the init promise
  const initWithTimeout = Promise.race([
    keycloakInstance.init({ 
      onLoad: "check-sso", 
      silentCheckSsoRedirectUri: silentCheckSsoRedirectUri,
      pkceMethod: 'S256'
    }),
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Keycloak init timeout after 15s')), 15000);
    })
  ]);
  
  initWithTimeout
    .then(function (authenticated) {
      console.log('Keycloak init - authenticated:', authenticated);
      if (authenticated) {
        console.log('Keycloak - User is authenticated, rendering app');
        onAuthenticatedCallback()
      } else {
        console.log('Keycloak - User NOT authenticated, redirecting to login');
        keycloakInstance.login();
      }
    })
    .catch((e) => {
      console.error('Keycloak init exception:', e);
      console.error('Keycloak init - full error:', JSON.stringify(e, null, 2));
      // If it's a timeout, try to redirect to login
      if (e.message && e.message.includes('timeout')) {
        console.error('Keycloak init timed out, redirecting to login');
      }
      keycloakInstance.login();
    });
};

const UserName = (): string | undefined =>
  keycloakInstance?.tokenParsed?.preferred_username;

const Token = (): string | undefined => keycloakInstance?.token;

const LogOut = () => keycloakInstance.logout();

const UserRoles = (): string[] | undefined => {
  if (keycloakInstance.resourceAccess === undefined) return undefined;
  if (keycloakInstance.resourceAccess["vuejs"] === undefined) return undefined;

  return keycloakInstance.resourceAccess["vuejs"].roles;
};

const updateToken = async (): Promise<boolean> => {
  console.log('Keycloak - Attempting to update token');
  
  // Add timeout to prevent hanging
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('Token refresh timeout after 10s')), 10000);
  });
  
  try {
    const refreshed = await Promise.race([
      keycloakInstance.updateToken(5),
      timeoutPromise
    ]);
    console.log('Keycloak - Token updated successfully, refreshed:', refreshed);
    return refreshed;
  } catch (e) {
    console.error('Keycloak - Token refresh failed:', e);
    // Check if this is a timeout error
    if (e.message && e.message.includes('timeout')) {
      console.error('Keycloak - Token refresh timed out');
    }
    // Don't automatically redirect to login on refresh failure
    // This can cause infinite loops. Instead, just log and fail.
    throw e; // Re-throw the error for the caller to handle
  }
};

/**
 * Checks if the current token is valid and not expired
 * @returns boolean - true if token is valid, false otherwise
 */
const isTokenValid = (): boolean => {
  const token = keycloakInstance.token;
  if (!token) return false;
  
  try {
    const tokenPayload = JSON.parse(atob(token.split('.')[1]));
    const expiresAt = tokenPayload.exp * 1000; // Convert to milliseconds
    const now = Date.now();
    const buffer = 5000; // 5 seconds buffer
    
    return expiresAt - now > buffer;
  } catch (e) {
    console.error('Keycloak - Error checking token validity:', e);
    return false;
  }
};

const doLogin = keycloakInstance.login;

const isLoggedIn = () => !!keycloakInstance.token;

const KeycloakService = {
  CallLogin: Login,
  GetUserName: UserName,
  GetAccesToken: Token,
  CallLogOut: LogOut,
  GetUserRoles: UserRoles,
  UpdateToken: updateToken,
  IsLoggedIn: isLoggedIn,
  IsTokenValid: isTokenValid,
};

export default KeycloakService;