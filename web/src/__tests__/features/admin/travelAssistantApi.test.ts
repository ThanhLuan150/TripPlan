import {afterEach, beforeEach, describe, expect, it, vi, type MockInstance} from 'vitest';
import {fetchTravelAssistant, putTravelAssistantSettings} from '@/features/admin/travelAssistant/api';
import {api} from '@/lib/apiClient';
import {travelOverview} from '../../fixtures/travelAssistant';

// the module is replaced by the page tests (vitest.mock in them); here it runs for real
vi.unmock('@/features/admin/travelAssistant/api');

const reply = (data: unknown) => ({data}) as never;
let get: MockInstance<typeof api.get>;
let put: MockInstance<typeof api.put>;

beforeEach(() => {
  get = vi.spyOn(api, 'get');
  put = vi.spyOn(api, 'put');
});
afterEach(() => vi.restoreAllMocks());

describe('admin API of the Travel Copilot (AI-008)', () => {
  it('reads the numbers of a period', async () => {
    get.mockResolvedValue(reply(travelOverview));

    await expect(fetchTravelAssistant(7)).resolves.toEqual(travelOverview);

    expect(get).toHaveBeenCalledWith('/admin/travel-assistant', {params: {days: 7}});
  });

  it('saves the rules and returns the settings as they are now', async () => {
    put.mockResolvedValue(reply({message: 'Settings saved', settings: travelOverview.settings}));

    await expect(putTravelAssistantSettings({hourlyLimit: 20})).resolves.toEqual({message: 'Settings saved', settings: travelOverview.settings});

    expect(put).toHaveBeenCalledWith('/admin/travel-assistant/settings', {hourlyLimit: 20});
  });
});
