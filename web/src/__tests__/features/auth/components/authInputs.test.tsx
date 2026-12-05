import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';
import i18n from '@/lib/i18n';
import PasswordInput from '@/features/auth/components/PasswordInput';

describe('PasswordInput', () => {
  it('hides the password until the eye button is pressed', async () => {
    const user = userEvent.setup();
    render(<PasswordInput placeholder="Mật khẩu" defaultValue="secret" />);
    const input = screen.getByPlaceholderText('Mật khẩu');

    expect(input).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', {name: i18n.t('auth.showPassword')}));
    expect(input).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', {name: i18n.t('auth.hidePassword')}));
    expect(input).toHaveAttribute('type', 'password');
  });

  it('passes other props to the input', () => {
    const onChange = vi.fn();
    render(<PasswordInput name="password" aria-label="pw" onChange={onChange} />);

    fireEvent.change(screen.getByLabelText('pw'), {target: {value: 'x'}});

    expect(screen.getByLabelText('pw')).toHaveAttribute('name', 'password');
    expect(onChange).toHaveBeenCalled();
  });
});
