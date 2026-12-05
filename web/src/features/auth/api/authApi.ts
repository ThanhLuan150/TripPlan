import {api} from '@/lib/apiClient';
import type {
  LoginInput,
  NewPasswordInput,
  RegisterInput,
  StoredSession,
} from '../types';

export const authApi = {
  // No FCM token on the web (push notifications are mobile-only).
  login: async (data: LoginInput) =>
    (await api.post<StoredSession>('/auth/login', data)).data,

  register: async (data: RegisterInput) =>
    (await api.post('/auth/register', data)).data,

  forgotPassword: async (email: string) =>
    (await api.post('/auth/forgot-password', {email})).data,

  // the token is the one in the link emailed by forgotPassword
  resetPassword: async (token: string, data: NewPasswordInput) =>
    (await api.post('/auth/reset-password', {...data, token})).data,
};
