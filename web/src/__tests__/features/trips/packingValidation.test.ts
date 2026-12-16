import {describe, expect, it} from 'vitest';
import {
  categoryNameError,
  emptyPackingForm,
  formOfItem,
  normalizeName,
  packingErrors,
  packingHintError,
  toPackingInput,
} from '@/features/trips/packingValidation';
import type {PackingItem} from '@/features/trips/types';

const form = (over = {}) => ({...emptyPackingForm(), name: 'Passport', ...over});

describe('packingValidation', () => {
  it('starts an empty form on "other" (or on the given category) with one piece', () => {
    expect(emptyPackingForm()).toEqual({name: '', category: 'other', quantity: '1', note: ''});
    expect(emptyPackingForm('clothing').category).toBe('clothing');
  });

  it('fills the form from an item', () => {
    const item = {id: 'i1', name: 'Jacket', category: 'clothing', quantity: 2, note: 'warm'} as PackingItem;
    expect(formOfItem(item)).toEqual({name: 'Jacket', category: 'clothing', quantity: '2', note: 'warm'});
  });

  it('accepts a valid form', () => {
    expect(packingErrors(form())).toEqual({});
    expect(packingErrors(form({name: 'x'.repeat(80), quantity: '99', note: 'y'.repeat(200)}))).toEqual({});
  });

  it('asks for a name (spaces only do not count) and limits it to 80 characters', () => {
    expect(packingErrors(form({name: ''})).name).toBe('trips.packing.errors.nameRequired');
    expect(packingErrors(form({name: '   '})).name).toBe('trips.packing.errors.nameRequired');
    expect(packingErrors(form({name: 'x'.repeat(81)})).name).toBe('trips.packing.errors.nameLong');
  });

  it.each(['', ' ', '0', '-1', '100', '1.5', 'abc'])('rejects the quantity "%s"', quantity => {
    expect(packingErrors(form({quantity})).quantity).toBe('trips.packing.errors.quantityInvalid');
  });

  it.each(['1', '2', '99'])('accepts the quantity "%s"', quantity => {
    expect(packingErrors(form({quantity})).quantity).toBeUndefined();
  });

  it('limits the note to 200 characters', () => {
    expect(packingErrors(form({note: 'y'.repeat(201)})).note).toBe('trips.packing.errors.noteLong');
  });

  it('builds the request body: trimmed one-spaced name, number quantity, trimmed note', () => {
    expect(toPackingInput({name: '  Sun   hat ', category: 'c1', quantity: '3', note: ' wide '})).toEqual({
      name: 'Sun hat',
      category: 'c1',
      quantity: 3,
      note: 'wide',
    });
  });

  it('checks the name of an own category: 1 to 40 characters', () => {
    expect(categoryNameError('Beach')).toBeNull();
    expect(categoryNameError('x'.repeat(40))).toBeNull();
    expect(categoryNameError('')).toBe('trips.packing.errors.categoryNameInvalid');
    expect(categoryNameError('   ')).toBe('trips.packing.errors.categoryNameInvalid');
    expect(categoryNameError('x'.repeat(41))).toBe('trips.packing.errors.categoryNameInvalid');
  });

  it('limits what the person tells the AI to 300 characters (empty is fine)', () => {
    expect(packingHintError('')).toBeNull();
    expect(packingHintError('x'.repeat(300))).toBeNull();
    expect(packingHintError('x'.repeat(301))).toBe('trips.packing.errors.hintLong');
  });

  it('compares names without case, accents or extra spaces', () => {
    expect(normalizeName('  Áo   KHOÁC ')).toBe('ao khoac');
    expect(normalizeName('Đồ ăn')).toBe('do an');
    expect(normalizeName('đèn')).toBe('den');
    expect(normalizeName('T-Shirt')).toBe(normalizeName('t-shirt'));
  });
});
