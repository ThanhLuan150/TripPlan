import {mockModerationHistory} from '@/__tests__/fixtures/admin/data';
import {openAdmin} from '../../support/admin';
import {t} from '../../support/helpers';

const [decided, old] = mockModerationHistory;
const rows = () => cy.findByRole('table').findAllByRole('row');

describe('admin: moderation history', () => {
  it('lists the decided reports with reason, decision, admin and time', () => {
    openAdmin('/admin/moderation-history');

    rows().should('have.length', mockModerationHistory.length + 1);
    rows().eq(1).should('contain.text', decided.content).and('contain.text', decided.decidedBy!.name).and('contain.text', t('admin.status.rejected'));
  });

  it('shows "not recorded" for a decision made before the admin and time were stored', () => {
    openAdmin('/admin/moderation-history');

    rows().eq(2).should('contain.text', old.content).and('contain.text', t('admin.moderationHistory.unknownAdmin'));
  });

  it('opens the details of a report', () => {
    openAdmin('/admin/moderation-history');

    cy.findByRole('button', {name: t('admin.moderationHistory.open', {name: decided.content})}).click();

    cy.findByRole('dialog').should('contain.text', decided.details!).and('contain.text', decided.decidedBy!.name);
    cy.findByRole('dialog').findByRole('link', {name: t('admin.moderationHistory.openPost')}).should('have.attr', 'href', '/trip/trip-9');
  });
});
