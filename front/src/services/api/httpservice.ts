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
};

const getAxiosClient = (): AxiosInstance => _axios;

const HttpService = {
  HttpMethods,
  configureAxiosKeycloak,
  getAxiosClient,
};

export const globalAxios = HttpService.getAxiosClient()
export default HttpService;
