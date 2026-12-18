import {tripDetail, trips} from '../../support/fixtures';
import {expectCall, expectNoCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

const noSpending = {currency: 'VND', count: 0, total: 0, budget: null, remaining: null, percentUsed: null, status: 'none', comparison: [], byCategory: [], byDay: []};
const api = {
  'GET /trip-plan/get-trip/t1': {tripDatas: tripDetail},
  'GET /trip-plan/get-trip': {dataTrip: trips},
  'GET /trip-plan/t1/expenses': {currency: 'VND', total: 0, expenses: []},
  'GET /trip-plan/t1/expenses/summary': noSpending,
  // the weather widget (TRIP-005) is not what these specs are about: a trip without a known place shows no forecast and no error
  'GET /trip-plan/t1/weather': {weather: {available: false, reason: 'NO_LOCATION', provider: {name: 'Open-Meteo', url: 'https://open-meteo.com/'}, location: null, range: null, today: null, days: []}},
};

// value of a stat card ("challenges", "points earned", "days")
const stat = (labelKey: string) => cy.findByText(t(labelKey)).prev();

describe('trip detail', () => {
  beforeEach(() => {
    signIn();
  });

  it('shows the trip, its progress and the first day', () => {
    mockApi(api);
    visit('/assistant/trips/t1');

    cy.findByRole('heading', {name: 'Lâm Đồng'}).should('be.visible');
    cy.findByText('2/3/2026 - 3/3/2026').should('be.visible');
    stat('trips.detail.challenges').should('have.text', '1/3');
    stat('trips.detail.pointsEarned').should('have.text', '20/110');
    stat('trips.detail.days').should('have.text', '2');
    // day 1 is open: its challenges and costs; day 2 is closed
    cy.findByText('Chụp ảnh Hồ Xuân Hương').should('be.visible');
    cy.findByText('200.000 VND').should('be.visible');
    cy.findByText('Leo núi Langbiang').should('not.exist');
  });

  it('opens and closes the days', () => {
    mockApi(api);
    visit('/assistant/trips/t1');
    const day2 = () => cy.findByRole('button', {name: /Langbiang/});

    day2().should('have.attr', 'aria-expanded', 'false');
    day2().click();
    day2().should('have.attr', 'aria-expanded', 'true');
    cy.findByText('Leo núi Langbiang').should('be.visible');
    cy.findByText(t('trips.detail.other')).should('be.visible');

    cy.findByRole('button', {name: /Trung tâm Đà Lạt/}).click();
    cy.findByText('Chụp ảnh Hồ Xuân Hương').should('not.exist');
  });

  it('a completed challenge shows its photo and cannot be retaken', () => {
    mockApi(api);
    visit('/assistant/trips/t1');

    cy.findByRole('img', {name: 'Chụp ảnh Hồ Xuân Hương'}).should('exist').closest('button').should('be.disabled');
  });

  it('a challenge not done yet offers to add a photo', () => {
    mockApi(api);
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.detail.addPhoto')}).should('be.visible');
    cy.findByText(t('trips.detail.todo')).should('be.visible');
    cy.findByText(t('trips.detail.done')).should('be.visible');
  });

  it('links to the map and back to the list', () => {
    mockApi(api);
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.detail.viewMap')}).click();
    cy.location('pathname').should('eq', '/assistant/trips/t1/map');
  });

  it('the back arrow returns to the list', () => {
    mockApi(api);
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.detail.backToList')}).click();

    cy.location('pathname').should('eq', '/assistant/trips');
  });

  it('offers to go back to the list when the trip cannot be loaded', () => {
    mockApi({'GET /trip-plan/get-trip/t1': reply(404), 'GET /trip-plan/get-trip': {dataTrip: trips}});
    visit('/assistant/trips/t1');

    // the app retries a failed request before giving up
    cy.findByText(t('trips.detail.loadFailed'), {timeout: 20_000}).should('be.visible');
    cy.findByRole('button', {name: t('trips.detail.backToList')}).click();

    cy.location('pathname').should('eq', '/assistant/trips');
  });

  it('adds the trip to the favorites from the detail page, then removes it', () => {
    let favorites: unknown[] = [];
    const calls = mockApi({
      ...api,
      'GET /trip-plan/favorites': () => ({dataTrip: favorites}),
      'POST /trip-plan/t1/favorite': () => {
        favorites = [trips[0]];
        return {isFavorite: true};
      },
      'DELETE /trip-plan/t1/favorite': () => {
        favorites = [];
        return {isFavorite: false};
      },
    });
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.list.favorite')}).should('have.attr', 'aria-pressed', 'false').click();
    expectCall(calls, 'POST', '/trip-plan/t1/favorite');
    cy.findByRole('button', {name: t('trips.list.unfavorite')}).should('have.attr', 'aria-pressed', 'true').click();
    expectCall(calls, 'DELETE', '/trip-plan/t1/favorite');
    cy.findByRole('button', {name: t('trips.list.favorite')}).should('have.attr', 'aria-pressed', 'false');
  });

  it('exports the trip as a PDF', () => {
    const calls = mockApi({...api, 'GET /trip-plan/t1/export-pdf': '%PDF-1.3'});
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.detail.exportPdf')}).click();

    expectCall(calls, 'GET', '/trip-plan/t1/export-pdf').its('query.lang').should('eq', 'vi');
    cy.findByRole('button', {name: t('trips.detail.exportPdf')}).should('be.enabled');
    cy.findByText(t('trips.detail.exportPdfFailed')).should('not.exist');
  });

  it('shares the trip: turns the link on and shows it, then turns it off', () => {
    const off = {isShared: false, permission: null, shareToken: null, sharedAt: null};
    const on = {isShared: true, permission: 'view', shareToken: 'tok123', sharedAt: '2026-01-01'};
    const calls = mockApi({
      ...api,
      'GET /trip-plan/t1/share': off,
      'POST /trip-plan/t1/share': on,
      'DELETE /trip-plan/t1/share': off,
    });
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.share.open')}).click();
    cy.findByText(t('trips.share.statusOff')).should('be.visible');
    cy.findByRole('switch').click();
    expectCall(calls, 'POST', '/trip-plan/t1/share');
    cy.location('origin').then(origin =>
      cy.findByLabelText(t('trips.share.linkLabel')).should('have.value', `${origin}/shared/tok123`),
    );
    cy.findByText(t('trips.share.permissionView')).should('be.visible');

    cy.findByRole('switch').click();
    expectCall(calls, 'DELETE', '/trip-plan/t1/share');
    cy.findByLabelText(t('trips.share.linkLabel')).should('not.exist');
    cy.findByText(t('trips.share.statusOff')).should('be.visible');
  });

  it('shows who can see the trip and lets the owner change it', () => {
    const calls = mockApi({
      ...api,
      'GET /trip-plan/t1/visibility': {visibility: 'private'},
      'PUT /trip-plan/t1/visibility': (call: {body: {visibility: string}}) => ({visibility: call.body.visibility}),
    });
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.visibility.change')}).as('visibility').should('contain.text', t('trips.visibility.private'));

    // going public asks first: cancelling changes nothing
    cy.get('@visibility').click();
    cy.findByText(t('trips.visibility.confirmPublicTitle')).should('be.visible');
    cy.findByRole('button', {name: t('common.cancel')}).click();
    cy.findByText(t('trips.visibility.confirmPublicTitle')).should('not.exist');
    cy.then(() => expectNoCall(calls, 'PUT'));

    cy.get('@visibility').click();
    cy.findByRole('button', {name: t('trips.visibility.confirmPublicAction')}).click();
    cy.then(() => expect(calls.find(c => c.method === 'PUT')?.body).to.deep.eq({visibility: 'public'}));
    cy.get('@visibility').should('contain.text', t('trips.visibility.public'));

    // going private needs no question
    cy.get('@visibility').click();
    cy.get('@visibility').should('contain.text', t('trips.visibility.private'));
  });

  it('adds, edits and deletes a personal note on the trip', () => {
    let notes: unknown[] = [{_id: 'n1', tripId: 't1', content: 'Pack a coat', createdAt: '2026-03-02T09:00:00.000Z', updatedAt: '2026-03-02T09:00:00.000Z'}];
    const calls = mockApi({
      ...api,
      'GET /trip-plan/t1/notes': () => ({notes}),
      'POST /trip-plan/t1/notes': (call: {body: {content: string}}) => {
        const note = {_id: 'n2', tripId: 't1', content: call.body.content, createdAt: '2026-03-03T09:00:00.000Z', updatedAt: '2026-03-03T09:00:00.000Z'};
        notes = [note, ...notes];
        return {note};
      },
      'PUT /trip-plan/t1/notes/n1': (call: {body: {content: string}}) => {
        notes = notes.map((n: any) => (n._id === 'n1' ? {...n, content: call.body.content} : n));
        return {note: notes.find((n: any) => n._id === 'n1')};
      },
      'DELETE /trip-plan/t1/notes/n1': () => {
        notes = notes.filter((n: any) => n._id !== 'n1');
        return {message: 'ok'};
      },
    });
    visit('/assistant/trips/t1');

    cy.findByText('Pack a coat').should('be.visible');

    // validation: an empty note is not sent
    cy.findByRole('button', {name: t('trips.notes.add')}).click();
    cy.findByRole('alert').should('contain.text', t('trips.notes.required'));
    cy.then(() => expectNoCall(calls, 'POST'));

    // add
    cy.findByRole('textbox', {name: t('trips.notes.placeholder')}).type('Rent a scooter');
    cy.findByRole('button', {name: t('trips.notes.add')}).click();
    expectCall(calls, 'POST', '/trip-plan/t1/notes').its('body').should('deep.eq', {content: 'Rent a scooter'});
    cy.findByText('Rent a scooter').should('be.visible');

    // edit
    cy.findAllByRole('button', {name: t('trips.notes.edit')}).last().click();
    cy.findByDisplayValue('Pack a coat').clear().type('Pack two coats');
    cy.findByRole('button', {name: t('trips.notes.save')}).click();
    expectCall(calls, 'PUT', '/trip-plan/t1/notes/n1').its('body').should('deep.eq', {content: 'Pack two coats'});
    cy.findByText('Pack two coats').should('be.visible');

    // delete asks first
    cy.findAllByRole('button', {name: t('trips.notes.remove')}).last().click();
    cy.findByRole('button', {name: t('common.cancel')}).click();
    cy.then(() => expectNoCall(calls, 'DELETE'));
    cy.findAllByRole('button', {name: t('trips.notes.remove')}).last().click();
    cy.findByRole('dialog').findByRole('button', {name: t('common.delete')}).click();
    expectCall(calls, 'DELETE', '/trip-plan/t1/notes/n1');
    cy.findByText('Pack two coats').should('not.exist');
    cy.findByText('Rent a scooter').should('be.visible');
  });

  describe('AI edit', () => {
    const proposal = {
      id: 'p1',
      days: [
      {
        title: 'Ngày 1 mới',
        activities: [{name_location: 'Quán cà phê Mê Linh', challenge_summary: 'Uống cà phê', level_of_difficult: 20}],
        transportCost: 1,
        foodCost: 2,
        otherCost: 3,
      },
      ],
    };
    const ask = () => {
      cy.findByRole('textbox', {name: t('trips.aiEdit.placeholder')}).type('Thêm quán cà phê');
      cy.findByRole('button', {name: t('trips.aiEdit.ask')}).click();
    };

    it('asks for text, previews the proposal and saves only on Accept', () => {
      const calls = mockApi({
        ...api,
        'GET /trip-plan/t1/notes': {notes: []},
        'POST /trip-plan/t1/ai-edit': {proposal},
        'POST /trip-plan/t1/ai-edit/apply': {message: 'ok'},
        'DELETE /trip-plan/t1/ai-edit/p1': {message: 'ok'},
      });
      visit('/assistant/trips/t1');

      // an empty request is not sent
      cy.findByRole('button', {name: t('trips.aiEdit.ask')}).click();
      cy.findByRole('alert').should('contain.text', t('trips.aiEdit.required'));
      cy.then(() => expectNoCall(calls, 'POST'));

      ask();
      expectCall(calls, 'POST', '/trip-plan/t1/ai-edit').its('body').should('deep.eq', {instruction: 'Thêm quán cà phê'});
      cy.findByText('Quán cà phê Mê Linh').should('be.visible');
      cy.then(() => expectNoCall(calls, 'POST', '/trip-plan/t1/ai-edit/apply'));

      cy.findByRole('button', {name: t('trips.aiEdit.accept')}).click();
      expectCall(calls, 'POST', '/trip-plan/t1/ai-edit/apply').its('body').should('deep.eq', {proposalId: 'p1'});
      cy.findByText(t('trips.aiEdit.applied')).should('be.visible');
    });

    it('Reject keeps the itinerary: nothing is saved', () => {
      const calls = mockApi({...api, 'GET /trip-plan/t1/notes': {notes: []},
        'POST /trip-plan/t1/ai-edit': {proposal},
        'DELETE /trip-plan/t1/ai-edit/p1': {message: 'ok'},
      });
      visit('/assistant/trips/t1');

      ask();
      cy.findByRole('button', {name: t('trips.aiEdit.reject')}).click();
      expectCall(calls, 'DELETE', '/trip-plan/t1/ai-edit/p1');

      cy.findByText('Quán cà phê Mê Linh').should('not.exist');
      cy.then(() => expectNoCall(calls, 'POST', '/trip-plan/t1/ai-edit/apply'));
    });

    it('tells the user when the AI fails and shows no preview', () => {
      mockApi({
        ...api,
        'GET /trip-plan/t1/notes': {notes: []},
        'POST /trip-plan/t1/ai-edit': reply(502, {message: 'bad', code: 'AI_INVALID_RESPONSE'}),
      });
      visit('/assistant/trips/t1');

      ask();

      cy.findByText(t('trips.aiEdit.invalid')).should('be.visible');
      cy.findByText(t('trips.aiEdit.previewTitle')).should('not.exist');
    });
  });

  describe('AI budget estimate', () => {
    const estimate = {
      id: 'e1',
      isEstimate: true,
      currency: 'VND',
      travelers: 2,
      spendingLevel: 'moderate',
      categories: [
        {key: 'accommodation', amount: 1000000, note: 'Khách sạn 3 sao'},
        {key: 'food', amount: 500000, note: ''},
        {key: 'transport', amount: 300000, note: ''},
        {key: 'activities', amount: 200000, note: ''},
        {key: 'other', amount: 100000, note: ''},
      ],
      total: 2100000,
      assumptions: ['Ăn quán địa phương'],
      source: 'ai',
      updatedAt: '2026-03-01T00:00:00.000Z',
    };
    const base = {...api, 'GET /trip-plan/t1/notes': {notes: []}};

    it('is labelled as an estimate, asks the AI and shows categories, total and assumptions', () => {
      const calls = mockApi({
        ...base,
        'GET /trip-plan/t1/budget-estimate': {estimate: null},
        'POST /trip-plan/t1/budget-estimate': {estimate},
      });
      visit('/assistant/trips/t1');

      cy.findByText(t('trips.budget.notExpense')).should('be.visible');
      cy.findByText(t('trips.budget.empty')).should('be.visible');

      cy.findByLabelText(t('trips.budget.travelers')).clear().type('2');
      cy.findByRole('radio', {name: t('trips.budget.levels.premium')}).click();
      cy.findByRole('button', {name: t('trips.budget.estimate')}).click();
      expectCall(calls, 'POST', '/trip-plan/t1/budget-estimate').its('body').should('deep.eq', {travelers: 2, spendingLevel: 'premium'});

      cy.findByText(t('trips.budget.categories.accommodation')).should('be.visible');
      cy.findByText('Ăn quán địa phương').should('be.visible');
      cy.findByTestId('budget-total').should('have.text', '2.100.000 VND');
    });

    it('lets the user adjust the amounts and saves the new total', () => {
      const calls = mockApi({
        ...base,
        'GET /trip-plan/t1/budget-estimate': {estimate},
        'PUT /trip-plan/t1/budget-estimate': {estimate: {...estimate, total: 2600000, source: 'manual'}},
      });
      visit('/assistant/trips/t1');

      cy.findByRole('button', {name: t('trips.budget.edit')}).click();
      cy.findByLabelText(t('trips.budget.categories.food')).clear().type('1000000');
      cy.findByTestId('budget-total').should('have.text', '2.600.000 VND');
      cy.findByRole('button', {name: t('trips.budget.save')}).click();

      expectCall(calls, 'PUT', '/trip-plan/t1/budget-estimate');
      cy.findByText(t('trips.budget.updated')).should('be.visible');
      cy.findByText(t('trips.budget.edited')).should('be.visible');
    });

    it('does not ask the AI for an invalid number of people, and tells the user when the AI answers badly', () => {
      const calls = mockApi({
        ...base,
        'GET /trip-plan/t1/budget-estimate': {estimate: null},
        'POST /trip-plan/t1/budget-estimate': reply(502, {message: 'bad', code: 'AI_INVALID_RESPONSE'}),
      });
      visit('/assistant/trips/t1');

      cy.findByLabelText(t('trips.budget.travelers')).clear().type('0');
      cy.findByRole('button', {name: t('trips.budget.estimate')}).click();
      cy.findByText(t('trips.budget.travelersInvalid', {max: 1000})).should('be.visible');
      cy.then(() => expectNoCall(calls, 'POST', '/trip-plan/t1/budget-estimate'));

      cy.findByLabelText(t('trips.budget.travelers')).clear().type('2');
      cy.findByRole('button', {name: t('trips.budget.estimate')}).click();
      cy.findByText(t('trips.budget.invalid')).should('be.visible');
      cy.findByTestId('budget-total').should('not.exist');
    });
  });

  describe('AI regeneration of one day', () => {
    const act = (name: string, extra = {}) => ({name_location: name, challenge_summary: 'Mô tả', level_of_difficult: 20, ...extra});
    const regen = {
      proposal: {
        id: 'dp1',
        dayId: 'd1',
        day: {title: 'Ngày mới', activities: [act('Chợ Bến Thành'), act('Bảo tàng Mỹ thuật')], transportCost: 1, foodCost: 2, otherCost: 0},
      },
      current: {id: 'd1', day: 1, title: 'Ngày cũ', activities: [act('Chợ Bến Thành')], transportCost: 1, foodCost: 1, otherCost: 0},
    };
    const dayTrip = {
      ...tripDetail,
      dataTripDays: [
        {...tripDetail.dataTripDays[0], _id: 'd1', challenges: [{_id: 'g1', challengeSummary: 'x', nameLocation: 'Chợ Bến Thành', points: 10}]},
        {...tripDetail.dataTripDays[1], _id: 'd2'},
      ],
    };
    const base = {
      ...api,
      'GET /trip-plan/get-trip/t1': {tripDatas: dayTrip},
      'GET /trip-plan/t1/notes': {notes: []},
      'GET /trip-plan/t1/budget-estimate': {estimate: null},
    };
    const start = () => cy.findByRole('button', {name: t('trips.dayRegen.regenerate')}).click();

    it('shows the current and the proposed day, and saves nothing until Accept', () => {
      const calls = mockApi({...base, 'POST /trip-plan/t1/day-regeneration': regen});
      visit('/assistant/trips/t1');

      cy.findByRole('textbox', {name: t('trips.dayRegen.placeholder')}).type('more food');
      start();
      expectCall(calls, 'POST', '/trip-plan/t1/day-regeneration').its('body').should('deep.eq', {dayId: 'd1', instruction: 'more food'});

      cy.findByText(t('trips.dayRegen.previewTitle')).should('be.visible');
      cy.findByText('Ngày cũ').should('be.visible');
      cy.findByText('Ngày mới').should('be.visible');
      cy.findByText('Bảo tàng Mỹ thuật').should('be.visible');
      cy.then(() => expectNoCall(calls, 'POST', '/trip-plan/t1/day-regeneration/apply'));
    });

    it('Accept sends only the proposal id and confirms', () => {
      const calls = mockApi({
        ...base,
        'POST /trip-plan/t1/day-regeneration': regen,
        'POST /trip-plan/t1/day-regeneration/apply': {message: 'ok'},
      });
      visit('/assistant/trips/t1');

      start();
      cy.findByRole('button', {name: t('trips.dayRegen.accept')}).click();

      expectCall(calls, 'POST', '/trip-plan/t1/day-regeneration/apply').its('body').should('deep.eq', {proposalId: 'dp1'});
      cy.findByText(t('trips.dayRegen.applied')).should('be.visible');
    });

    it('Reject keeps the itinerary and never applies', () => {
      const calls = mockApi({
        ...base,
        'POST /trip-plan/t1/day-regeneration': regen,
        'DELETE /trip-plan/t1/day-regeneration/dp1': {message: 'gone'},
      });
      visit('/assistant/trips/t1');

      start();
      cy.findByRole('button', {name: t('trips.dayRegen.reject')}).click();

      expectCall(calls, 'DELETE', '/trip-plan/t1/day-regeneration/dp1');
      cy.findByText(t('trips.dayRegen.rejected')).should('be.visible');
      cy.findByText(t('trips.dayRegen.previewTitle')).should('not.exist');
      cy.then(() => expectNoCall(calls, 'POST', '/trip-plan/t1/day-regeneration/apply'));
    });

    it('tells the user when the AI returns an empty day, and shows no preview', () => {
      mockApi({...base, 'POST /trip-plan/t1/day-regeneration': reply(502, {message: 'x', code: 'AI_EMPTY_DAY'})});
      visit('/assistant/trips/t1');

      start();

      cy.findByText(t('trips.dayRegen.empty')).should('be.visible');
      cy.findByText(t('trips.dayRegen.previewTitle')).should('not.exist');
    });
  });

  describe('AI route optimization', () => {
    const place = (n: number, name: string) => ({_id: `r${n}`, challengeSummary: name, nameLocation: name, points: 10});
    const routeTrip = {
      ...tripDetail,
      dataTripDays: [
        {...tripDetail.dataTripDays[0], _id: 'd1', challenges: [place(1, 'Chợ Bến Thành'), place(2, 'Dinh Độc Lập'), place(3, 'Nhà thờ Đức Bà')]},
        {...tripDetail.dataTripDays[1], _id: 'd2'},
      ],
    };
    const pl = (id: string, name: string) => ({id, name, location: null});
    const proposal = {
      dayId: 'd1',
      source: 'road',
      missingCoordinates: [],
      current: {distance: 5000, duration: 3600},
      proposed: {distance: 3000, duration: 1800},
      currentOrder: [pl('r1', 'Chợ Bến Thành'), pl('r2', 'Dinh Độc Lập'), pl('r3', 'Nhà thờ Đức Bà')],
      proposedOrder: [pl('r1', 'Chợ Bến Thành'), pl('r3', 'Nhà thờ Đức Bà'), pl('r2', 'Dinh Độc Lập')],
      improved: true,
      proposalId: 'rp1',
    };
    const base = {
      ...api,
      'GET /trip-plan/get-trip/t1': {tripDatas: routeTrip},
      'GET /trip-plan/t1/notes': {notes: []},
      'GET /trip-plan/t1/budget-estimate': {estimate: null},
    };

    it('shows the current and the suggested order with distances, and saves nothing until Accept', () => {
      const calls = mockApi({...base, 'POST /trip-plan/t1/route-optimization': proposal});
      visit('/assistant/trips/t1');

      cy.findByRole('button', {name: t('trips.route.optimize')}).click();
      expectCall(calls, 'POST', '/trip-plan/t1/route-optimization').its('body').should('deep.eq', {dayId: 'd1'});

      cy.findByText(t('trips.route.proposed')).should('be.visible');
      cy.findByText(t('trips.route.current')).should('be.visible');
      cy.contains('5 km').should('be.visible');
      cy.contains('3 km').should('be.visible');
      cy.then(() => expectNoCall(calls, 'POST', '/trip-plan/t1/route-optimization/apply'));
    });

    it('Accept sends only the proposal id and confirms', () => {
      const calls = mockApi({
        ...base,
        'POST /trip-plan/t1/route-optimization': proposal,
        'POST /trip-plan/t1/route-optimization/apply': {message: 'ok'},
      });
      visit('/assistant/trips/t1');

      cy.findByRole('button', {name: t('trips.route.optimize')}).click();
      cy.findByRole('button', {name: t('trips.route.accept')}).click();

      expectCall(calls, 'POST', '/trip-plan/t1/route-optimization/apply').its('body').should('deep.eq', {proposalId: 'rp1'});
      cy.findByText(t('trips.route.applied')).should('be.visible');
    });

    it('Reject keeps the itinerary and never applies', () => {
      const calls = mockApi({
        ...base,
        'POST /trip-plan/t1/route-optimization': proposal,
        'DELETE /trip-plan/t1/route-optimization/rp1': {message: 'gone'},
      });
      visit('/assistant/trips/t1');

      cy.findByRole('button', {name: t('trips.route.optimize')}).click();
      cy.findByRole('button', {name: t('trips.route.reject')}).click();

      expectCall(calls, 'DELETE', '/trip-plan/t1/route-optimization/rp1');
      cy.findByText(t('trips.route.rejected')).should('be.visible');
      cy.findByText(t('trips.route.proposed')).should('not.exist');
      cy.then(() => expectNoCall(calls, 'POST', '/trip-plan/t1/route-optimization/apply'));
    });

    it('tells the user when too few places have a position', () => {
      mockApi({...base, 'POST /trip-plan/t1/route-optimization': reply(400, {message: 'x', code: 'ROUTE_NOT_ENOUGH_COORDINATES'})});
      visit('/assistant/trips/t1');

      cy.findByRole('button', {name: t('trips.route.optimize')}).click();
      cy.findByText(t('trips.route.notEnough')).should('be.visible');
    });
  });

  it('tells the user when the PDF cannot be created', () => {
    mockApi({...api, 'GET /trip-plan/t1/export-pdf': reply(500)});
    visit('/assistant/trips/t1');

    cy.findByRole('button', {name: t('trips.detail.exportPdf')}).click();

    cy.findByText(t('trips.detail.exportPdfFailed')).should('be.visible');
  });
});
