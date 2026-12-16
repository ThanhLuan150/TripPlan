import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
import WeatherBadge from '@/features/trips/components/weather/WeatherBadge';
import type {WeatherDay} from '@/features/trips/types';
import {t} from '../../../utils/render';

const day = (extra: Partial<WeatherDay> = {}): WeatherDay => ({
  dayId: 'd1',
  day: 1,
  title: 'Ngày 1',
  date: '2026-12-17',
  status: 'forecast',
  availableFrom: null,
  warning: null,
  forecast: {date: '2026-12-17', condition: 'clear', weatherCode: 0, tempMin: 17, tempMax: 26.4, precipProbability: 10, precipSum: 0, windMax: 10},
  ...extra,
});

describe('WeatherBadge', () => {
  it('shows the condition and the highest temperature of a day with a forecast', () => {
    render(<WeatherBadge day={day()} />);

    const badge = screen.getByTestId('weather-badge-d1');
    expect(badge).toHaveTextContent('26°');
    expect(badge).toHaveAttribute('aria-label', t('trips.weather.badge', {condition: t('trips.weather.condition.clear'), temp: '26°'}));
    expect(badge).toHaveAttribute('title', t('trips.weather.condition.clear'));
  });

  it('marks an unfavourable day and says why', () => {
    render(<WeatherBadge day={day({warning: {level: 'caution', reasons: ['rain', 'wind']}})} />);

    const badge = screen.getByTestId('weather-badge-d1');
    expect(badge.title).toContain(t('trips.weather.reason.rain'));
    expect(badge.title).toContain(t('trips.weather.reason.wind'));
    expect(badge.className).toContain('amber');
  });

  it('a severe day looks different from a caution', () => {
    render(<WeatherBadge day={day({warning: {level: 'severe', reasons: ['storm']}})} />);
    expect(screen.getByTestId('weather-badge-d1').className).toContain('rose');
  });

  it.each(['past', 'beyond_range', 'no_date', 'unavailable'] as const)('shows nothing for a day with status %s, and nothing without a day', status => {
    const {container, rerender} = render(<WeatherBadge day={day({status, forecast: null})} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<WeatherBadge day={undefined} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<WeatherBadge day={day({forecast: null})} />);
    expect(container).toBeEmptyDOMElement();
  });
});
