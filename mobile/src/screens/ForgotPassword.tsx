import {useState} from 'react';
import {Formik} from 'formik';
import {useTranslation} from 'react-i18next';
import {Image, StyleSheet, Text, TouchableOpacity} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {authApi} from '../api';
import {Button, ErrorText, FormInput} from '../components';
import {useApiMutation} from '../hooks/useApiMutation';
import {AuthScreen} from '../layout';
import {colors} from '../lib/theme';
import {forgotPasswordSchema} from '../lib/validation';

// Password reset: the email the account was registered with gets a one-time link (it opens the
// web page where the new password is chosen), then this screen says to check the mailbox.
export default function ForgotPassword() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const send = useApiMutation(authApi.forgotPassword, {
    onSuccess: (_res, email) => setSentTo(email),
  });

  if (sentTo) {
    return (
      <AuthScreen title={t('auth.forgot.checkTitle')}>
        <Text style={styles.text}>
          {t('auth.forgot.checkText', {email: sentTo})}
        </Text>
        <Text style={styles.hint}>{t('auth.forgot.checkHint')}</Text>
        <ErrorText message={send.errorMessage} />
        <Button
          title={t('auth.forgot.resend')}
          onPress={() => send.mutate(sentTo)}
          loading={send.isPending}
        />
        <TouchableOpacity
          onPress={() => navigation.navigate('Login')}
          style={styles.back}>
          <Image source={require('../assets/images/backBlue.png')} />
        </TouchableOpacity>
      </AuthScreen>
    );
  }

  return (
    <Formik
      initialValues={{email: ''}}
      validationSchema={forgotPasswordSchema}
      onSubmit={values => send.mutate(values.email.trim())}>
      {({errors, touched, handleChange, handleBlur, handleSubmit, values}) => (
        <AuthScreen title={t('auth.forgot.title')}>
          <FormInput
            label={t('auth.forgot.email').toUpperCase()}
            icon="mail-outline"
            keyboardType="email-address"
            value={values.email}
            onChangeText={handleChange('email')}
            onBlur={handleBlur('email')}
            error={touched.email && errors.email && t(errors.email)}
          />
          <ErrorText message={send.errorMessage} />
          <Button
            title={t('auth.forgot.submit')}
            onPress={() => handleSubmit()}
            loading={send.isPending}
          />
          <TouchableOpacity
            onPress={() => navigation.navigate('Login')}
            style={styles.back}>
            <Image source={require('../assets/images/backBlue.png')} />
          </TouchableOpacity>
        </AuthScreen>
      )}
    </Formik>
  );
}

const styles = StyleSheet.create({
  back: {alignSelf: 'center', marginTop: 6, padding: 6},
  text: {
    color: colors.text,
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 8,
  },
  hint: {
    color: colors.muted,
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 16,
  },
});
