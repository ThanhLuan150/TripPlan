// AI-010: upload / capture and crop a menu, read the results, dish detail and questions, saved dishes and preferences.
import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {foodApi} from '@/features/food/api/foodApi';
import AnalysisPage from '@/features/food/pages/AnalysisPage';
import DishPage from '@/features/food/pages/DishPage';
import FoodPage from '@/features/food/pages/FoodPage';
import FoodPreferencesPage from '@/features/food/pages/FoodPreferencesPage';
import SavedDishesPage from '@/features/food/pages/SavedDishesPage';
import {httpError, pending, renderWithProviders, t} from '../../utils/render';
import {analysis, detail, dish, list, tofu} from '../../fixtures/food';

vi.mock('@/features/food/api/foodApi', () => ({
  foodApi: {
    analyze: vi.fn(), list: vi.fn(), get: vi.fn(), remove: vi.fn(), image: vi.fn(), dish: vi.fn(), ask: vi.fn(),
    save: vi.fn(), saved: vi.fn(), unsave: vi.fn(), preferences: vi.fn(), savePreferences: vi.fn(),
  },
}));

const api = vi.mocked(foodApi);
const photo = new File(['x'], 'menu.jpg', {type: 'image/jpeg'});

beforeEach(() => {
  vi.resetAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:menu');
  URL.revokeObjectURL = vi.fn();
  api.list.mockResolvedValue(list());
  api.get.mockResolvedValue(detail());
  api.image.mockResolvedValue(new Blob(['x']));
  api.dish.mockResolvedValue({dish: dish(), questions: []});
  api.saved.mockResolvedValue([{...dish(), id: 's1', dishId: 'p1', createdAt: analysis.createdAt}]);
  api.preferences.mockResolvedValue({preferenceType: ['vegan'], excludedIngredients: ['peanut']});
});

const home = (search?: string) => renderWithProviders(<FoodPage />, {route: '/food', search});
const results = () => renderWithProviders(<AnalysisPage />, {route: '/food/analyses/m1', path: '/food/analyses/:analysisId'});
const detailPage = () => renderWithProviders(<DishPage />, {route: '/food/dishes/p1', path: '/food/dishes/:dishId'});
const button = (key: string, params?: Record<string, unknown>) => screen.getByRole('button', {name: t(key, params)});
const chooser = (key: string) => screen.getByLabelText(t(key), {selector: 'input'});

describe('FoodPage', () => {
  it('previews, crops and analyses a chosen photo of a trip, then opens the results', async () => {
    const user = userEvent.setup();
    api.analyze.mockResolvedValue(detail());
    home('?trip=t1');
    await screen.findByText(t('food.history.failed'));
    expect(screen.getByText(t('food.disclaimer'))).toBeInTheDocument();
    expect(chooser('food.upload.camera')).toHaveAttribute('capture', 'environment');
    expect(chooser('food.upload.choose')).not.toHaveAttribute('capture');
    await user.upload(chooser('food.upload.choose'), photo);
    expect(screen.getByRole('img', {name: t('food.upload.preview')})).toHaveAttribute('src', 'blob:menu');
    fireEvent.change(screen.getByRole('slider', {name: t('food.upload.sides.top')}), {target: {value: '30'}});
    expect(screen.getByTestId('crop-box').style.top).toBe('30%');
    await user.click(button('food.upload.resetCrop'));
    expect(screen.getByTestId('crop-box').style.top).toBe('0%');
    await user.click(button('food.upload.analyze'));
    await waitFor(() => expect(api.analyze).toHaveBeenCalledWith(photo, 't1', expect.any(Function)));
    expect(await screen.findByTestId('location')).toHaveTextContent('/food/analyses/m1');
  });

  it('keeps the part drawn on the photo', async () => {
    const user = userEvent.setup();
    home();
    await user.upload(chooser('food.upload.camera'), photo);
    const area = screen.getByTestId('crop-area');
    area.getBoundingClientRect = () => ({left: 0, top: 0, width: 200, height: 100}) as DOMRect;
    const at = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y: number) =>
      fireEvent(area, Object.assign(new MouseEvent(type.toLowerCase(), {bubbles: true, clientX: x, clientY: y})));
    at('pointerMove', 10, 10);
    at('pointerDown', 20, 20);
    at('pointerMove', 22, 22);
    at('pointerUp', 180, 80);
    const box = screen.getByTestId('crop-box');
    expect([box.style.left, box.style.top, box.style.right, box.style.bottom]).toEqual(['10%', '20%', '10%', '20%']);
  });

  it('shows the progress while analysing', async () => {
    const user = userEvent.setup();
    api.analyze.mockImplementation((_image, _trip, onProgress) => {
      onProgress?.(40);
      return pending();
    });
    home();
    await user.upload(chooser('food.upload.choose'), photo);
    await user.click(button('food.upload.analyze'));
    expect(await screen.findByRole('status')).toHaveTextContent(t('food.upload.uploading', {percent: 40}));
    expect(button('food.upload.analyzing')).toBeDisabled();
  });

  it.each([
    [422, {code: 'MENU_UNREADABLE'}, 'food.errors.unreadable', undefined],
    [413, {code: 'IMAGE_TOO_LARGE', maxImageMb: 3}, 'food.errors.imageTooLarge', {max: 3}],
    [429, {code: 'FOOD_RATE_LIMITED', retryAfterSeconds: 120}, 'food.errors.rateLimited', {minutes: 2}],
    [503, {code: 'AI_BUSY'}, 'food.errors.provider', undefined],
    [503, {}, 'common.databaseError', undefined],
    [500, {}, 'food.errors.generic', undefined],
  ])('explains a %s refusal', async (status, body, key, params) => {
    const user = userEvent.setup();
    api.analyze.mockRejectedValue(httpError(status, body));
    home();
    await user.upload(chooser('food.upload.choose'), photo);
    await user.click(button('food.upload.analyze'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t(key, params));
  });

  it('deletes an earlier menu only after confirming, and pages through the history', async () => {
    const user = userEvent.setup();
    api.remove.mockRejectedValueOnce(httpError(404));
    home();
    const remove = async () => (await screen.findAllByRole('button', {name: t('food.history.delete', {date: '20/12/2026'})}))[0];
    await user.click(await remove());
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('common.cancel')}));
    expect(api.remove).not.toHaveBeenCalled();
    await user.click(await remove());
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: t('food.history.deleteConfirm')}));
    expect(api.remove).toHaveBeenCalledWith('m1');
    expect(await screen.findByRole('alert')).toHaveTextContent(t('food.errors.notFound'));
    await user.click(button('food.history.older'));
    await waitFor(() => expect(api.list).toHaveBeenCalledWith(2));
    await user.click(await screen.findByRole('button', {name: t('food.history.newer')}));
  });

  it('says when the feature is off, when there is no history and when it cannot be loaded', async () => {
    const user = userEvent.setup();
    api.list.mockResolvedValue(list({analyses: [], pages: 1, limits: {enabled: false, maxImageMb: 5, retentionDays: 30}}));
    const first = home();
    expect(await screen.findByText(t('food.history.empty'))).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(t('food.errors.disabled'));
    first.unmount();
    api.list.mockReset().mockRejectedValueOnce(httpError(500)).mockResolvedValue(list());
    home();
    await user.click(await screen.findByRole('button', {name: t('food.retry')}));
    expect(await screen.findByText(t('food.history.failed'))).toBeInTheDocument();
  });
});

describe('AnalysisPage', () => {
  it('groups dishes, keeps printed and estimated ingredients apart and explains the result', async () => {
    results();
    const pho = await screen.findByRole('article', {name: 'Phở bò'});
    expect(screen.getByRole('region', {name: 'Main'})).toBeInTheDocument();
    expect(screen.getByRole('region', {name: t('food.results.otherCategory')})).toBeInTheDocument();
    expect(within(within(pho).getByRole('region', {name: t('food.dish.listed')})).getByText('beef')).toBeInTheDocument();
    const inferred = within(pho).getByRole('region', {name: t('food.dish.inferred')});
    expect(inferred).toHaveTextContent(`fish sauce (${t('food.dish.certainty.possible')})`);
    expect(inferred).not.toHaveTextContent('beef');
    expect(within(pho).getByText(t('food.compatibility.conflict'))).toBeInTheDocument();
    expect(pho).toHaveTextContent(t('food.reasons.menu', {preference: t('food.preferences.types.vegetarian'), ingredient: 'beef'}));
    expect(pho).toHaveTextContent(t('food.reasons.inferred', {preference: t('food.reasons.excluded', {term: 'fish'}), ingredient: 'fish sauce'}));
    expect(pho).toHaveTextContent(t('food.reasons.certification', {preference: t('food.preferences.types.halal'), ingredient: 'beef'}));
    expect(screen.getByRole('article', {name: 'Đậu hũ'})).toHaveTextContent(t('food.dish.noPrice'));
    expect(await screen.findByRole('img', {name: t('food.results.photo')})).toHaveAttribute('src', 'blob:menu');
    expect(screen.getByText('Phở bò 45.000đ')).toBeInTheDocument();
  });

  it('saves a dish and removes a saved one', async () => {
    const user = userEvent.setup();
    api.unsave.mockRejectedValue(httpError(409, {code: 'COLLECTION_FULL'}));
    results();
    await user.click(within(await screen.findByRole('article', {name: 'Phở bò'})).getByRole('button', {name: t('food.dish.save')}));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith('p1'));
    await user.click(within(screen.getByRole('article', {name: 'Đậu hũ'})).getByRole('button', {name: t('food.dish.savedMark')}));
    expect(api.unsave).toHaveBeenCalledWith('s2');
    expect(await screen.findByRole('alert')).toHaveTextContent(t('food.errors.collectionFull'));
  });

  it('offers to set preferences and says when the photo is gone or the analysis failed', async () => {
    api.get.mockResolvedValue(
      detail({analysis: {...analysis, status: 'failed', hasImage: false, imageExpiresAt: null}, preferences: {preferenceType: [], excludedIngredients: []}, dishes: [], extractedText: ''}),
    );
    results();
    expect(await screen.findByRole('link', {name: t('food.results.setPreferences')})).toHaveAttribute('href', '/food/preferences');
    expect(screen.getByText(t('food.results.photoDeleted'))).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(t('food.history.failed'));
    expect(api.image).not.toHaveBeenCalled();
  });

  it('reports an analysis that does not exist', async () => {
    api.get.mockRejectedValue(httpError(404));
    results();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('food.errors.notFound'));
  });
});

describe('DishPage', () => {
  it('shows alternatives and asks a follow-up question', async () => {
    const user = userEvent.setup();
    api.ask.mockResolvedValue([]);
    api.dish.mockResolvedValue({dish: dish(), questions: [{question: 'Spicy?', answer: 'Ask the restaurant.', createdAt: analysis.createdAt}]});
    detailPage();
    expect(await screen.findByText('Ask the restaurant.')).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Đậu hũ (Tofu)'})).toHaveAttribute('href', '/food/dishes/p2');
    expect(button('food.questions.send')).toBeDisabled();
    await user.type(screen.getByRole('textbox', {name: t('food.questions.label')}), ' Pork? {Enter}');
    await waitFor(() => expect(api.ask).toHaveBeenCalledWith('p1', 'Pork?'));
    await user.click(button('food.dish.save'));
    await waitFor(() => expect(api.save).toHaveBeenCalledWith('p1'));
  });

  it('keeps the question when the AI fails, and can unsave', async () => {
    const user = userEvent.setup();
    api.ask.mockRejectedValue(httpError(503, {code: 'AI_TIMEOUT'}));
    api.dish.mockResolvedValue({dish: tofu, questions: []});
    detailPage();
    await user.type(await screen.findByRole('textbox', {name: t('food.questions.label')}), 'Nuts?');
    await user.click(button('food.questions.send'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('food.errors.timeout'));
    expect(screen.getByRole('textbox', {name: t('food.questions.label')})).toHaveValue('Nuts?');
    await user.click(button('food.dish.savedMark'));
    expect(api.unsave).toHaveBeenCalledWith('s2');
  });

  it('reports a dish that does not exist', async () => {
    api.dish.mockRejectedValue(httpError(404));
    detailPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('food.errors.notFound'));
  });
});

describe('SavedDishesPage', () => {
  it('lists the collection and removes a dish', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SavedDishesPage />, {route: '/food/saved'});
    await screen.findByRole('article', {name: 'Phở bò'});
    await user.click(button('food.saved.remove'));
    expect(api.unsave).toHaveBeenCalledWith('s1');
  });

  it('says when it is empty or cannot be loaded', async () => {
    api.saved.mockResolvedValueOnce([]);
    const first = renderWithProviders(<SavedDishesPage />, {route: '/food/saved'});
    expect(await screen.findByText(t('food.saved.empty'))).toBeInTheDocument();
    first.unmount();
    api.saved.mockRejectedValue(httpError(500));
    renderWithProviders(<SavedDishesPage />, {route: '/food/saved'});
    expect(await screen.findByRole('alert')).toHaveTextContent(t('food.errors.generic'));
  });
});

describe('FoodPreferencesPage', () => {
  const page = () => renderWithProviders(<FoodPreferencesPage />, {route: '/food/preferences'});

  it('saves the diet and the excluded ingredients', async () => {
    const user = userEvent.setup();
    api.savePreferences.mockResolvedValue({preferenceType: [], excludedIngredients: []});
    page();
    await user.click(await screen.findByRole('checkbox', {name: t('food.preferences.types.halal')}));
    await user.click(screen.getByRole('checkbox', {name: t('food.preferences.types.vegan')}));
    const input = screen.getByRole('textbox', {name: t('food.preferences.excluded')});
    await user.type(input, 'Peanut{Enter}');
    await user.type(input, 'sesame');
    await user.click(button('food.preferences.add'));
    await user.click(button('food.preferences.remove', {name: 'peanut'}));
    await user.click(button('food.preferences.save'));
    await waitFor(() => expect(api.savePreferences).toHaveBeenCalledWith({preferenceType: ['halal'], excludedIngredients: ['sesame']}));
    expect(await screen.findByRole('status')).toHaveTextContent(t('food.preferences.saved'));
  });

  it('reports failures to load and to save', async () => {
    const user = userEvent.setup();
    api.savePreferences.mockRejectedValue(httpError(400));
    const first = page();
    await user.click(await screen.findByRole('button', {name: t('food.preferences.save')}));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('food.errors.generic'));
    first.unmount();
    api.preferences.mockRejectedValue(httpError(500));
    page();
    expect(await screen.findByRole('alert')).toHaveTextContent(t('food.errors.generic'));
  });
});
