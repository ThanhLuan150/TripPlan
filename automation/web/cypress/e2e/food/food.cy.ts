import {detail, dish, list, tofu} from '@/__tests__/fixtures/food';
import {callsTo, expectCall, mockApi, reply, signIn, t, visit} from '../../support/helpers';

// AI-010: menu photos, as a person uses them: upload one, watch it being read, look at the dishes and their warnings,
// save one and find it in the collection. The backend is mocked.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const BASE = '/food-intelligence';

const server = (extra: Record<string, unknown> = {}) => {
  let saved = false;
  const pho = () => dish({savedId: saved ? 's1' : null});
  return mockApi({
    [`GET ${BASE}/analyses`]: list({pages: 1}),
    [`POST ${BASE}/analyze`]: detail(),
    [`GET ${BASE}/analyses/m1`]: () => detail({dishes: [pho(), tofu]}),
    [`GET ${BASE}/analyses/m1/image`]: '',
    [`POST ${BASE}/dishes/p1/save`]: () => {
      saved = true;
      return {saved: {...pho(), dishId: 'p1'}};
    },
    [`GET ${BASE}/saved-dishes`]: () => ({dishes: saved ? [{...pho(), dishId: 'p1', createdAt: '2026-12-20T10:00:00.000Z'}] : []}),
    ...extra,
  });
};

const choosePhoto = () =>
  cy
    .findByLabelText(t('food.upload.choose'))
    .selectFile({contents: Cypress.Buffer.from(PNG, 'base64'), fileName: 'menu.png', mimeType: 'image/png'}, {force: true});

describe('food: menu analysis', () => {
  beforeEach(() => signIn());

  it('uploads a photo and shows the dishes with their warnings', () => {
    const calls = server();
    visit('/food');

    cy.findByRole('note').should('contain.text', t('food.disclaimer'));
    choosePhoto();
    cy.findByRole('img', {name: t('food.upload.preview')}).should('be.visible');
    cy.findByRole('slider', {name: t('food.upload.sides.top')}).invoke('val', 20).trigger('input');
    cy.findByRole('button', {name: t('food.upload.analyze')}).click();

    expectCall(calls, 'POST', `${BASE}/analyze`);
    cy.location('pathname').should('eq', '/food/analyses/m1');
    cy.findByRole('article', {name: 'Phở bò'}).within(() => {
      cy.contains(t('food.compatibility.conflict')).should('be.visible');
      cy.findByRole('region', {name: t('food.dish.listed')}).should('contain.text', 'beef').and('not.contain.text', 'fish sauce');
      cy.findByRole('region', {name: t('food.dish.inferred')}).should('contain.text', 'fish sauce');
    });
  });

  it('says why a photo could not be read', () => {
    server({[`POST ${BASE}/analyze`]: reply(422, {message: 'unreadable', code: 'MENU_UNREADABLE'})});
    visit('/food');

    choosePhoto();
    cy.findByRole('button', {name: t('food.upload.analyze')}).click();

    cy.findByRole('alert').should('contain.text', t('food.errors.unreadable'));
    cy.location('pathname').should('eq', '/food');
  });

  it('saves a dish and finds it in the collection', () => {
    const calls = server();
    visit('/food/analyses/m1');

    cy.findByRole('article', {name: 'Phở bò'}).findByRole('button', {name: t('food.dish.save')}).click();
    expectCall(calls, 'POST', `${BASE}/dishes/p1/save`);
    cy.findByRole('article', {name: 'Phở bò'}).findByRole('button', {name: t('food.dish.savedMark')}).should('be.visible');

    visit('/food/saved');
    cy.findByRole('article', {name: 'Phở bò'}).findByRole('button', {name: t('food.saved.remove')}).should('be.visible');
  });

  it('asks before deleting an analysis', () => {
    const calls = server({[`DELETE ${BASE}/analyses/m1`]: {}});
    visit('/food');

    cy.findAllByRole('button', {name: /20\/12\/2026/}).first().click();
    cy.findByRole('dialog').within(() => {
      cy.then(() => expect(callsTo(calls, 'DELETE', `${BASE}/analyses/m1`)).to.have.length(0));
      cy.findByRole('button', {name: t('food.history.deleteConfirm')}).click();
    });
    expectCall(calls, 'DELETE', `${BASE}/analyses/m1`);
  });
});
