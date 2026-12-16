import {tripsApi} from '../src/api';
import {api} from '../src/lib/apiClient';

const get = jest.spyOn(api, 'get');
const post = jest.spyOn(api, 'post');
const reply = (data: unknown) => ({data} as any);

afterEach(() => {
  get.mockReset();
  post.mockReset();
});

describe('tripsApi: weather (TRIP-005)', () => {
  it('reads the weather of the trip and of one day', async () => {
    get.mockResolvedValueOnce(reply({weather: {available: true, days: []}})).mockResolvedValueOnce(reply({weather: {places: []}}));

    await expect(tripsApi.weather('t1')).resolves.toEqual({available: true, days: []});
    await expect(tripsApi.dayWeather('t1', 'd1')).resolves.toEqual({places: []});

    expect(get).toHaveBeenNthCalledWith(1, '/trip-plan/t1/weather');
    expect(get).toHaveBeenNthCalledWith(2, '/trip-plan/t1/weather/days/d1');
  });

  it('asks the AI for a weather proposal of one day (nothing is saved by this call)', async () => {
    post.mockResolvedValue(reply({proposal: {id: 'p1'}, weather: {mode: 'indoor'}}));

    await expect(tripsApi.proposeWeatherSuggestion('t1', 'd1')).resolves.toEqual({proposal: {id: 'p1'}, weather: {mode: 'indoor'}});

    expect(post).toHaveBeenCalledWith('/trip-plan/t1/weather/ai-suggestion', {dayId: 'd1'});
  });
});
