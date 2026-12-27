import {useEffect, useRef, useState} from 'react';
import {useTranslation} from 'react-i18next';
import {FlatList, Share, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import ShareTripModal from '../components/ShareTripModal';
import TripMembersModal, {RoleBadge} from '../components/TripMembersModal';
import SharePostModal from '../components/SharePostModal';
import {colors} from '../lib/theme';
import {exportTripPdf} from '../lib/exportPdf';
import {useNavigation, useRoute} from '@react-navigation/native';
import {useQueryClient} from '@tanstack/react-query';
import {BackPill, ConfirmModal, ErrorText} from '../components';
import ActivityRow from '../components/ActivityRow';
import DayCard from '../components/DayCard';
import {PleaseWait} from '../components/GenerateStatus';
import TripHero from '../components/TripHero';
import AiEditPanel from '../components/AiEditPanel';
import BudgetEstimatePanel from '../components/BudgetEstimatePanel';
import DayRegeneratePanel from '../components/DayRegeneratePanel';
import RouteOptimizePanel from '../components/RouteOptimizePanel';
import GroupExpenses from '../components/GroupExpenses';
import PackingList from '../components/PackingList';
import WeatherWidget from '../components/WeatherWidget';
import TripExpenses from '../components/TripExpenses';
import TripNotes from '../components/TripNotes';
import {queryKeys, useTrip, useTripVisibility, useTripWeather} from '../hooks/queries';
import {tripsApi, TripVisibility} from '../api';
import TripDescription from '../components/TripDescription';
import {API_URL} from '../lib/config';
import {useApiMutation} from '../hooks/useApiMutation';
import {alert} from '../lib/alert';
import {apiMessage, errorText} from '../lib/apiClient';
import {CheckInError, checkIn as runCheckIn} from '../lib/checkIn';

// Readable text for a failed check-in (location, distance, no place found, photo...).
const checkInMessage = (
  e: unknown,
  t: (key: string, options?: Record<string, unknown>) => string,
) => {
  if (e instanceof CheckInError) {return t(`trips.${e.key}`, e.params);}
  if ((e as Error)?.message === 'denied') {return t('trips.locationDenied');}
  if ((e as Error)?.message === 'unavailable')
    {return t('trips.locationUnavailable');}
  const message = apiMessage(e);
  if (message === 'This challenge has no location')
    {return t('trips.noLocation');}
  return errorText(e);
};

export default function TripDetail() {
  const {t, i18n} = useTranslation();
  // dayId: opened from a reminder, jump to that day
  const {id, dayId} = useRoute<any>().params as {id: string; dayId?: string};
  const listRef = useRef<FlatList<any>>(null);
  const navigation = useNavigation<any>();
  const qc = useQueryClient();
  const [open, setOpen] = useState<number[]>([]);
  const trip = useTrip(id);
  // TRIP-005: one request feeds both the indicator of each day and the weather block
  const weather = useTripWeather(id);
  useEffect(() => {
    const index = dayId
      ? trip.data?.dataTripDays.findIndex(d => d._id === dayId) ?? -1
      : -1;
    if (index < 0) {
      return;
    }
    setOpen(p => (p.includes(index) ? p : [...p, index]));
    const timer = setTimeout(
      () => listRef.current?.scrollToIndex({index, animated: true}),
      100,
    );
    return () => clearTimeout(timer);
  }, [trip.data, dayId]);

  // be at the place (backend: within 250 m), take a photo, mark the challenge done
  const checkIn = useApiMutation(runCheckIn, {
    onSuccess: async done => {
      if (!done) {return;}
      await qc.invalidateQueries({queryKey: queryKeys.trip(id)});
      alert.success(t('common.success'), t('trips.checkedIn'));
    },
    onError: e => alert.error(t('common.failed'), checkInMessage(e, t)),
  });
  const [retake, setRetake] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [posting, setPosting] = useState(false);
  const [managing, setManaging] = useState(false);
  const [confirmPublic, setConfirmPublic] = useState(false);
  const visibility = useTripVisibility(id);
  const changeVisibility = useApiMutation(
    (v: TripVisibility) => tripsApi.setVisibility(id, v),
    {
      onSuccess: data => {
        qc.setQueryData(queryKeys.tripVisibility(id), data);
        // going private also turns the share link off
        qc.invalidateQueries({queryKey: queryKeys.tripShare(id)});
      },
      onError: e => alert.error(t('trips.visibilityFailed'), errorText(e)),
    },
  );
  const isPublic = visibility.data?.visibility === 'public';
  const [exporting, setExporting] = useState(false);

  // PDF of the saved trip (nothing is changed), opened with the system viewer
  const exportPdf = async () => {
    setExporting(true);
    try {
      await exportTripPdf(
        id,
        i18n.language,
        trip.data?.nameTrip ?? trip.data?.location,
      );
    } catch {
      alert.error(t('common.failed'), t('trips.exportPdfFailed'));
    } finally {
      setExporting(false);
    }
  };

  if (trip.isLoading) {return <PleaseWait />;}
  if (trip.error) {return <ErrorText message={errorText(trip.error)} />;}

  // TRIP-001: the owner can do everything, an EDIT member changes the plan, a VIEW member only reads it.
  // (The backend refuses what the role does not allow; the screen just does not offer it.)
  const role = trip.data?.role ?? 'owner';
  const isOwner = role === 'owner';
  const canEdit = role !== 'view';

  return (
    <View style={styles.container}>
      <BackPill onPress={() => navigation.goBack()} />
      {isOwner && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.share')}
          style={styles.share}
          onPress={() => setSharing(true)}>
          <Ionicons name="share-social-outline" size={20} color="#fff" />
        </TouchableOpacity>
      )}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('trips.exportPdf')}
        disabled={exporting}
        style={[styles.share, styles.pdf, exporting && styles.disabled]}
        onPress={exportPdf}>
        <Ionicons name="document-text-outline" size={20} color="#fff" />
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('trips.members.open')}
        style={[styles.share, isOwner ? styles.people : styles.peopleMember]}
        onPress={() => setManaging(true)}>
        <Ionicons name="people-outline" size={20} color="#fff" />
      </TouchableOpacity>
      {/* AI-008: the Live Travel Copilot of this trip, for everybody who can open it */}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('copilot.open')}
        style={[styles.share, isOwner ? styles.copilot : styles.copilotMember]}
        onPress={() => navigation.navigate('TripCopilot', {id})}>
        <Ionicons name="sparkles-outline" size={20} color="#fff" />
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('disruption.open')}
        style={[styles.share, isOwner ? styles.disruption : styles.disruptionMember]}
        onPress={() => navigation.navigate('TripDisruptions', {id})}>
        <Ionicons name="warning-outline" size={20} color="#fff" />
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('food.openFromTrip')}
        style={[styles.share, isOwner ? styles.food : styles.foodMember]}
        onPress={() => navigation.navigate('FoodMenu', {tripId: id})}>
        <Ionicons name="restaurant-outline" size={20} color="#fff" />
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('accessibility.openFromTrip')}
        style={[styles.share, isOwner ? styles.accessibility : styles.accessibilityMember]}
        onPress={() => navigation.navigate('Accessibility', {province: trip.data?.location})}>
        <Ionicons name="accessibility-outline" size={20} color="#fff" />
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('cultural.openFromTrip')}
        style={[styles.share, isOwner ? styles.culture : styles.cultureMember]}
        onPress={() => navigation.navigate('Culture', {tripId: id})}>
        <Ionicons name="earth-outline" size={20} color="#fff" />
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t('landmarks.openFromTrip')}
        style={[styles.share, isOwner ? styles.landmark : styles.landmarkMember]}
        onPress={() => navigation.navigate('Landmarks', {tripId: id})}>
        <Ionicons name="camera-outline" size={20} color="#fff" />
      </TouchableOpacity>
      {isOwner && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.postOpen')}
          style={[styles.share, styles.post]}
          onPress={() => setPosting(true)}>
          <Ionicons name="earth-outline" size={20} color="#fff" />
        </TouchableOpacity>
      )}
      {isOwner && visibility.data && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.visibilityChange')}
          disabled={changeVisibility.isPending}
          style={[
            styles.share,
            styles.visibility,
            changeVisibility.isPending && styles.disabled,
          ]}
          onPress={() =>
            isPublic ? changeVisibility.mutate('private') : setConfirmPublic(true)
          }>
          <Ionicons
            name={isPublic ? 'globe-outline' : 'lock-closed-outline'}
            size={20}
            color="#fff"
          />
          <Text style={styles.visibilityText}>
            {t(isPublic ? 'trips.visibilityPublic' : 'trips.visibilityPrivate')}
          </Text>
        </TouchableOpacity>
      )}
      {isOwner && isPublic && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('trips.visibilityShareLink')}
          style={[styles.share, styles.publicLink]}
          onPress={() =>
            Share.share({
              message:
                visibility.data?.publicUrl ?? `${API_URL}/public-trip/${id}`,
            }).catch(() => undefined)
          }>
          <Ionicons name="link-outline" size={20} color="#fff" />
        </TouchableOpacity>
      )}
      <ConfirmModal
        visible={confirmPublic}
        title={t('trips.visibilityConfirmPublic')}
        onCancel={() => setConfirmPublic(false)}
        onConfirm={() => {
          setConfirmPublic(false);
          changeVisibility.mutate('public');
        }}
      />
      <ShareTripModal
        tripId={id}
        visible={sharing}
        onClose={() => setSharing(false)}
      />
      <SharePostModal
        tripId={id}
        visible={posting}
        onClose={() => setPosting(false)}
      />
      <TripMembersModal
        tripId={id}
        role={role}
        visible={managing}
        onClose={() => setManaging(false)}
        onLeft={() => {
          setManaging(false);
          navigation.goBack();
        }}
      />
      <FlatList
        ref={listRef}
        onScrollToIndexFailed={info =>
          listRef.current?.scrollToOffset({
            offset: info.averageItemLength * info.index,
            animated: true,
          })
        }
        showsVerticalScrollIndicator={false}
        style={styles.list}
        ListHeaderComponent={
          <>
            <TripHero
              location={trip.data?.location}
              startDate={trip.data?.startDate}
              endDate={trip.data?.endDate}
              onMap={() => navigation.navigate('TripMap', {id})}
            />
            <TripDescription tripId={id} description={trip.data?.description} canEdit={isOwner} />
            {!isOwner && (
              <View style={styles.sharedBanner}>
                <Text style={styles.sharedText}>{t('trips.members.sharedWithYou')}</Text>
                <RoleBadge role={role} />
              </View>
            )}
          </>
        }
        ListFooterComponent={
          <>
            {/* the weather is for everybody who can open the trip; the AI suggestion in it needs edit rights */}
            <WeatherWidget tripId={id} days={trip.data?.dataTripDays ?? []} canEdit={canEdit} />
            {canEdit && (
              <>
                <AiEditPanel tripId={id} days={trip.data?.dataTripDays ?? []} />
                <DayRegeneratePanel tripId={id} days={trip.data?.dataTripDays ?? []} />
                <RouteOptimizePanel tripId={id} days={trip.data?.dataTripDays ?? []} />
              </>
            )}
            {isOwner && (
              <>
                <BudgetEstimatePanel tripId={id} days={trip.data?.dataTripDays ?? []} />
                <TripExpenses
                  tripId={id}
                  tripName={trip.data?.nameTrip ?? trip.data?.location}
                  onOpenOverview={() => navigation.navigate('TripBudget', {id})}
                />
                <TripNotes tripId={id} />
              </>
            )}
            {/* group expenses are shared with every member, the owner included */}
            <GroupExpenses tripId={id} role={role} />
            {/* the packing list is personal: every person who can open the trip has a list of their own */}
            <PackingList tripId={id} />
          </>
        }
        data={trip.data?.dataTripDays ?? []}
        keyExtractor={(_, i) => String(i)}
        renderItem={({item, index}) => (
          <DayCard
            day={item}
            weather={weather.data?.days.find(w => w.dayId === item._id)}
            open={open.includes(index)}
            onAsk={item._id ? () => navigation.navigate('TripCopilot', {id, dayId: item._id}) : undefined}
            onToggle={() =>
              setOpen(p =>
                p.includes(index) ? p.filter(x => x !== index) : [...p, index],
              )
            }>
            {item.challenges.map(c => (
              <ActivityRow
                key={c._id}
                challenge={c}
                busy={checkIn.isPending && checkIn.variables === c._id}
                disabled={checkIn.isPending}
                readOnly={!isOwner}
                onAddPhoto={() => checkIn.mutate(c._id)}
                onRetake={() => setRetake(c._id)}
                onCheckAccess={
                  c.nameLocation
                    ? () => navigation.navigate('Accessibility', {name: c.nameLocation, province: trip.data?.location})
                    : undefined
                }
              />
            ))}
          </DayCard>
        )}
      />
      <ConfirmModal
        visible={retake !== null}
        title={t('trips.retake')}
        onCancel={() => setRetake(null)}
        onConfirm={() => {
          if (retake) {checkIn.mutate(retake);}
          setRetake(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#fff', paddingTop: 36},
  list: {paddingHorizontal: 15},
  pdf: {top: 88},
  visibility: {top: 136, flexDirection: 'row', alignItems: 'center', gap: 6},
  post: {top: 184},
  people: {top: 280},
  peopleMember: {top: 136},
  copilot: {top: 328},
  copilotMember: {top: 184},
  disruption: {top: 376},
  disruptionMember: {top: 232},
  food: {top: 424},
  foodMember: {top: 280},
  accessibility: {top: 472},
  accessibilityMember: {top: 328},
  culture: {top: 520},
  cultureMember: {top: 376},
  landmark: {top: 568},
  landmarkMember: {top: 424},
  sharedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  sharedText: {color: colors.body, fontSize: 13},
  publicLink: {top: 232},
  visibilityText: {color: '#fff', fontWeight: '600', fontSize: 13},
  disabled: {opacity: 0.6},
  share: {
    position: 'absolute',
    zIndex: 5,
    top: 40,
    right: 0,
    backgroundColor: colors.primary,
    paddingVertical: 10,
    paddingRight: 10,
    paddingLeft: 14,
    borderTopLeftRadius: 50,
    borderBottomLeftRadius: 50,
  },
});
