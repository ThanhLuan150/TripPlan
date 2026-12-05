import {Formik} from 'formik';
import {fieldMessage} from '@/lib/forms';
import {useMutation} from '@tanstack/react-query';
import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {IoArrowBack, IoMailOpenOutline} from 'react-icons/io5';
import {routes} from '@/app/routes';
import Field from '@/components/ui/Field';
import Spinner from '@/components/ui/Spinner';
import Toast from '@/components/ui/Toast';
import {connectionErrorKey} from '@/lib/apiClient';
import {authApi} from '../api/authApi';
import AuthShell, {AuthLink} from '../components/AuthShell';
import {forgotPasswordSchema} from '../validation';

export default function ForgotPasswordPage() {
  const {t} = useTranslation();
  // the address the reset link was sent to (the page then says to check the mailbox)
  const [sentTo, setSentTo] = useState<string | null>(null);

  const sendLink = useMutation({
    mutationFn: (email: string) => authApi.forgotPassword(email),
    onSuccess: (_res, email) => {
      setSentTo(email);
      Toast.show({type: 'success', text1: t('common.success'), text2: t('auth.forgot.sent')});
    },
    onError: error =>
      Toast.show({
        type: 'error',
        text1: t('common.failed'),
        text2: t(connectionErrorKey(error) ?? 'auth.forgot.failed'),
      }),
  });

  if (sentTo) {
    return (
      <AuthShell
        title={t('auth.forgot.checkTitle')}
        subtitle={t('auth.forgot.checkText', {email: sentTo})}
        footer={
          <AuthLink to={routes.Login}>
            <span className="inline-flex items-center gap-1.5">
              <IoArrowBack size={16} />
              {t('auth.backToLogin')}
            </span>
          </AuthLink>
        }>
        <div className="space-y-4 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <IoMailOpenOutline size={28} />
          </span>
          <p className="text-sm text-slate-500">{t('auth.forgot.checkHint')}</p>
          <button
            type="button"
            className="btn btn-outline h-11 w-full"
            disabled={sendLink.isPending}
            onClick={() => sendLink.mutate(sentTo)}>
            {sendLink.isPending && <Spinner size={18} />}
            {t('auth.forgot.resend')}
          </button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t('auth.forgot.title')}
      subtitle={t('auth.forgot.subtitle')}
      footer={
        <AuthLink to={routes.Login}>
          <span className="inline-flex items-center gap-1.5">
            <IoArrowBack size={16} />
            {t('auth.backToLogin')}
          </span>
        </AuthLink>
      }>
      <Formik
        validationSchema={forgotPasswordSchema}
        initialValues={{email: ''}}
        onSubmit={values => sendLink.mutate(values.email)}>
        {({errors, touched, handleChange, handleBlur, values, handleSubmit, initialValues, submitCount}) => (
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <Field
              label={t('auth.forgot.email')}
              htmlFor="email"
              error={fieldMessage({errors, touched, values, initialValues, submitCount}, 'email', t)}>
              <input
                id="email"
                name="email"
                type="email"
                className="field"
                placeholder={t('auth.register.emailPlaceholder')}
                autoComplete="email"
                value={values.email}
                onChange={handleChange}
                onBlur={handleBlur}
              />
            </Field>
            <button
              type="submit"
              className="btn btn-primary mt-2 h-12 w-full text-base"
              disabled={sendLink.isPending}>
              {sendLink.isPending && <Spinner size={18} color="#fff" />}
              {t('auth.forgot.submit')}
            </button>
          </form>
        )}
      </Formik>
    </AuthShell>
  );
}
