import {useEffect, useRef} from 'react';
import {useNavigation} from '@react-navigation/native';
import {needsPreferencesSetup, profileApi} from '../api';
import {useAuth} from '../store/session';

// Right after sign-in, offers the (skippable) preferences setup once to an account that has none.
// Renders nothing; if the preferences cannot be read the user just goes on. Admins are not asked.
export default function PreferencesSetupGate() {
  const navigation = useNavigation<any>();
  const {user} = useAuth();
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current || !user || user.role === 'admin') {
      return;
    }
    asked.current = true;
    profileApi
      .preferences()
      .then(preferences => {
        if (needsPreferencesSetup(preferences)) {
          navigation.navigate('Preferences', {setup: true});
        }
      })
      .catch(() => undefined);
  }, [user, navigation]);

  return null;
}
