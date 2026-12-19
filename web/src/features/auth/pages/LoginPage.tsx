import {Formik} from 'formik';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {useState} from 'react';
import {useLocation, useNavigate} from 'react-router-dom';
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
import SuspendedNotice from '../components/SuspendedNotice';
import {clearNotice, noticeFromError, readNotice, saveNotice, type SuspensionNotice} from '../suspension';
import {homeRouteFor, saveSession} from '../store/session';
import {resetChatCache} from '@/features/assistant/store/chatCache';
import {profileApi} from '@/features/profile/api/profileApi';
import {needsPreferencesSetup} from '@/features/profile/preferences';
import {loginSchema} from '../validation';
import type {LoginInput} from '../types';

export default function LoginPage() {
  const {t} = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  // set when the account is suspended (sign-in refused, or a signed-in session ended by a suspension)
  const [suspended, setSuspended] = useState<SuspensionNotice | null>(readNotice);

  const login = useMutation({
    mutationFn: (data: LoginInput) => authApi.login(data),
    onSuccess: async session => {
      // a different account may sign in on this browser without a logout: nothing cached for
      // the previous user (trips, favorites, chats...) may be shown to the new one
      clearNotice();
      queryClient.clear();
      resetChatCache();
      saveSession(session);
      Toast.show({type: 'success', text1: t('common.success'), text2: t('auth.login.success')});
      const from = (location.state as {from?: {pathname: string}})?.from?.pathname;
      // back to the page the user wanted, else the admin panel / home page
      const target = from && from !== routes.Login ? from : homeRouteFor(session.data);
      // an account without preferences is offered the (skippable) setup once; if that cannot be
      // read, the user just goes on
      let setup = false;
      if (session.data.role !== 'admin') {
        try {
          setup = needsPreferencesSetup(await profileApi.preferences());
        } catch {
          setup = false;
        }
      }
      navigate(setup ? routes.Preferences : target, {replace: true, state: setup ? {setup: true, next: target} : undefined});
    },
    onError: error => {
      const notice = noticeFromError(error);
      if (notice) {
        saveNotice(notice);
        setSuspended(notice);
        return;
      }
      setSuspended(null);
      clearNotice();
      const status = apiStatus(error);
      let text = t('auth.login.failed');
      if (connectionErrorKey(error)) {
        text = t(connectionErrorKey(error)!);
      } else if (status === 404 || status === 401) {
        text = t('auth.login.wrongCredentials');
      }
      Toast.show({type: 'error', text1: t('common.failed'), text2: text});
    },
  });

  return (
    <AuthShell
      title={t('auth.login.title')}
      subtitle={t('auth.login.subtitle')}
      footer={
        <p>
          {t('auth.login.noAccount')}{' '}
          <AuthLink to={routes.Registration}>{t('auth.login.signUp')}</AuthLink>
        </p>
      }>
      {suspended && <SuspendedNotice notice={suspended} />}
      <Formik
        initialValues={{username: '', password: ''}}
        validationSchema={loginSchema}
        onSubmit={values => login.mutate(values)}>
        {({errors, touched, handleChange, handleBlur, handleSubmit, values, initialValues, submitCount}) => (
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <Field
              label={t('auth.login.username')}
              htmlFor="username"
              error={fieldMessage({errors, touched, values, initialValues, submitCount}, 'username', t)}>
              <input
                id="username"
                name="username"
                className="field"
                placeholder={t('auth.login.usernamePlaceholder')}
                autoComplete="username"
                onChange={handleChange}
                onBlur={handleBlur}
                value={values.username}
              />
            </Field>
            <Field
              label={t('auth.login.password')}
              htmlFor="password"
              error={fieldMessage({errors, touched, values, initialValues, submitCount}, 'password', t)}
              aside={
                <AuthLink to={routes.ForgotPassword}>{t('auth.login.forgot')}</AuthLink>
              }>
              <PasswordInput
                id="password"
                name="password"
                placeholder={t('auth.login.passwordPlaceholder')}
                autoComplete="current-password"
                onChange={handleChange}
                onBlur={handleBlur}
                value={values.password}
              />
            </Field>
            <button
              type="submit"
              className="btn btn-primary mt-2 h-12 w-full text-base"
              disabled={login.isPending}>
              {login.isPending && <Spinner size={18} color="#fff" />}
              {t('auth.login.submit')}
            </button>
          </form>
        )}
      </Formik>
    </AuthShell>
  );
}
