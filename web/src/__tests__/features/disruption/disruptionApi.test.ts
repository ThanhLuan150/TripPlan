import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fetchDisruptionOverview, putDisruptionSettings} from '@/features/admin/disruptions/api';
import {disruptionApi} from '@/features/disruption/api/disruptionApi';
import {disruptionError} from '@/features/disruption/errors';
import {api} from '@/lib/apiClient';
import {httpError, networkError} from '../../utils/render';

vi.mock('@/lib/apiClient', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/apiClient')>()),
  api: {get: vi.fn(), post: vi.fn(), put: vi.fn()},
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockResolvedValue({data: {ok: 1}});
  vi.mocked(api.post).mockResolvedValue({data: {disruption: {id: 'x1'}}});
  vi.mocked(api.put).mockResolvedValue({data: {message: 'ok'}});
});

describe('disruption API', () => {
  it('calls the endpoints of the ticket', async () => {
    await disruptionApi.list('t1');
    expect(api.get).toHaveBeenLastCalledWith('/trips/t1/disruptions');
    const input = {category: 'flight' as const, description: 'late', affectedActivityIds: [], date: null, expectedDelayMinutes: null, attachments: []};
    await expect(disruptionApi.report('t1', input)).resolves.toEqual({id: 'x1'});
    expect(api.post).toHaveBeenLastCalledWith('/trips/t1/disruptions', input);
    await disruptionApi.get('x1');
    expect(api.get).toHaveBeenLastCalledWith('/disruptions/x1');
    await disruptionApi.analyze('x1');
    expect(api.post).toHaveBeenLastCalledWith('/disruptions/x1/analyze');
    await disruptionApi.recoveryOptions('x1');
    expect(api.post).toHaveBeenLastCalledWith('/disruptions/x1/recovery-options');
  });

  it('always sends the confirmation with apply and undo', async () => {
    await disruptionApi.apply('x1', 's1');
    expect(api.post).toHaveBeenLastCalledWith('/disruptions/x1/apply', {suggestionId: 's1', confirm: true});
    await disruptionApi.undo('x1');
    expect(api.post).toHaveBeenLastCalledWith('/disruptions/x1/undo', {confirm: true});
  });

  it('reads and saves the admin settings', async () => {
    await fetchDisruptionOverview(7);
    expect(api.get).toHaveBeenLastCalledWith('/admin/disruptions', {params: {days: 7}});
    await putDisruptionSettings({enabled: false});
    expect(api.put).toHaveBeenLastCalledWith('/admin/disruptions/settings', {enabled: false});
  });
});

describe('disruptionError', () => {
  it.each([
    [httpError(429, {code: 'DISRUPTION_RATE_LIMITED', retryAfterSeconds: 90}), 'disruption.errors.rateLimited'],
    [httpError(429, {code: 'DISRUPTION_RATE_LIMITED'}), 'disruption.errors.rateLimited'],
    [httpError(503, {code: 'DISRUPTION_DISABLED'}), 'disruption.errors.disabled'],
    [httpError(503, {code: 'AI_TIMEOUT'}), 'disruption.errors.timeout'],
    [httpError(503, {code: 'AI_BUSY'}), 'disruption.errors.provider'],
    [httpError(409, {code: 'ITINERARY_CHANGED'}), 'disruption.errors.changed'],
    [httpError(409, {code: 'ALREADY_APPLIED'}), 'disruption.errors.alreadyApplied'],
    [httpError(409, {code: 'UNDO_CONFLICT'}), 'disruption.errors.undoConflict'],
    [httpError(403, {code: 'VIEW_ONLY'}), 'disruption.errors.viewOnly'],
    [networkError(), 'common.networkError'],
    [httpError(503), 'common.databaseError'],
    [httpError(404), 'disruption.errors.notFound'],
    [httpError(500), 'disruption.errors.generic'],
  ])('says what went wrong (%#)', (error, key) => {
    expect(disruptionError(error).key).toBe(key);
  });
});
