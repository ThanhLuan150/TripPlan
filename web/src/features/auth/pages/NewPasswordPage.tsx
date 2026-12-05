import {Formik} from 'formik';
import {useMutation} from '@tanstack/react-query';
import {Link, useNavigate, useSearchParams} from 'react-router-dom';
import {useTranslation} from 'react-i18next';
import {routes} from '@/app/routes';
import Field from '@/components/ui/Field';
import Spinner from '@/components/ui/Spinner';
import Toast from '@/components/ui/Toast';
import {fieldMessage} from '@/lib/forms';
import {apiStatus, connectionErrorKey} from '@/lib/apiClient';
import {authApi} from '../api/authApi';
import AuthShell, {AuthLink} from '../components/AuthShell';
import PasswordInput from '../components/PasswordInput';
import {newPasswordSchema} from '../validation';
import type {NewPasswordInput} from '../types';

// Step 2 of "forgot password": the page the emailed link opens (/new-password?token=...). The
// token works once and for 15 minutes; without one the page only offers to ask for a new link.
export default function NewPasswordPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const token = useSearchParams()[0].get('token') ?? '';

  const reset = useMutation({
    mutationFn: (data: NewPasswordInput) =>
      authApi.resetPassword(token, data),
    onSuccess: () => {
      Toast.show({type: 'success', text1: t('common.success'), text2: t('auth.newPassword.success')});
      navigate(routes.Login);
    },
    onError: error => {
      let text = t(connectionErrorKey(error) ?? 'auth.newPassword.failed');
      // 401: the link was used already, is wrong or has expired
      if (apiStatus(error) === 401 && !connectionErrorKey(error)) {
        text = t('auth.newPassword.expired');
      }
      Toast.show({type: 'error', text1: t('common.failed'), text2: text});
    },
  });

  const handleNewPassword = (data: NewPasswordInput) => {
    if (data.confirmPassword === data.password) {
      reset.mutate(data);
    } else {
      Toast.show({type: 'error', text1: t('common.failed'), text2: t('auth.newPassword.mismatch')});
    }
  };

  if (!token) {
    return (
      <AuthShell
        title={t('auth.newPassword.invalidTitle')}
        subtitle={t('auth.newPassword.invalidText')}
        footer={<AuthLink to={routes.Login}>{t('auth.backToLogin')}</AuthLink>}>
        <Link to={routes.ForgotPassword} className="btn btn-primary h-12 w-full text-base">
          {t('auth.newPassword.requestNew')}
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t('auth.newPassword.title')}
      subtitle={t('auth.newPassword.subtitle')}
      footer={
        <>
          <p>
            {t('auth.newPassword.remember')}{' '}
            <AuthLink to={routes.Login}>{t('auth.login.submit')}</AuthLink>
          </p>
          <p>
            {t('auth.login.noAccount')}{' '}
            <AuthLink to={routes.Registration}>{t('auth.login.signUp')}</AuthLink>
          </p>
        </>
      }>
      <Formik
        initialValues={{password: '', confirmPassword: ''}}
        validationSchema={newPasswordSchema}
        onSubmit={values => handleNewPassword(values)}>
        {({errors, touched, handleChange, handleBlur, handleSubmit, values, initialValues, submitCount}) => (
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <Field
              label={t('auth.newPassword.password')}
              htmlFor="password"
              error={fieldMessage({errors, touched, values, initialValues, submitCount}, 'password', t)}>
              <PasswordInput
                id="password"
                name="password"
                placeholder={t('auth.newPassword.passwordPlaceholder')}
                autoComplete="new-password"
                onChange={handleChange}
                onBlur={handleBlur}
                value={values.password}
              />
            </Field>
            <Field
              label={t('auth.newPassword.confirm')}
              htmlFor="confirmPassword"
              error={
                fieldMessage({errors, touched, values, initialValues, submitCount}, 'confirmPassword', t)
              }>
              <PasswordInput
                id="confirmPassword"
                name="confirmPassword"
                placeholder={t('auth.newPassword.confirmPlaceholder')}
                autoComplete="new-password"
                onChange={handleChange}
                onBlur={handleBlur}
                value={values.confirmPassword}
              />
            </Field>
            <button
              type="submit"
              className="btn btn-primary mt-2 h-12 w-full text-base"
              disabled={reset.isPending}>
              {reset.isPending && <Spinner size={18} color="#fff" />}
              {t('auth.newPassword.submit')}
            </button>
          </form>
        )}
      </Formik>
    </AuthShell>
  );
}
