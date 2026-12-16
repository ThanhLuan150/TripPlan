import {del, external, get, post, signIn, signInAdmin} from '../support/api';

// TRIP-005: the weather forecast of a trip, over HTTP against the real backend and the real database. Only the
// outside doors are stubs: the weather provider (16 days from today, as Open-Meteo), the place lookup and the AI.
// What is checked: who may read it, the forecast range that is really supported (a far day says so instead of
// showing invented weather), warnings, caching, provider failures, the AI suggestion (a PROPOSAL with its reason,
// never a change of the trip) and the admin tools.
const MISSING = '64b0000000000000000000ff';

// a calendar date `offset` days from today at the destination (Vietnam, UTC+7)
const ymd = (offset: number) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);

const url = (tripId: string, rest = '') => `/trip-plan/${tripId}/weather${rest}`;
const weatherOf = (token: string | undefined, tripId: string) => get(url(tripId), token);

// a trip of three days starting `start` days from today: with a 16-day forecast the first two are inside the range
const saveTrip = (token: string, start: number) =>
  post('/trip-plan/save-trip', token, {
    nameTrip: `Weather ${Date.now()}-${start}`,
    location: 'Đà Nẵng',
    startDate: ymd(start),
    endDate: ymd(start + 2),
    jsonTrip: [0, 1, 2].map(i => ({
      title: `Ngày ${i + 1}`,
      transportCost: 0,
      foodCost: 0,
      otherCost: 0,
      activities: [{challenge_summary: 'Cầu Rồng', name_location: `Cầu Rồng ${i}`, province: 'Đà Nẵng', level_of_difficult: 40}],
    })),
  }).then(res => {
    expect(res.status, 'save-trip').to.eq(200);
    const tripId = res.body.tripId as string;
    return get(`/trip-plan/get-trip/${tripId}`, token).then(detail => ({
      tripId,
      dayIds: detail.body.tripDatas.dataTripDays.map((d: any) => d._id as string),
    }));
  });

const newDay = (title: string, reason?: string) => ({
  title,
  activities: [{name_location: 'Bảo tàng Chăm', challenge_summary: 'Trong nhà', level_of_difficult: 20, province: 'Đà Nẵng'}],
  transportCost: 10,
  foodCost: 20,
  otherCost: 0,
  ...(reason ? {reason} : {}),
});

beforeEach(() => {
  external({reset: true});
  // the forecasts of an earlier test must not answer this one
  signInAdmin().then(({token}) => del('/admin/weather/cache', token));
});

describe('Trip weather: reading it', () => {
  it('needs sign-in, and a stranger or a missing trip gets 404', () => {
    signIn().then(({token}) => {
      saveTrip(token, 1).then(({tripId}) => {
        weatherOf(undefined, tripId).its('status').should('eq', 401);
        signIn().then(stranger => weatherOf(stranger.token, tripId).its('status').should('eq', 404));
        weatherOf(token, MISSING).its('status').should('eq', 404);
      });
    });
  });

  it('gives each day its temperature, condition and chance of rain, and the real range of the provider', () => {
    signIn().then(({token}) => {
      saveTrip(token, 1).then(({tripId, dayIds}) => {
        weatherOf(token, tripId).then(res => {
          expect(res.status).to.eq(200);
          const weather = res.body.weather;
          expect(weather.available).to.eq(true);
          expect(weather.provider.name).to.eq('Open-Meteo');
          expect(weather.maxDays).to.eq(16);
          expect(weather.range).to.deep.eq({from: ymd(0), to: ymd(15)});
          expect(weather.days.map((d: any) => d.dayId)).to.deep.eq(dayIds);
          weather.days.forEach((d: any) => {
            expect(d.status).to.eq('forecast');
            expect(d.forecast).to.include({condition: 'clear', tempMin: 22, tempMax: 31, precipProbability: 5});
            expect(d.warning).to.eq(null);
          });
          expect(weather.warningDays).to.eq(0);
        });
      });
    });
  });

  it('does not invent a forecast for a day beyond the provider range, and says when it will exist', () => {
    signIn().then(({token}) => {
      // days at +14, +15 (in range) and +16 (one day too far)
      saveTrip(token, 14).then(({tripId}) => {
        weatherOf(token, tripId).then(res => {
          const [first, second, third] = res.body.weather.days;
          expect(first.status).to.eq('forecast');
          expect(second.status).to.eq('forecast');
          expect(third.status).to.eq('beyond_range');
          expect(third.forecast).to.eq(null);
          expect(third.availableFrom).to.eq(ymd(1));
        });
      });
      // a trip far in the future has no forecast at all, but still reports the range
      saveTrip(token, 60).then(({tripId}) => {
        weatherOf(token, tripId).then(res => {
          expect(res.body.weather.days.every((d: any) => d.status === 'beyond_range' && d.forecast === null)).to.eq(true);
          expect(res.body.weather.range).to.deep.eq({from: ymd(0), to: ymd(15)});
        });
      });
    });
  });

  it('does not show an expired forecast as the weather of a past day', () => {
    signIn().then(({token}) => {
      saveTrip(token, -10).then(({tripId}) => {
        weatherOf(token, tripId).then(res => {
          expect(res.body.weather.days.every((d: any) => d.status === 'past' && d.forecast === null)).to.eq(true);
        });
      });
    });
  });

  it('warns about the days with unfavourable weather, with the reasons', () => {
    external({weather: {rainy: true}});
    signIn().then(({token}) => {
      saveTrip(token, 1).then(({tripId}) => {
        weatherOf(token, tripId).then(res => {
          const weather = res.body.weather;
          expect(weather.warningDays).to.eq(3);
          expect(weather.days[0].forecast.condition).to.eq('rain');
          expect(weather.days[0].warning.reasons).to.include('rain');
          expect(weather.days[0].warning.level).to.be.oneOf(['caution', 'severe']);
        });
      });
    });
  });

  it('asks the provider once for everybody who looks at the same destination (cache)', () => {
    signIn().then(({token}) => {
      saveTrip(token, 1).then(({tripId}) => {
        weatherOf(token, tripId);
        weatherOf(token, tripId);
        weatherOf(token, tripId).its('body.weather.days').should('have.length', 3);
        get('/__test/external').then(res => expect(res.body.weatherCalls).to.eq(1));
      });
    });
  });

  it('gives the weather of one day and of each of its places, and 404 for a day of another trip', () => {
    signIn().then(({token}) => {
      saveTrip(token, 1).then(({tripId, dayIds}) => {
        get(url(tripId, `/days/${dayIds[0]}`), token).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.weather.day.dayId).to.eq(dayIds[0]);
          expect(res.body.weather.places).to.have.length(1);
          expect(res.body.weather.places[0].status).to.eq('forecast');
        });
        get(url(tripId, `/days/${MISSING}`), token).its('status').should('eq', 404);
      });
    });
  });

  it('answers 503 with a code when the provider is busy or down, 502 when it returns nothing', () => {
    signIn().then(({token}) => {
      saveTrip(token, 1).then(({tripId}) => {
        const expectFailure = (error: string, status: number) => {
          external({weather: {error}});
          signInAdmin().then(admin => del('/admin/weather/cache', admin.token));
          weatherOf(token, tripId).then(res => {
            expect(res.status).to.eq(status);
            expect(res.body.code).to.eq(error);
          });
        };
        expectFailure('WEATHER_UNAVAILABLE', 503);
        expectFailure('WEATHER_RATE_LIMITED', 503);
        expectFailure('WEATHER_PROVIDER_ERROR', 502);
      });
    });
  });
});

describe('Trip weather: the AI suggestion', () => {
  it('proposes an indoor day for a rainy day with its reason, and saves NOTHING until it is accepted', () => {
    external({weather: {rainy: true}, ai: {text: JSON.stringify(newDay('Ngày trong nhà', 'Ngày 1 có mưa 85%'))}});
    signIn().then(({token}) => {
      saveTrip(token, 1).then(({tripId, dayIds}) => {
        get(`/trip-plan/get-trip/${tripId}`, token).its('body.tripDatas').then(before => {
          post(url(tripId, '/ai-suggestion'), token, {dayId: dayIds[0]}).then(res => {
            expect(res.status).to.eq(200);
            expect(res.body.weather.mode).to.eq('indoor');
            expect(res.body.proposal.day.title).to.eq('Ngày trong nhà');
            expect(res.body.proposal.day.reason).to.eq('Ngày 1 có mưa 85%');
            expect(res.body.current.title).to.eq('Ngày 1');

            // the AI was told about the forecast
            get('/__test/external').then(ext => {
              const sent = ext.body.prompts[ext.body.prompts.length - 1] as string;
              expect(sent).to.contain('chance of rain 85%').and.contain('UNFAVOURABLE');
            });
            // nothing was saved
            get(`/trip-plan/get-trip/${tripId}`, token).its('body.tripDatas').should('deep.eq', before);

            // accepted by the user -> only then the day changes
            post(`/trip-plan/${tripId}/day-regeneration/apply`, token, {proposalId: res.body.proposal.id}).its('status').should('eq', 200);
            get(`/trip-plan/get-trip/${tripId}`, token).its('body.tripDatas.dataTripDays.0.title').should('eq', 'Ngày trong nhà');
          });
        });
      });
    });
  });

  it('on a good day the proposal may welcome outdoor activities', () => {
    external({ai: {text: JSON.stringify(newDay('Ngày ngoài trời'))}});
    signIn().then(({token}) => {
      saveTrip(token, 1).then(({tripId, dayIds}) => {
        post(url(tripId, '/ai-suggestion'), token, {dayId: dayIds[0]}).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.weather.mode).to.eq('outdoor');
        });
      });
    });
  });

  it('a view-only member gets 403, a stranger 404, and the AI is not asked', () => {
    signIn({fullname: 'Chủ Nhà'}).then(owner => {
      signIn({fullname: 'Minh Khoa'}).then(viewer => {
        saveTrip(owner.token, 1).then(({tripId, dayIds}) => {
          post(`/trip-plan/${tripId}/invitations`, owner.token, {identifier: viewer.user.username, role: 'view'}).then(res =>
            post(`/trip-plan/invitations/${res.body.invitation.id}/accept`, viewer.token),
          );
          // the viewer may read the weather but not ask for a change
          weatherOf(viewer.token, tripId).its('status').should('eq', 200);
          post(url(tripId, '/ai-suggestion'), viewer.token, {dayId: dayIds[0]}).its('status').should('eq', 403);
          signIn().then(stranger => post(url(tripId, '/ai-suggestion'), stranger.token, {dayId: dayIds[0]}).its('status').should('eq', 404));
          get('/__test/external').its('body.prompts').should('have.length', 0);
        });
      });
    });
  });

  it('answers 409 for a day without a forecast, and does not ask the AI', () => {
    signIn().then(({token}) => {
      saveTrip(token, 14).then(({tripId, dayIds}) => {
        post(url(tripId, '/ai-suggestion'), token, {dayId: dayIds[2]}).then(res => {
          expect(res.status).to.eq(409);
          expect(res.body.code).to.eq('WEATHER_NOT_AVAILABLE');
        });
        get('/__test/external').its('body.prompts').should('have.length', 0);
      });
    });
  });

  it('keeps the itinerary and says so when the AI answer is not usable', () => {
    external({ai: {text: 'not json'}});
    signIn().then(({token}) => {
      saveTrip(token, 1).then(({tripId, dayIds}) => {
        get(`/trip-plan/get-trip/${tripId}`, token).its('body.tripDatas').then(before => {
          post(url(tripId, '/ai-suggestion'), token, {dayId: dayIds[0]}).its('status').should('be.within', 502, 503);
          get(`/trip-plan/get-trip/${tripId}`, token).its('body.tripDatas').should('deep.eq', before);
        });
      });
    });
  });
});

describe('Trip weather: the admin', () => {
  it('sees the weather provider and empties its cache; a user may not', () => {
    signInAdmin().then(admin => {
      signIn().then(user => {
        saveTrip(user.token, 1).then(({tripId}) => {
          weatherOf(user.token, tripId).its('status').should('eq', 200);
          get('/admin/ai', admin.token).then(res => {
            expect(res.status).to.eq(200);
            expect(res.body.features.weather.provider.name).to.eq('Open-Meteo');
            expect(res.body.features.weather.cached.forecasts).to.be.greaterThan(0);
          });
          del('/admin/weather/cache', user.token).its('status').should('eq', 403);
          del('/admin/weather/cache', admin.token).its('status').should('eq', 200);
          get('/admin/ai', admin.token).its('body.features.weather.cached.forecasts').should('eq', 0);
          // the next view asks the provider again
          weatherOf(user.token, tripId).its('status').should('eq', 200);
          get('/__test/external').then(res => expect(res.body.weatherCalls).to.eq(2));
        });
      });
    });
  });
});
