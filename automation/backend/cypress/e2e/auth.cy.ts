import {PASSWORD, forge, get, makeUser, post, signIn, stored, update} from '../support/api';

const newAccount = () => {
  const n = Math.random().toString(36).slice(2, 10);
  return {username: `New${n}`, email: `new${n}@example.com`, password: PASSWORD, confirmPassword: PASSWORD};
};

describe('health', () => {
  it('reports the database as connected', () => {
    get('/health').then(res => {
      expect(res.status).to.eq(200);
      expect(res.body).to.deep.eq({status: 'ok', db: 'connected'});
    });
  });

  it('answers unknown routes with a JSON 404', () => {
    get('/nope').then(res => {
      expect(res.status).to.eq(404);
      expect(res.body.message).to.be.a('string').and.not.be.empty;
    });
  });
});

describe('register -> login', () => {
  it('completes the whole sign-up', () => {
    const body = newAccount();
    post('/auth/register', undefined, body).then(reg => {
      expect(reg.status).to.eq(200);
      expect(reg.body.email).to.eq(body.email);
    });

    // usable at once: no e-mail code, nothing is sent and nothing is stored
    stored(body.email.toLowerCase()).then(user => {
      expect(user.code ?? '').to.eq('');
      get('/__test/external').its('body.mails').then(mails => expect((mails as {email: string}[]).some(m => m.email === body.email)).to.eq(false));
    });

    post('/auth/login', undefined, {username: body.username.toLowerCase(), password: PASSWORD}).then(login => {
      expect(login.status).to.eq(200);
      expect(login.body.accessToken).to.be.a('string');
      expect(login.body.data.email).to.eq(body.email.toLowerCase());
    });
  });

  it('never sends private fields back', () => {
    makeUser().then(user => {
      post('/auth/login', undefined, {username: user.username, password: PASSWORD}).then(res => {
        ['password', 'refreshToken', 'code', '_id', 'isActive'].forEach(key => expect(res.body.data).not.to.have.property(key));
      });
    });
  });

  it('rejects missing fields and a mismatched confirmation', () => {
    post('/auth/register', undefined, {username: 'x'}).its('status').should('eq', 401);
    post('/auth/register', undefined, {...newAccount(), confirmPassword: 'different'}).its('status').should('eq', 401);
  });

  it('rejects a taken username or email', () => {
    makeUser().then(taken => {
      post('/auth/register', undefined, {...newAccount(), email: taken.email}).then(res => {
        expect(res.status).to.eq(401);
        expect(res.body.field).to.eq('email');
      });
      post('/auth/register', undefined, {...newAccount(), username: taken.username}).then(res => {
        expect(res.status).to.eq(401);
        expect(res.body.field).to.eq('username');
      });
    });
  });

  it('has no e-mail confirmation routes any more', () => {
    post('/auth/confirm-account', undefined, {email: 'a@b.co', code: '123456'}).its('status').should('eq', 404);
    post('/auth/refresh-verification', undefined, {email: 'a@b.co'}).its('status').should('eq', 404);
  });
});

describe('login', () => {
  it('rejects an unknown user and a wrong password', () => {
    post('/auth/login', undefined, {username: 'ghost', password: PASSWORD}).its('status').should('eq', 404);
    makeUser().then(user => {
      post('/auth/login', undefined, {username: user.username, password: 'wrong-password'}).then(res => {
        expect(res.status).to.eq(401);
        expect(res.body.message).to.eq('Incorrect password');
      });
    });
  });

  it('blocks suspended and deleted accounts', () => {
    makeUser({isActive: 'suspended', suspendReason: 'spam'}).then(user => {
      post('/auth/login', undefined, {username: user.username, password: PASSWORD}).then(res => {
        expect(res.status).to.eq(403);
        expect(res.body.reason).to.eq('spam');
      });
    });
    makeUser({isActive: 'delete'}).then(user => {
      post('/auth/login', undefined, {username: user.username, password: PASSWORD}).its('status').should('eq', 400);
    });
  });
});

describe('password reset', () => {
  const tokenOf = (email: string) =>
    get('/__test/external').then(res => {
      const mails = (res.body.mails as {email: string; link: string}[]).filter(m => m.email === email);
      return new URL(mails[mails.length - 1].link);
    });

  it('e-mails a one-time link, then sets the new password with it', () => {
    signIn().then(({user}) => {
      post('/auth/forgot-password', undefined, {email: user.email}).its('status').should('eq', 200);

      tokenOf(user.email).then(link => {
        expect(link.pathname).to.eq('/new-password');
        const token = link.searchParams.get('token') as string;
        expect(token).to.match(/^[0-9a-f]{64}$/);

        // only a hash of the token is stored, never the token itself
        stored(user.id).then(doc => {
          expect(doc.resetTokenHash).to.be.a('string').and.not.eq(token);
          expect(JSON.stringify(doc)).not.to.contain(token);
        });

        // no token, a wrong token and a different confirmation do nothing
        post('/auth/reset-password', undefined, {password: 'newpass99', confirmPassword: 'newpass99'}).its('status').should('eq', 401);
        post('/auth/reset-password', undefined, {token: 'f'.repeat(64), password: 'newpass99', confirmPassword: 'newpass99'}).its('status').should('eq', 401);
        post('/auth/reset-password', undefined, {token: {$ne: ''}, password: 'newpass99', confirmPassword: 'newpass99'}).its('status').should('eq', 401);
        post('/auth/reset-password', undefined, {token, password: 'newpass99', confirmPassword: 'other'}).its('status').should('eq', 401);

        post('/auth/reset-password', undefined, {token, password: 'newpass99', confirmPassword: 'newpass99'}).its('status').should('eq', 200);

        // the link works once
        post('/auth/reset-password', undefined, {token, password: 'another99', confirmPassword: 'another99'}).its('status').should('eq', 401);
      });

      post('/auth/login', undefined, {username: user.username, password: PASSWORD}).its('status').should('eq', 401);
      post('/auth/login', undefined, {username: user.username, password: 'newpass99'}).its('status').should('eq', 200);
    });
  });

  it('a new request makes the earlier link useless', () => {
    signIn().then(({user}) => {
      post('/auth/forgot-password', undefined, {email: user.email});
      tokenOf(user.email).then(first => {
        post('/auth/forgot-password', undefined, {email: user.email});
        tokenOf(user.email).then(second => {
          expect(second.searchParams.get('token')).not.to.eq(first.searchParams.get('token'));
          post('/auth/reset-password', undefined, {token: first.searchParams.get('token'), password: 'newpass99', confirmPassword: 'newpass99'}).its('status').should('eq', 401);
          post('/auth/reset-password', undefined, {token: second.searchParams.get('token'), password: 'newpass99', confirmPassword: 'newpass99'}).its('status').should('eq', 200);
        });
      });
    });
  });

  it('refuses an expired link', () => {
    signIn().then(({user}) => {
      post('/auth/forgot-password', undefined, {email: user.email});
      tokenOf(user.email).then(link => {
        update(user.id, {resetPasswordExpires: new Date(Date.now() - 1000).toISOString()});
        post('/auth/reset-password', undefined, {token: link.searchParams.get('token'), password: 'newpass99', confirmPassword: 'newpass99'}).its('status').should('eq', 401);
      });
    });
  });

  it('signs the user out everywhere when the password changes', () => {
    signIn().then(({user}) => {
      post('/auth/forgot-password', undefined, {email: user.email});
      tokenOf(user.email).then(link => {
        post('/auth/reset-password', undefined, {token: link.searchParams.get('token'), password: 'newpass99', confirmPassword: 'newpass99'}).its('status').should('eq', 200);
        stored(user.id).then(doc => {
          expect(doc.refreshToken || '').to.eq('');
          expect(doc.resetTokenHash || '').to.eq('');
        });
      });
    });
  });

  it('refuses unknown and inactive accounts', () => {
    post('/auth/forgot-password', undefined, {email: 'ghost@example.com'}).its('status').should('eq', 401);
    makeUser({isActive: 'notActive'}).then(u => post('/auth/forgot-password', undefined, {email: u.email}).its('status').should('eq', 401));
    makeUser({isActive: 'suspended'}).then(u => post('/auth/forgot-password', undefined, {email: u.email}).its('status').should('eq', 403));
    makeUser({isActive: 'delete'}).then(u => post('/auth/forgot-password', undefined, {email: u.email}).its('status').should('eq', 401));
  });
});

describe('tokens', () => {
  it('rejects a missing, malformed or forged token', () => {
    get('/trip-plan/get-trip').its('status').should('eq', 401);
    get('/trip-plan/get-trip', 'nonsense').its('status').should('eq', 401);
    get('/trip-plan/get-trip', '').its('status').should('eq', 401);
    forge('other', {userId: '64b000000000000000000001'}).then(token => get('/trip-plan/get-trip', token).its('status').should('eq', 401));
  });

  it('refuses a valid token of an account that does not exist, or has no user id', () => {
    forge('access', {userId: '64b000000000000000000001'}).then(token => {
      get('/trip-plan/get-trip', token).then(res => {
        expect(res.status).to.eq(401);
        expect(res.body.message).to.eq('User not found');
      });
    });
    forge('access', {other: 1}).then(token => get('/trip-plan/get-trip', token).its('body.message').should('eq', 'Invalid token'));
  });

  it('stops a deleted account\'s token from working', () => {
    signIn().then(({user, token}) => {
      get('/trip-plan/get-trip', token).its('status').should('eq', 200);
      update(user.id, {isActive: 'delete'});
      get('/trip-plan/get-trip', token).its('status').should('eq', 401);
    });
  });

  it('rotates an expired access token while the refresh token is valid', () => {
    signIn().then(({user}) => {
      forge('access', {userId: user.id}, -10).then(expired => {
        post(`/auth/refresh-token/${expired}`).then(res => {
          expect(res.status).to.eq(200);
          // the new token works
          get('/trip-plan/get-trip', res.body.accessToken).its('status').should('eq', 200);
        });
      });
    });
  });

  it('answers 400 without a token', () => {
    post('/auth/refresh-token').its('status').should('eq', 400);
  });

  it('hands a new token to the client when it sends an expired one', () => {
    signIn().then(({user}) => {
      forge('access', {userId: user.id}, -10).then(expired => {
        get('/trip-plan/get-trip', expired).then(res => {
          expect(res.status).to.eq(200);
          expect(res.headers.authorization).to.match(/^Bearer /);
        });
      });
    });
  });

  it('ends a session whose refresh token has expired', () => {
    signIn().then(({user}) => {
      forge('refresh', {userId: user.id}, -10).then(refresh => update(user.id, {refreshToken: refresh}));
      forge('access', {userId: user.id}, -10).then(expired => {
        get('/trip-plan/get-trip', expired).then(res => {
          expect(res.status).to.eq(401);
          expect(res.body.message).to.match(/expired/);
        });
        // the refresh endpoint refuses it too
        post(`/auth/refresh-token/${expired}`).its('status').should('eq', 401);
      });
    });
  });
});
