import {tripDetail, trips} from '../../support/fixtures';
import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

// TRIP-005: the weather forecast on the trip page, in the browser (the backend is mocked): the widget with the real
// forecast range, the weather of every day and of its places, warnings, the states (loading / error / unavailable),
// a far day without invented weather, and the AI suggestion that only proposes (nothing is saved before Accept).
const provider = {name: 'Open-Meteo', url: 'https://open-meteo.com/'};
const forecast = (date: string, extra = {}) => ({date, condition: 'clear', weatherCode: 0, tempMin: 18, tempMax: 27, precipProbability: 10, precipSum: 0, windMax: 12, ...extra});

const dayTrip = {
  ...tripDetail,
  dataTripDays: [
    {...tripDetail.dataTripDays[0], _id: 'd1', challenges: [{_id: 'c1', challengeSummary: 'Chụp ảnh', nameLocation: 'Hồ Xuân Hương', points: 20}]},
    {...tripDetail.dataTripDays[1], _id: 'd2'},
  ],
};
const entry = (id: string, day: number, date: string, extra = {}) => ({
  dayId: id, day, title: `Ngày ${day}`, date, status: 'forecast', availableFrom: null, warning: null, forecast: forecast(date), ...extra,
});
const weather = (extra = {}) => ({
  available: true,
  reason: null,
  provider,
  location: {name: 'Đà Lạt', latitude: 11.94, longitude: 108.45, timezone: 'Asia/Ho_Chi_Minh'},
  range: {from: '2026-03-02', to: '2026-03-17'},
  today: '2026-03-02',
  maxDays: 16,
  fetchedAt: '2026-03-02T01:00:00.000Z',
  expiresAt: '2026-03-02T02:00:00.000Z',
  warningDays: 1,
  days: [
    entry('d1', 1, '2026-03-02', {warning: {level: 'caution', reasons: ['rain']}, forecast: forecast('2026-03-02', {condition: 'rain', precipProbability: 85, precipSum: 14})}),
    entry('d2', 2, '2026-03-25', {status: 'beyond_range', forecast: null, availableFrom: '2026-03-09'}),
  ],
  ...extra,
});
const dayWeather = {
  weather: {
    ...weather(),
    day: entry('d1', 1, '2026-03-02', {warning: {level: 'caution', reasons: ['rain']}}),
    places: [{challengeId: 'c1', name: 'Hồ Xuân Hương', latitude: 11.94, longitude: 108.44, status: 'forecast', forecast: forecast('2026-03-02'), warning: null, availableFrom: null}],
  },
};
const act = (name: string) => ({name_location: name, challenge_summary: 'Mô tả', level_of_difficult: 20});
const suggestion = {
  proposal: {id: 'dp1', dayId: 'd1', day: {title: 'Ngày trong nhà', activities: [act('Bảo tàng Lâm Đồng')], transportCost: 1, foodCost: 2, otherCost: 0, reason: 'Ngày 1 có mưa 85% nên chuyển vào trong nhà'}},
  current: {id: 'd1', day: 1, title: 'Ngày cũ', activities: [act('Hồ Xuân Hương')], transportCost: 1, foodCost: 1, otherCost: 0},
  weather: {mode: 'indoor', day: entry('d1', 1, '2026-03-02', {warning: {level: 'caution', reasons: ['rain']}}), provider},
};

const noSpending = {
  currency: 'VND', count: 0, total: 0, budget: null, remaining: null, percentUsed: null, status: 'none',
  comparison: [], byCategory: [], byDay: [],
};
const base = {
  'GET /trip-plan/t1/expenses/summary': noSpending,
  'GET /trip-plan/get-trip/t1': {tripDatas: dayTrip},
  'GET /trip-plan/get-trip': {dataTrip: trips},
  'GET /trip-plan/t1/expenses': {currency: 'VND', total: 0, expenses: []},
  'GET /trip-plan/t1/notes': {notes: []},
  'GET /trip-plan/t1/budget-estimate': {estimate: null},
  'GET /trip-plan/t1/weather': {weather: weather()},
  'GET /trip-plan/t1/weather/days/d1': dayWeather,
};

describe('weather on the trip page', () => {
  beforeEach(() => {
    signIn();
  });

  it('shows the real forecast range, the forecast of each day, the warning, and who provides it', () => {
    mockApi(base);
    visit('/assistant/trips/t1');

    cy.findByText(t('trips.weather.title')).should('be.visible');
    cy.findByText(t('trips.weather.range', {from: '2/3/2026', to: '17/3/2026'})).should('be.visible');
    cy.findByText(t('trips.weather.rangeHint', {count: 16})).should('be.visible');
    cy.findByText(t('trips.weather.warnings', {count: 1})).should('be.visible');
    cy.findByText(t('trips.weather.source', {provider: 'Open-Meteo'})).should('be.visible');

    cy.findByTestId('weather-day-d1').should('contain.text', t('trips.weather.condition.rain')).and('contain.text', t('trips.weather.reason.rain'));
    cy.findByTestId('weather-day-d1').should('contain.text', t('trips.weather.rain', {percent: 85}));
    // the day in the itinerary carries its weather too
    cy.findByTestId('weather-badge-d1').should('be.visible');
    cy.findByTestId('weather-badge-d2').should('not.exist');
  });

  it('does not invent the weather of a day beyond the range: it says when the forecast will exist', () => {
    mockApi(base);
    visit('/assistant/trips/t1');

    cy.findByTestId('weather-day-d2')
      .should('contain.text', t('trips.weather.status.beyond', {date: '9/3/2026'}))
      .and('not.contain.text', '°');
    cy.findByTestId('weather-day-d2').findByRole('button').should('be.disabled');
  });

  it('opens a day to show the weather of each place', () => {
    const calls = mockApi(base);
    visit('/assistant/trips/t1');

    cy.findByTestId('weather-day-d1').findByRole('button').click();
    expectCall(calls, 'GET', '/trip-plan/t1/weather/days/d1');
    cy.findByTestId('weather-place-c1').should('contain.text', 'Hồ Xuân Hương').and('contain.text', '18°');
  });

  it('says the weather could not be loaded and loads it again on request', () => {
    let failing = true;
    mockApi({
      ...base,
      'GET /trip-plan/t1/weather': () => (failing ? reply(503, {code: 'WEATHER_RATE_LIMITED'}) : {weather: weather()}),
    });
    visit('/assistant/trips/t1');

    cy.findByText(t('trips.weather.errors.busy')).should('be.visible');
    cy.then(() => {
      failing = false;
    });
    cy.findByRole('button', {name: t('trips.weather.retry')}).click();
    cy.findByTestId('weather-day-d1').should('be.visible');
  });

  it('says so, without made-up data, when the destination cannot be located', () => {
    mockApi({...base, 'GET /trip-plan/t1/weather': {weather: weather({available: false, reason: 'NO_LOCATION', range: null, location: null, today: null, days: []})}});
    visit('/assistant/trips/t1');

    cy.findByText(t('trips.weather.noLocation')).should('be.visible');
    cy.findByTestId('weather-day-d1').should('not.exist');
  });

  describe('AI suggestion', () => {
    const ask = () => {
      cy.findByTestId('weather-day-d1').findByRole('button', {name: new RegExp(t('trips.weather.day', {day: 1}))}).click();
      cy.findByRole('button', {name: t('trips.weather.ai.suggestIndoor')}).click();
    };

    it('shows the proposal with its reason and saves nothing until Accept', () => {
      const calls = mockApi({...base, 'POST /trip-plan/t1/weather/ai-suggestion': suggestion});
      visit('/assistant/trips/t1');
      ask();

      expectCall(calls, 'POST', '/trip-plan/t1/weather/ai-suggestion').its('body').should('deep.eq', {dayId: 'd1'});
      cy.findByTestId('weather-ai-reason').should('contain.text', 'Ngày 1 có mưa 85% nên chuyển vào trong nhà');
      cy.findByText('Ngày cũ').should('be.visible');
      cy.findByText('Ngày trong nhà').should('be.visible');
      cy.then(() => expectNoCall(calls, 'POST', '/trip-plan/t1/day-regeneration/apply'));
    });

    it('Accept saves the stored proposal', () => {
      const calls = mockApi({
        ...base,
        'POST /trip-plan/t1/weather/ai-suggestion': suggestion,
        'POST /trip-plan/t1/day-regeneration/apply': {message: 'ok'},
      });
      visit('/assistant/trips/t1');
      ask();
      cy.findByRole('button', {name: t('trips.dayRegen.accept')}).click();

      expectCall(calls, 'POST', '/trip-plan/t1/day-regeneration/apply').its('body').should('deep.eq', {proposalId: 'dp1'});
      cy.findByTestId('weather-ai-reason').should('not.exist');
    });

    it('Reject changes nothing', () => {
      const calls = mockApi({
        ...base,
        'POST /trip-plan/t1/weather/ai-suggestion': suggestion,
        'DELETE /trip-plan/t1/day-regeneration/dp1': {message: 'ok'},
      });
      visit('/assistant/trips/t1');
      ask();
      cy.findByRole('button', {name: t('trips.dayRegen.reject')}).click();

      cy.findByTestId('weather-ai-reason').should('not.exist');
      cy.then(() => expectNoCall(calls, 'POST', '/trip-plan/t1/day-regeneration/apply'));
    });

    it('says why there is no proposal when the day has no forecast', () => {
      mockApi({...base, 'POST /trip-plan/t1/weather/ai-suggestion': reply(409, {code: 'WEATHER_NOT_AVAILABLE'})});
      visit('/assistant/trips/t1');
      ask();

      cy.findByText(t('trips.weather.ai.noForecast')).should('be.visible');
      cy.findByTestId('weather-ai-reason').should('not.exist');
    });
  });
});
