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
  console.log('Keycloak init - silentCheckSsoRedirectUri:', window.location.origin + window.location.pathname);
  
  keycloakInstance
    .init({ onLoad: "check-sso", silentCheckSsoRedirectUri: window.location.origin + window.location.pathname })
    .then(function (authenticated) {
      console.log('Keycloak init - authenticated:', authenticated);
      if (authenticated) {
        console.log('Keycloak - User is authenticated, rendering app');
        onAuthenticatedCallback()
      } else {
        console.log('Keycloak - User NOT authenticated');
        alert('non authenticated')
      }
    })
    .catch((e) => {
      console.error('Keycloak init exception:', e);
      console.error('Keycloak init - full error:', JSON.stringify(e, null, 2));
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

const updateToken = (successCallback?: (refreshed: boolean) => void) =>
  keycloakInstance.updateToken(5).then(successCallback).catch(doLogin);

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
};

export default KeycloakService;