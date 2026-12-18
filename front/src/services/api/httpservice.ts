import type { AxiosInstance, InternalAxiosRequestConfig } from "axios";
import axios from "axios";
import KeyCloakService from "../security/KeycloakService";

const HttpMethods = {
  GET: "GET",
  POST: "POST",
  DELETE: "DELETE",
};

const _axios = axios.create();

const cb = (config: InternalAxiosRequestConfig) => {
  config.headers.Authorization = `Bearer ${KeyCloakService.GetAccesToken()}`;
  return config;
};

let tokenRefreshPromise: Promise<boolean> | null = null;

const configureAxiosKeycloak = (): void => {
  _axios.interceptors.request.use(
    async (config: InternalAxiosRequestConfig): Promise<InternalAxiosRequestConfig> => {
      let _config = config;
      if (KeyCloakService.IsLoggedIn()) {
        const token = KeyCloakService.GetAccesToken();
        if (token) {
          try {
            const tokenPayload = JSON.parse(atob(token.split('.')[1]));
            const expiresAt = tokenPayload.exp * 1000; // Convert to milliseconds
            const now = Date.now();
            const buffer = 5000; // 5 seconds buffer
            
            if (expiresAt - now < buffer) {
              // Token is about to expire, refresh it
              // Use a singleton promise to avoid multiple concurrent refreshes
              if (!tokenRefreshPromise) {
                console.log('HttpService - Token expiring soon, refreshing...');
                tokenRefreshPromise = new Promise((resolve) => {
                  KeyCloakService.UpdateToken((refreshed) => {
                    console.log('HttpService - Token refresh completed, refreshed:', refreshed);
                    tokenRefreshPromise = null;
                    resolve(refreshed);
                  });
                }).catch((e) => {
                  console.error('HttpService - Token refresh failed:', e);
                  tokenRefreshPromise = null;
                  // Even if refresh failed, resolve to allow the request to proceed
                  // The backend will reject with 401 if token is invalid
                  return false;
                });
              }
              await tokenRefreshPromise;
            }
          } catch (e) {
            console.error('HttpService - Error parsing token:', e);
            // If token is invalid, try to refresh it
            if (!tokenRefreshPromise) {
              console.log('HttpService - Token invalid, attempting refresh...');
              tokenRefreshPromise = new Promise((resolve) => {
                KeyCloakService.UpdateToken((refreshed) => {
                  console.log('HttpService - Token refresh completed, refreshed:', refreshed);
                  tokenRefreshPromise = null;
                  resolve(refreshed);
                });
              }).catch((e) => {
                console.error('HttpService - Token refresh failed:', e);
                tokenRefreshPromise = null;
                return false;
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
};

const getAxiosClient = (): AxiosInstance => _axios;

// Add response interceptor to handle 401 errors
const configureResponseInterceptor = (): void => {
  _axios.interceptors.response.use(
    (response) => response,
    (error) => {
      if (error.response && error.response.status === 401) {
        console.log('HttpService - Received 401, token might be expired or invalid');
        // Clear the token refresh promise to allow retry
        tokenRefreshPromise = null;
        
        // Check if we should redirect to login
        if (KeyCloakService.IsLoggedIn()) {
          console.log('HttpService - User was logged in, attempting to refresh token...');
          // Try to refresh token once more
          return KeyCloakService.UpdateToken()
            .then(() => {
              // Retry the original request
              return _axios(error.config);
            })
            .catch(() => {
              // If refresh fails, redirect to login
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

// Configure both interceptors
const configureInterceptors = (): void => {
  configureAxiosKeycloak();
  configureResponseInterceptor();
};

const HttpService = {
  HttpMethods,
  configureAxiosKeycloak,
  configureInterceptors,
  getAxiosClient,
};

export const globalAxios = HttpService.getAxiosClient()
export default HttpService;
