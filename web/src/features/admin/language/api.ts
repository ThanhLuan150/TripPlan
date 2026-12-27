import {api} from '@/lib/apiClient';
import type {AdminScenario, CoachOverview, CoachSettings, CoachSettingsInput, ScenarioInput} from './types';

const BASE = '/admin/language-coach';

export const fetchCoachOverview = async (days: number) => (await api.get<CoachOverview>(BASE, {params: {days}})).data;
export const putCoachSettings = async (settings: CoachSettingsInput) =>
  (await api.put<{message: string; settings: CoachSettings}>(`${BASE}/settings`, settings)).data;

export const fetchScenarios = async () => (await api.get<{scenarios: AdminScenario[]}>(`${BASE}/scenarios`)).data.scenarios;
export const createScenario = async (input: ScenarioInput) => {
  await api.post(`${BASE}/scenarios`, input);
};
export const updateScenario = async (id: string, input: Partial<ScenarioInput> & {isActive?: boolean}) => {
  await api.patch(`${BASE}/scenarios/${id}`, input);
};
export const deleteScenario = async (id: string) => {
  await api.delete(`${BASE}/scenarios/${id}`);
};
