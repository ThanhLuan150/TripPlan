import {del, get, patch, post, put, run, signIn} from '../support/api';

// NOTIFICATION-001: schedule reminders. The scheduler is run by hand at a chosen moment
// (POST /__test/reminders/run), the same pass the real job makes every minute.
const settingsUrl = '/notifications/reminder-settings';
const hcm = {timezone: 'Asia/Ho_Chi_Minh'}; // UTC+7

// a trip 2026-12-20 .. 2026-12-22 with two activities on day 2 (21 Dec)
const saveTrip = (token: string, extra: Record<string, unknown> = {}) =>
  post('/trip-plan/save-trip', token, {
    nameTrip: `Reminder trip ${Date.now()}-${Math.random()}`,
    location: 'Đà Nẵng',
    startDate: '2026-12-20',
    endDate: '2026-12-22',
    jsonTrip: [
      {title: 'Day 1', transportCost: 0, foodCost: 0, otherCost: 0, activities: []},
      {
        title: 'Day 2',
        transportCost: 0,
        foodCost: 0,
        otherCost: 0,
        activities: [
          {challenge_summary: 'Cầu Rồng', name_location: 'Cầu Rồng', province: 'Đà Nẵng', level_of_difficult: 40},
          {challenge_summary: 'Bà Nà', name_location: 'Bà Nà Hills', province: 'Đà Nẵng', level_of_difficult: 60},
        ],
      },
      {title: 'Day 3', transportCost: 0, foodCost: 0, otherCost: 0, activities: []},
    ],
    ...extra,
  }).then(res => {
    expect(res.status, 'save-trip').to.eq(200);
    return res.body.tripId as string;
  });

// 2026-12-17 08:00 in Ho Chi Minh = 01:00 UTC
const at = (iso: string) => run(iso);
const list = (token: string, qs?: Record<string, unknown>) => get('/notifications', token, qs).its('body');

describe('Notification center and reminder settings', () => {
  it('requires sign-in on every route', () => {
    get('/notifications').its('status').should('eq', 401);
    get('/notifications/unread-count').its('status').should('eq', 401);
    get(settingsUrl).its('status').should('eq', 401);
    put(settingsUrl, undefined, {tripTime: '09:00'}).its('status').should('eq', 401);
    post('/notifications/read-all').its('status').should('eq', 401);
    del('/notifications').its('status').should('eq', 401);
  });

  it('starts with reminders on and an empty history', () => {
    signIn().then(({token}) => {
      get(settingsUrl, token).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.configured).to.eq(false);
        expect(res.body.settings).to.deep.include({tripTime: '08:00'});
        expect(res.body.settings.tripStart).to.deep.eq({enabled: true, daysBefore: 3});
        expect(res.body.settings.tripEnd).to.deep.eq({enabled: true, daysBefore: 1});
        expect(res.body.settings.daily).to.deep.eq({enabled: true, time: '20:00'});
      });
      list(token).then(body => {
        expect(body.items).to.have.length(0);
        expect(body.unreadCount).to.eq(0);
      });
    });
  });

  it('turns each reminder on and off, sets the days before, the times and the time zone', () => {
    signIn().then(({token}) => {
      for (const key of ['tripStart', 'tripEnd', 'daily']) {
        put(settingsUrl, token, {[key]: {enabled: false}}).its(`body.settings.${key}.enabled`).should('eq', false);
        get(settingsUrl, token).its(`body.settings.${key}.enabled`).should('eq', false);
        put(settingsUrl, token, {[key]: {enabled: true}}).its(`body.settings.${key}.enabled`).should('eq', true);
      }
      put(settingsUrl, token, {...hcm, tripTime: '07:30', tripStart: {daysBefore: 5}, tripEnd: {daysBefore: 0}, daily: {time: '21:15'}}).then(res => {
        expect(res.status).to.eq(200);
        expect(res.body.settings).to.deep.eq({
          ...hcm,
          tripTime: '07:30',
          tripStart: {enabled: true, daysBefore: 5},
          tripEnd: {enabled: true, daysBefore: 0},
          daily: {enabled: true, time: '21:15'},
        });
      });
      get(settingsUrl, token).its('body.configured').should('eq', true);
    });
  });

  it('rejects invalid settings', () => {
    signIn().then(({token}) => {
      for (const body of [{}, {push: true}, {timezone: 'Mars/Base'}, {tripTime: '8am'}, {tripStart: {daysBefore: 99}}, {tripEnd: {daysBefore: -1}}, {daily: {time: '24:00'}}, {daily: {enabled: 'yes'}}]) {
        put(settingsUrl, token, body).its('status').should('eq', 400);
      }
      get(settingsUrl, token).its('body.configured').should('eq', false);
    });
  });

  it('sends the trip start reminder at the reminder time of the user time zone, then the end and the daily one', () => {
    signIn().then(({token}) => {
      put(settingsUrl, token, hcm);
      saveTrip(token).then(tripId => {
        // 17 Dec 07:59 in Ho Chi Minh: three days before 20 Dec at 08:00 is not reached
        at('2026-12-17T00:59:00Z');
        list(token).its('total').should('eq', 0);
        // 08:00: due
        at('2026-12-17T01:00:00Z');
        list(token).then(body => {
          expect(body.total).to.eq(1);
          expect(body.unreadCount).to.eq(1);
          expect(body.items[0]).to.deep.include({type: 'trip_start', tripId, isRead: false});
          expect(body.items[0].data).to.deep.include({location: 'Đà Nẵng', startDate: '2026-12-20', daysBefore: 3});
        });

        // 20 Dec 20:00: the plan of the 21st with its activities
        at('2026-12-20T13:00:00Z');
        list(token, {type: 'daily_itinerary'}).then(body => {
          expect(body.items).to.have.length(1);
          expect(body.items[0].data).to.deep.include({date: '2026-12-21', dayNumber: 2, title: 'Day 2'});
          expect(body.items[0].data.activities).to.deep.eq(['Cầu Rồng', 'Bà Nà Hills']);
          expect(body.items[0].tripId).to.eq(tripId);
        });

        // 21 Dec 08:00: one day before the end date (22 Dec)
        at('2026-12-21T01:00:00Z');
        list(token, {type: 'trip_end'}).then(body => {
          expect(body.items).to.have.length(1);
          expect(body.items[0].data).to.deep.include({endDate: '2026-12-22', daysBefore: 1});
        });
        list(token).its('total').should('eq', 3);
      });
    });
  });

  it('never sends the same reminder twice', () => {
    signIn().then(({token}) => {
      put(settingsUrl, token, hcm);
      saveTrip(token);
      at('2026-12-17T02:00:00Z');
      list(token).its('total').should('eq', 1);
      for (let i = 0; i < 3; i++) {
        at(`2026-12-17T0${3 + i}:00:00Z`);
      }
      at('2026-12-18T02:00:00Z');
      list(token).its('total').should('eq', 1);
    });
  });

  it('reads the time in the zone of each user', () => {
    signIn().then(({token: tokyo}) => {
      signIn().then(({token: la}) => {
        put(settingsUrl, tokyo, {timezone: 'Asia/Tokyo', tripEnd: {enabled: false}, daily: {enabled: false}});
        put(settingsUrl, la, {timezone: 'America/Los_Angeles', tripEnd: {enabled: false}, daily: {enabled: false}});
        saveTrip(tokyo);
        saveTrip(la);
        // 16 Dec 23:00 UTC = 17 Dec 08:00 in Tokyo, 16 Dec 15:00 in Los Angeles
        at('2026-12-16T23:00:00Z');
        list(tokyo).its('items').should('have.length', 1);
        list(la).its('items').should('have.length', 0);
        // 17 Dec 16:00 UTC = 17 Dec 08:00 in Los Angeles
        at('2026-12-17T16:00:00Z');
        list(la).its('items').should('have.length', 1);
      });
    });
  });

  it('sends nothing for a reminder that is turned off', () => {
    signIn().then(({token}) => {
      put(settingsUrl, token, {...hcm, tripStart: {enabled: false}, tripEnd: {enabled: false}, daily: {enabled: false}});
      saveTrip(token);
      for (const when of ['2026-12-17T02:00:00Z', '2026-12-20T13:00:00Z', '2026-12-21T02:00:00Z']) {
        at(when);
      }
      list(token).its('total').should('eq', 0);
    });
  });

  it('reads, un-reads, deletes and clears; the badge follows', () => {
    signIn().then(({token}) => {
      put(settingsUrl, token, hcm);
      saveTrip(token);
      at('2026-12-17T02:00:00Z');
      at('2026-12-20T13:00:00Z');
      at('2026-12-21T02:00:00Z');
      get('/notifications/unread-count', token).its('body.unreadCount').should('eq', 3);
      list(token, {limit: 2}).then(page => {
        expect(page.items).to.have.length(2);
        expect(page.total).to.eq(3);
        const id = page.items[0].id as string;

        patch(`/notifications/${id}/read`, token).then(res => {
          expect(res.status).to.eq(200);
          expect(res.body.notification.isRead).to.eq(true);
          expect(res.body.unreadCount).to.eq(2);
        });
        list(token, {unread: 'true'}).its('items').should('have.length', 2);
        patch(`/notifications/${id}/unread`, token).its('body.unreadCount').should('eq', 3);

        del(`/notifications/${id}`, token).its('body.unreadCount').should('eq', 2);
        get('/notifications', token).its('body.total').should('eq', 2);
        del(`/notifications/${id}`, token).its('status').should('eq', 404);
      });

      post('/notifications/read-all', token).its('body.unreadCount').should('eq', 0);
      get('/notifications/unread-count', token).its('body.unreadCount').should('eq', 0);
      del('/notifications', token).its('status').should('eq', 200);
      list(token).its('total').should('eq', 0);
    });
  });

  it('does not bring a deleted reminder back at the next scheduler pass', () => {
    signIn().then(({token}) => {
      put(settingsUrl, token, hcm);
      saveTrip(token);
      at('2026-12-17T02:00:00Z');
      list(token).its('total').should('eq', 1);
      list(token).then(body => del(`/notifications/${body.items[0].id}`, token).its('status').should('eq', 200));
      list(token).its('total').should('eq', 0);
      at('2026-12-17T02:01:00Z');
      at('2026-12-18T02:00:00Z');
      list(token).its('total').should('eq', 0);
      get('/notifications/unread-count', token).its('body.unreadCount').should('eq', 0);

      // clearing the history does not bring anything back either
      at('2026-12-20T13:00:00Z');
      list(token).its('total').should('eq', 1);
      del('/notifications', token).its('status').should('eq', 200);
      at('2026-12-20T13:05:00Z');
      list(token).its('total').should('eq', 0);
    });
  });

  it('keeps notifications private to their owner', () => {
    signIn().then(({token: owner}) => {
      signIn().then(({token: other}) => {
        put(settingsUrl, owner, hcm);
        saveTrip(owner);
        at('2026-12-17T02:00:00Z');
        list(owner).then(body => {
          const id = body.items[0].id as string;
          list(other).its('items').should('have.length', 0);
          patch(`/notifications/${id}/read`, other).its('status').should('eq', 404);
          del(`/notifications/${id}`, other).its('status').should('eq', 404);
          post('/notifications/read-all', other).its('status').should('eq', 200);
          del('/notifications', other).its('status').should('eq', 200);
          // still there, still unread
          list(owner).its('items.0.isRead').should('eq', false);
        });
        patch('/notifications/not-an-id/read', owner).its('status').should('eq', 404);
        get('/notifications', owner, {type: 'spam'}).its('status').should('eq', 400);
      });
    });
  });

  it('removes the reminders of a deleted trip and sends none for it', () => {
    signIn().then(({token}) => {
      put(settingsUrl, token, hcm);
      saveTrip(token).then(tripId => {
        at('2026-12-17T02:00:00Z');
        list(token).its('total').should('eq', 1);
        del(`/trip-plan/${tripId}`, token).its('status').should('eq', 200);
        list(token).its('total').should('eq', 0);
        at('2026-12-20T13:00:00Z');
        list(token).its('total').should('eq', 0);
      });
    });
  });
});
