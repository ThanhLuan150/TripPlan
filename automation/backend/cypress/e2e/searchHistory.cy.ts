import {del, get, post, signIn} from '../support/api';

const search = (keyword: unknown, token?: string) => post('/search-history', token, {keyword});
const history = (token?: string, query: Record<string, string> = {}) => get('/search-history', token, query);
const words = (res: Cypress.Response<any>) => res.body.items.map((item: any) => item.keyword);

describe('Search history', () => {
  it('requires sign-in for every route (a visitor has no history)', () => {
    search('huế').its('status').should('eq', 401);
    history().its('status').should('eq', 401);
    del('/search-history').its('status').should('eq', 401);
    del('/search-history/64b0000000000000000000ff').its('status').should('eq', 401);
    history('not-a-token').its('status').should('eq', 401);
  });

  it('records keywords and lists them newest first, without repeating one', () => {
    signIn().then(({token}) => {
      history(token).its('body.items').should('have.length', 0);

      search('hà nội', token).its('status').should('eq', 200);
      search('  Đà   Nẵng ', token).its('status').should('eq', 200);
      search('Hà Giang', token).its('status').should('eq', 200);
      history(token).then(res => {
        expect(res.headers['cache-control']).to.contain('no-store');
        expect(words(res)).to.deep.eq(['Hà Giang', 'Đà Nẵng', 'hà nội']);
      });

      // searching it again (any case / accents) moves it to the top: one row per keyword
      search('HA NOI', token).its('status').should('eq', 200);
      history(token).then(res => expect(words(res)).to.deep.eq(['HA NOI', 'Hà Giang', 'Đà Nẵng']));
    });
  });

  it('refuses an empty or invalid keyword and stores nothing', () => {
    signIn().then(({token}) => {
      search('', token).its('status').should('eq', 400);
      search('    ', token).its('status').should('eq', 400);
      search('!!! ???', token).its('status').should('eq', 400);
      search(42, token).its('status').should('eq', 400);
      search(undefined, token).its('status').should('eq', 400);
      search('a'.repeat(101), token).its('status').should('eq', 400);
      history(token).its('body.items').should('have.length', 0);
    });
  });

  it('keeps only the newest 20 keywords', () => {
    signIn().then(({token}) => {
      for (let i = 1; i <= 22; i++) {
        search(`keyword ${i}`, token).its('status').should('eq', 200);
      }
      history(token).then(res => {
        expect(res.body.items).to.have.length(20);
        expect(words(res)[0]).to.eq('keyword 22');
        expect(words(res)).not.to.include('keyword 1');
      });
    });
  });

  it('never shows the history of another account', () => {
    signIn().then(owner => {
      signIn().then(other => {
        search('thừa thiên huế', owner.token).its('status').should('eq', 200);

        history(other.token).its('body.items').should('have.length', 0);
        // asking for another user's list changes nothing
        history(other.token, {userId: 'someone'}).its('body.items').should('have.length', 0);
        history(owner.token).then(res => expect(words(res)).to.deep.eq(['thừa thiên huế']));
      });
    });
  });

  it("removes one keyword, cannot remove somebody else's, and clears only its own history", () => {
    signIn().then(owner => {
      signIn().then(other => {
        search('hà nội', owner.token);
        search('cao bằng', owner.token);
        search('cao bằng', other.token);

        history(owner.token).then(res => {
          const target = res.body.items.find((item: any) => item.keyword === 'hà nội').id;
          const theirs = res.body.items.find((item: any) => item.keyword === 'cao bằng').id;

          del(`/search-history/${theirs}`, other.token).its('status').should('eq', 404);
          history(owner.token).its('body.items').should('have.length', 2);

          del(`/search-history/${target}`, owner.token).its('status').should('eq', 200);
          del(`/search-history/${target}`, owner.token).its('status').should('eq', 404);
          history(owner.token).then(after => expect(words(after)).to.deep.eq(['cao bằng']));
        });

        del('/search-history', owner.token).its('status').should('eq', 200);
        history(owner.token).its('body.items').should('have.length', 0);
        history(other.token).then(res => expect(words(res)).to.deep.eq(['cao bằng']));
        // clearing twice is harmless
        del('/search-history', owner.token).its('status').should('eq', 200);
      });
    });
  });

  it('answers 404 for a malformed id', () => {
    signIn().then(({token}) => {
      del('/search-history/not-an-id', token).its('status').should('eq', 404);
    });
  });
});
