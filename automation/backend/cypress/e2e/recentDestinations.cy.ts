import {del, get, post, signIn} from '../support/api';

const visit = (destination: unknown, token?: string) => post('/recent-destinations', token, {destination});
const recent = (token?: string, query: Record<string, string> = {}) => get('/recent-destinations', token, query);
const names = (res: Cypress.Response<any>) => res.body.items.map((item: any) => item.destination);

describe('Recent destinations', () => {
  it('requires sign-in for every route', () => {
    visit('Hà Nội').its('status').should('eq', 401);
    recent().its('status').should('eq', 401);
    del('/recent-destinations').its('status').should('eq', 401);
    del('/recent-destinations/64b0000000000000000000ff').its('status').should('eq', 401);
    recent('not-a-token').its('status').should('eq', 401);
  });

  it('records visits and lists them newest first, without repeating a place', () => {
    signIn().then(({token}) => {
      recent(token).its('body.items').should('have.length', 0);

      visit('Hà Nội', token).its('status').should('eq', 200);
      visit('Đà Nẵng', token).its('status').should('eq', 200);
      visit('Hà Giang', token).its('status').should('eq', 200);
      recent(token).then(res => {
        expect(res.headers['cache-control']).to.contain('no-store');
        expect(names(res)).to.deep.eq(['Hà Giang', 'Đà Nẵng', 'Hà Nội']);
      });

      // opening a place again moves it to the top (one row per place)
      visit('Hà Nội', token).its('status').should('eq', 200);
      recent(token).then(res => expect(names(res)).to.deep.eq(['Hà Nội', 'Hà Giang', 'Đà Nẵng']));
    });
  });

  it('refuses a destination that does not exist and stores nothing', () => {
    signIn().then(({token}) => {
      visit('Atlantis', token).its('status').should('eq', 404);
      visit('hà nội', token).its('status').should('eq', 404);
      visit(undefined, token).its('status').should('eq', 404);
      recent(token).its('body.items').should('have.length', 0);
    });
  });

  it('keeps only the newest 20 places', () => {
    const provinces = [
      'An Giang', 'Bạc Liêu', 'Bắc Giang', 'Bắc Kạn', 'Bắc Ninh', 'Bến Tre', 'Bình Dương', 'Bình Định', 'Bình Phước', 'Bình Thuận', 'Cà Mau',
      'Cao Bằng', 'Cần Thơ', 'Đà Nẵng', 'Đắk Lắk', 'Đắk Nông', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp', 'Gia Lai', 'Hà Giang', 'Hà Nam',
    ];
    signIn().then(({token}) => {
      provinces.forEach(place => visit(place, token).its('status').should('eq', 200));
      recent(token).then(res => {
        expect(res.body.items).to.have.length(20);
        expect(names(res)[0]).to.eq('Hà Nam');
        expect(names(res)).not.to.include('An Giang');
      });
    });
  });

  it('never shows the history of another account', () => {
    signIn().then(owner => {
      signIn().then(other => {
        visit('Thừa Thiên Huế', owner.token).its('status').should('eq', 200);

        recent(other.token).its('body.items').should('have.length', 0);
        // asking for another user's list changes nothing
        recent(other.token, {userId: 'someone'}).its('body.items').should('have.length', 0);
        recent(owner.token).then(res => expect(names(res)).to.deep.eq(['Thừa Thiên Huế']));
      });
    });
  });

  it('removes one entry, cannot remove somebody else\'s, and clears only its own history', () => {
    signIn().then(owner => {
      signIn().then(other => {
        visit('Hà Nội', owner.token);
        visit('Cao Bằng', owner.token);
        visit('Cao Bằng', other.token);

        recent(owner.token).then(res => {
          const target = res.body.items.find((item: any) => item.destination === 'Hà Nội').id;
          const theirs = res.body.items.find((item: any) => item.destination === 'Cao Bằng').id;

          del(`/recent-destinations/${theirs}`, other.token).its('status').should('eq', 404);
          recent(owner.token).its('body.items').should('have.length', 2);

          del(`/recent-destinations/${target}`, owner.token).its('status').should('eq', 200);
          del(`/recent-destinations/${target}`, owner.token).its('status').should('eq', 404);
          recent(owner.token).then(after => expect(names(after)).to.deep.eq(['Cao Bằng']));
        });

        del('/recent-destinations', owner.token).its('status').should('eq', 200);
        recent(owner.token).its('body.items').should('have.length', 0);
        recent(other.token).then(res => expect(names(res)).to.deep.eq(['Cao Bằng']));
        // clearing twice is harmless
        del('/recent-destinations', owner.token).its('status').should('eq', 200);
      });
    });
  });

  it('answers 404 for a malformed id', () => {
    signIn().then(({token}) => {
      del('/recent-destinations/not-an-id', token).its('status').should('eq', 404);
    });
  });
});
