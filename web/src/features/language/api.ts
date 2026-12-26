import {api} from '@/lib/apiClient';
import type {Catalogue, Progress, Session, SessionPage, StartInput, Turn} from './types';

const BASE = '/language-coach';

export const languageApi = {
  catalogue: async () => (await api.get<Catalogue>(`${BASE}/scenarios`)).data,
  start: async (input: StartInput) => (await api.post<{session: Session}>(`${BASE}/sessions`, input)).data.session,
  session: async (id: string) => (await api.get<{session: Session}>(`${BASE}/sessions/${id}`)).data.session,
  sessions: async (page: number) => (await api.get<SessionPage>(`${BASE}/sessions`, {params: {page}})).data,
  send: async (id: string, content: string) => (await api.post<Turn>(`${BASE}/sessions/${id}/messages`, {content})).data,
  complete: async (id: string) => (await api.post<{session: Session}>(`${BASE}/sessions/${id}/complete`)).data.session,
  remove: async (id: string) => {
    await api.delete(`${BASE}/sessions/${id}`);
  },
  progress: async () => (await api.get<Progress>(`${BASE}/progress`)).data,
};
