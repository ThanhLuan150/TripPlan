import {disruptionApi} from '../src/api';
import {api} from '../src/lib/apiClient';

describe('disruptionApi (AI-009)', () => {
  beforeEach(() => {
    jest.spyOn(api, 'get').mockResolvedValue({data: {ok: 1}} as never);
    jest.spyOn(api, 'post').mockResolvedValue({data: {disruption: {id: 'x1'}}} as never);
  });
  afterEach(() => jest.restoreAllMocks());

  it('calls the endpoints and always confirms apply and undo', async () => {
    await disruptionApi.list('t1');
    expect(api.get).toHaveBeenLastCalledWith('/trips/t1/disruptions');
    const report = {category: 'flight' as const, description: 'x', affectedActivityIds: [], date: null, expectedDelayMinutes: null, attachments: []};
    await expect(disruptionApi.report('t1', report)).resolves.toEqual({id: 'x1'});
    expect(api.post).toHaveBeenLastCalledWith('/trips/t1/disruptions', report);
    await disruptionApi.get('x1');
    expect(api.get).toHaveBeenLastCalledWith('/disruptions/x1');
    await disruptionApi.analyze('x1');
    expect(api.post).toHaveBeenLastCalledWith('/disruptions/x1/analyze');
    await disruptionApi.recoveryOptions('x1');
    expect(api.post).toHaveBeenLastCalledWith('/disruptions/x1/recovery-options');
    await disruptionApi.apply('x1', 's1');
    expect(api.post).toHaveBeenLastCalledWith('/disruptions/x1/apply', {suggestionId: 's1', confirm: true});
    await disruptionApi.undo('x1');
    expect(api.post).toHaveBeenLastCalledWith('/disruptions/x1/undo', {confirm: true});
  });
});
