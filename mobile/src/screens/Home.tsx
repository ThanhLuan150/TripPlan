import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {ScrollView, StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import AboutGrid, {AboutKey} from '../components/AboutGrid';
import CommunityPreview from '../components/CommunityPreview';
import ForYouCard from '../components/ForYouCard';
import HomeHeader from '../components/HomeHeader';
import HomeSlider from '../components/HomeSlider';
import ImageRail from '../components/ImageRail';
import MyTripsPreview from '../components/MyTripsPreview';
import QuickActions from '../components/QuickActions';
import RankingPreview from '../components/RankingPreview';
import SearchSuggestions from '../components/SearchSuggestions';
import SectionHeader from '../components/SectionHeader';
import VideoRail from '../components/VideoRail';
import {
  useHome,
  useNotifications,
  useReminderUnread,
  usePreferences,
  usePublicTrips,
  useRanking,
  useTrips,
} from '../hooks/queries';
import {pickHomeTrips} from '../lib/homeTrips';
import {imageSource} from '../lib/imageSource';
import {colors} from '../lib/theme';
import {useAuth} from '../store/session';

// Pictures of the original app: shown when the admin has not published banners / suggestions.
const localBanners = [
  require('../assets/images/silder.png'),
  require('../assets/images/sliderImge.jpg'),
  require('../assets/images/sliderImage1.jpg'),
  require('../assets/images/sliderImage4.jpg'),
];
const localSuggestions = [
  require('../assets/images/imagehomepage.png'),
  require('../assets/images/hagiangImage.jpg'),
  require('../assets/images/hagiangImage1.jpg'),
  require('../assets/images/hagiangImage2.jpg'),
  require('../assets/images/imagehomepage.png'),
  require('../assets/images/imagehomepage.png'),
  require('../assets/images/imagehomepage.png'),
];

export default function Home() {
  const {t} = useTranslation();
  const navigation = useNavigation<any>();
  const {user} = useAuth();
  const [query, setQuery] = useState('');

  const home = useHome();
  const ranks = useRanking('highest');
  const notifications = useNotifications();
  const reminderUnread = useReminderUnread();
  const trips = useTrips();
  const preferences = usePreferences();
  const community = usePublicTrips('');

  const searching = query.trim() !== '';
  // a new user (no plan yet) learns what the app does before anything else
  const isNew = trips.isSuccess && !trips.data?.length;
  const posts = (community.data?.pages[0]?.items ?? []).slice(0, 3);
  const openAbout = (key: AboutKey) =>
    navigation.navigate(
      {
        chat: 'Assistant',
        plan: 'CreateTrip',
        community: 'Explore',
        challenge: 'Ranking',
      }[key],
    );
  const about = (
    <>
      <SectionHeader
        title={t('home.about.title')}
        moreText={t('home.about.more')}
        onMore={() => navigation.navigate('WhatAloca')}
      />
      <AboutGrid onPick={openAbout} />
    </>
  );

  // pictures from the admin; each falls back to a bundled one if it cannot be loaded
  const remoteBanners = home.data?.banners ?? [];
  const slides = remoteBanners.length
    ? remoteBanners.map((b, i) => ({
        source: imageSource(b.imageUrl),
        fallback: localBanners[i % localBanners.length],
      }))
    : localBanners.map(source => ({source, fallback: source}));
  const suggestions = home.data?.suggestions.length
    ? home.data.suggestions
    : null;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      style={styles.container}
      contentContainerStyle={styles.content}>
      <HomeHeader
        user={user}
        query={query}
        unread={(notifications.data?.length ?? 0) + (reminderUnread.data ?? 0)}
        onQuery={setQuery}
        onSearch={() =>
          navigation.navigate('CreateTrip', {location: query.trim()})
        }
        onClear={() => setQuery('')}
        onBell={() => navigation.navigate('Notifications')}
        onProfile={() => navigation.navigate('Profile')}
      />
      <SearchSuggestions
        query={query}
        onProvince={name =>
          navigation.navigate('DestinationReviews', {destination: name})
        }
        onPlan={place => navigation.navigate('CreateTrip', {location: place})}
        onPosts={place => navigation.navigate('Explore', {q: place})}
        onAll={place => navigation.navigate('Search', {q: place})}
      />
      {!searching && (
        <>
          <HomeSlider slides={slides} />
          <QuickActions
            actions={[
              {
                label: t('home.quickChat'),
                icon: 'chatbubbles',
                color: '#0284C7',
                background: '#E0F2FE',
                onPress: () => navigation.navigate('Assistant'),
              },
              {
                label: t('home.quickPlan'),
                icon: 'airplane',
                color: colors.primaryDark,
                background: colors.tint,
                onPress: () => navigation.navigate('CreateTrip'),
              },
              {
                label: t('home.quickRanking'),
                icon: 'trophy',
                color: '#D97706',
                background: '#FEF3C7',
                onPress: () => navigation.navigate('Ranking'),
              },
              {
                label: t('home.quickExplore'),
                icon: 'compass',
                color: '#7C3AED',
                background: '#EDE9FE',
                onPress: () => navigation.navigate('Explore'),
              },
              {
                label: t('home.quickRecommend'),
                icon: 'sparkles',
                color: '#E11D48',
                background: '#FFE4E6',
                onPress: () => navigation.navigate('Recommend'),
              },
              {
                label: t('home.quickFood'),
                icon: 'restaurant',
                color: '#EA580C',
                background: '#FFEDD5',
                onPress: () => navigation.navigate('FoodMenu'),
              },
              {
                label: t('home.quickAccessibility'),
                icon: 'accessibility',
                color: '#0D9488',
                background: '#CCFBF1',
                onPress: () => navigation.navigate('Accessibility'),
              },
              {
                label: t('home.quickLandmark'),
                icon: 'camera',
                color: '#DB2777',
                background: '#FCE7F3',
                onPress: () => navigation.navigate('Landmarks'),
              },
              {
                label: t('home.quickCulture'),
                icon: 'earth',
                color: '#4F46E5',
                background: '#E0E7FF',
                onPress: () => navigation.navigate('Culture'),
              },
              {
                label: t('home.quickLanguage'),
                icon: 'language',
                color: '#C026D3',
                background: '#FAE8FF',
                onPress: () => navigation.navigate('LanguageCoach'),
              },
              {
                label: t('home.quickSaved'),
                icon: 'bookmark',
                color: '#059669',
                background: '#D1FAE5',
                onPress: () => navigation.navigate('SavedPosts'),
              },
            ]}
          />
          {isNew && about}
          <SectionHeader
            title={t('home.myTrips')}
            moreText={t('common.seeMore')}
            onMore={() => navigation.navigate('Assistant')}
          />
          {!trips.isError && (
            <MyTripsPreview
              trips={pickHomeTrips(trips.data ?? [])}
              onOpen={id => navigation.navigate('TripDetail', {id})}
              onCreate={() => navigation.navigate('CreateTrip')}
            />
          )}
          {preferences.data && (
            <View style={styles.forYou}>
              <ForYouCard
                preferences={preferences.data}
                onRecommend={() => navigation.navigate('Recommend')}
                onSetup={() => navigation.navigate('Preferences')}
              />
            </View>
          )}
          <SectionHeader title={t('home.suggestions')} />
          <View style={styles.images}>
            <ImageRail
              images={
                suggestions
                  ? suggestions.map((s, i) => ({
                      source: imageSource(s.imageUrl),
                      fallback: localSuggestions[i % localSuggestions.length],
                    }))
                  : localSuggestions.map(source => ({source, fallback: source}))
              }
              onPick={i =>
                suggestions?.[i]?.location &&
                navigation.navigate('CreateTrip', {
                  location: suggestions[i].location,
                })
              }
            />
          </View>
          <SectionHeader
            title={t('home.community')}
            moreText={t('common.seeMore')}
            onMore={() => navigation.navigate('Explore')}
          />
          <CommunityPreview
            posts={posts}
            onOpen={id => navigation.navigate('PublicTripDetail', {id})}
          />
          <SectionHeader
            title={t('home.videos')}
            moreText={t('common.seeMore')}
            onMore={() => navigation.navigate('Videos')}
          />
          <View style={styles.videos}>
            <VideoRail />
          </View>
          <SectionHeader
            title={t('home.rankingTitle')}
            moreText={t('common.seeMore')}
            onMore={() => navigation.navigate('Ranking')}
          />
          <View style={styles.ranking}>
            <RankingPreview
              ranks={ranks.data ?? []}
              onPressUser={item =>
                navigation.navigate('UserProfile', {id: item._id})
              }
            />
          </View>
          {trips.isSuccess && !isNew && about}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#fff'},
  content: {paddingHorizontal: 16, paddingTop: 48, paddingBottom: 110},
  videos: {},
  images: {},
  ranking: {},
  forYou: {marginTop: 24},
});
