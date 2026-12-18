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
      if (!KeyCloakService.IsLoggedIn()) {
        console.log('HttpService - User not logged in, redirecting to login');
        KeyCloakService.CallLogOut();
        return Promise.reject(new Error('Not authenticated'));
      }

      const token = KeyCloakService.GetAccesToken();
      if (!token) {
        console.log('HttpService - No token available, redirecting to login');
        KeyCloakService.CallLogOut();
        return Promise.reject(new Error('No token available'));
      }

      // Vérification du token via la méthode dédiée
      if (!KeyCloakService.IsTokenValid()) {
        console.log('HttpService - Token is invalid or expiring soon, refreshing...');
        // Utilisation d'une promesse singleton pour éviter les refresh multiples
        if (!tokenRefreshPromise) {
          tokenRefreshPromise = KeyCloakService.UpdateToken()
            .then((refreshed) => {
              console.log('HttpService - Token refresh completed, refreshed:', refreshed);
              tokenRefreshPromise = null;
              if (!refreshed) {
                throw new Error('Token refresh failed');
              }
              return true;
            })
            .catch((e) => {
              console.error('HttpService - Token refresh failed:', e);
              tokenRefreshPromise = null;
              throw e;
            });
        }
        try {
          await tokenRefreshPromise;
        } catch {
          // Si le refresh échoue, on redirige vers le login
          console.log('HttpService - Token invalid and refresh failed, redirecting to login');
          KeyCloakService.CallLogOut();
          return Promise.reject(new Error('Token invalid and refresh failed'));
        }
      }

      // On ajoute le token à la requête
      config.headers.Authorization = `Bearer ${KeyCloakService.GetAccesToken()}`;
      return config;
    },
    (error) => {
      return Promise.reject(error);
    }
  );
};

const getAxiosClient = (): AxiosInstance => _axios;

// Add response interceptor to handle 401 errors
const configureResponseInterceptor = (): void => {
  _axios.interceptors.response.use(
    (response) => response,
    async (error) => {
      const originalRequest = error.config;

      if (error.response?.status === 401 && !originalRequest._retry) {
        originalRequest._retry = true;
        tokenRefreshPromise = null; // Réinitialisation de la promesse de refresh

        try {
          console.log('HttpService - Received 401, attempting to refresh token...');
          await KeyCloakService.UpdateToken();

          // On met à jour le token dans la requête originale
          originalRequest.headers.Authorization = `Bearer ${KeyCloakService.GetAccesToken()}`;
          return _axios(originalRequest);
        } catch (refreshError) {
          console.error('HttpService - Token refresh failed after 401:', refreshError);
          console.log('HttpService - Redirecting to login');
          KeyCloakService.CallLogOut();
          return Promise.reject(refreshError);
        }
      }

      // Gestion des autres erreurs
      if (error.response?.status === 403) {
        console.log('HttpService - Received 403, redirecting to login');
        KeyCloakService.CallLogOut();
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
