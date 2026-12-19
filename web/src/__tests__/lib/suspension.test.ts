import {afterEach, describe, expect, it} from 'vitest';
import {clearNotice, noticeFromError, readNotice, saveNotice} from '@/features/auth/suspension';

const error = (status: number, data: unknown) => ({response: {status, data}});

afterEach(() => clearNotice());

describe('suspension notice', () => {
  it('reads the notice of a suspension answer', () => {
    expect(noticeFromError(error(403, {code: 'ACCOUNT_SUSPENDED', reason: 'Spam', until: '2027-01-01'}))).toEqual({reason: 'Spam', until: '2027-01-01'});
    expect(noticeFromError(error(403, {code: 'ACCOUNT_SUSPENDED'}))).toEqual({reason: '', until: null});
  });

  it.each([[error(403, {message: 'Permission denied'})], [error(401, {code: 'ACCOUNT_SUSPENDED'})], [new Error('x')], [undefined]])('%j is not a suspension', value => {
    expect(noticeFromError(value)).toBeNull();
  });

  it('is kept until cleared', () => {
    expect(readNotice()).toBeNull();
    saveNotice({reason: 'Spam', until: null});
    expect(readNotice()).toEqual({reason: 'Spam', until: null});
    clearNotice();
    expect(readNotice()).toBeNull();
  });

  it('survives corrupt storage', () => {
    window.sessionStorage.setItem('suspensionNotice', '{nope');
    expect(readNotice()).toBeNull();
  });
});
