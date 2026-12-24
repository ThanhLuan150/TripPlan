// AI-010: the less travelled paths: error defaults, a photo that cannot be fetched or arrives late, a dish without a check.
import {fireEvent, render, renderHook, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {foodApi} from '@/features/food/api/foodApi';
import MenuCropper from '@/features/food/components/MenuCropper';
import {CompatibilityBadge, Confidence} from '@/features/food/components/Parts';
import {NO_CROP} from '@/features/food/crop';
import {foodError} from '@/features/food/errors';
import {useMenuImage} from '@/features/food/hooks';
import DishPage from '@/features/food/pages/DishPage';
import FoodPage from '@/features/food/pages/FoodPage';
import {httpError, renderWithProviders, t} from '../../utils/render';
import {dish} from '../../fixtures/food';

vi.mock('@/features/food/api/foodApi', () => ({foodApi: {list: vi.fn(), image: vi.fn(), dish: vi.fn(), save: vi.fn(), ask: vi.fn(), unsave: vi.fn()}}));
const api = vi.mocked(foodApi);

beforeEach(() => {
  vi.resetAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:menu');
  URL.revokeObjectURL = vi.fn();
});

describe('food edge cases', () => {
  it('escapes the address of the preview before it reaches the page', () => {
    renderWithProviders(<MenuCropper url={'blob:menu"><b>'} crop={NO_CROP} onChange={vi.fn()} />);
    expect(screen.getByRole('img', {name: t('food.upload.preview')})).toHaveAttribute('src', 'blob:menu%22%3E%3Cb%3E');
  });

  it.each([
    [{code: 'FOOD_RATE_LIMITED'}, {key: 'food.errors.rateLimited', params: {minutes: 1}}],
    [{code: 'IMAGE_TOO_LARGE'}, {key: 'food.errors.imageTooLarge', params: {max: 5}}],
    [{code: 'FOOD_DISABLED'}, {key: 'food.errors.disabled'}],
  ])('reads %j', (body, expected) => {
    expect(foodError(httpError(429, body))).toEqual(expected);
  });

  it('has words for an error without any answer body', () => {
    expect(foodError(new Error('x'))).toEqual({key: 'food.errors.generic'});
  });

  it('releases the photo, and ignores one that arrives after leaving or cannot be fetched', async () => {
    api.image.mockResolvedValue(new Blob(['x']));
    const shown = renderHook(() => useMenuImage('m1', true));
    await vi.waitFor(() => expect(shown.result.current).toBe('blob:menu'));
    shown.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:menu');

    vi.mocked(URL.createObjectURL).mockClear();
    renderHook(() => useMenuImage('m1', true)).unmount();
    api.image.mockRejectedValue(new Error('gone'));
    const failed = renderHook(() => useMenuImage('m1', true));
    await Promise.resolve();
    expect(failed.result.current).toBeUndefined();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('stops drawing when the pointer leaves the photo', () => {
    const change = vi.fn();
    render(<MenuCropper url="blob:x" crop={NO_CROP} onChange={change} />);
    const area = screen.getByTestId('crop-area');
    area.getBoundingClientRect = () => ({left: 0, top: 0, width: 100, height: 100}) as DOMRect;
    fireEvent(area, new MouseEvent('pointerdown', {bubbles: true, clientX: 0, clientY: 0}));
    fireEvent.pointerLeave(area);
    fireEvent(area, new MouseEvent('pointerup', {bubbles: true, clientX: 90, clientY: 90}));
    expect(change).not.toHaveBeenCalled();
  });

  it('shows no badge without preferences, and grades the confidence', () => {
    const {container} = render(
      <>
        <CompatibilityBadge status="not_checked" />
        <Confidence value={0.6} />
      </>,
    );
    expect(container).toHaveTextContent(t('food.dish.confidence', {level: t('food.dish.levels.medium'), percent: 60}));
    expect(container.querySelectorAll('svg')).toHaveLength(0);
  });

  it('names an alternative without a translation and reports a failed save', async () => {
    const user = userEvent.setup();
    api.dish.mockResolvedValue({dish: dish({alternatives: [{id: 'p3', name: 'Cơm', translatedName: ''}]}), questions: []});
    api.save.mockRejectedValue(httpError(409, {code: 'COLLECTION_FULL'}));
    renderWithProviders(<DishPage />, {route: '/food/dishes/p1', path: '/food/dishes/:dishId'});
    expect(await screen.findByRole('link', {name: 'Cơm'})).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: t('food.dish.save')}));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('food.errors.collectionFull'));
  });

  it('ignores a closed file chooser and an empty question', async () => {
    api.list.mockResolvedValue({analyses: [], page: 1, pages: 1, total: 0, limits: {enabled: true, maxImageMb: 5, retentionDays: 30}});
    api.dish.mockResolvedValue({dish: dish(), questions: []});
    const home = renderWithProviders(<FoodPage />, {route: '/food'});
    fireEvent.change(screen.getByLabelText(t('food.upload.choose'), {selector: 'input'}), {target: {files: []}});
    expect(screen.queryByTestId('crop-area')).not.toBeInTheDocument();
    home.unmount();
    renderWithProviders(<DishPage />, {route: '/food/dishes/p1', path: '/food/dishes/:dishId'});
    fireEvent.submit((await screen.findByRole('textbox', {name: t('food.questions.label')})).closest('form')!);
    expect(api.ask).not.toHaveBeenCalled();
  });
});
