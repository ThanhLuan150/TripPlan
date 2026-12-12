import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {BackPill} from '../components';
import PendingInvitationsList from '../components/PendingInvitationsList';
import {colors} from '../lib/theme';

// Page of its own for the invitations to other people's trips (TRIP-002); a notification opens it.
// The same list is also the "Invitations" tab of the plans page.
export default function Invitations() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  return (
    <View style={styles.container}>
      <BackPill onPress={() => navigation.goBack()} />
      <Text style={styles.title}>{t('trips.invitations.title')}</Text>
      <Text style={styles.subtitle}>{t('trips.invitations.pageSubtitle')}</Text>
      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        <PendingInvitationsList />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.bg, paddingTop: 36},
  title: {fontSize: 20, fontWeight: '800', color: colors.text, marginHorizontal: 16, marginTop: 12},
  subtitle: {color: colors.body, fontSize: 13, marginHorizontal: 16, marginTop: 4},
  list: {paddingHorizontal: 16},
});
