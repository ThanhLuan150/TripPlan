import {IoAirplaneOutline, IoChatbubblesOutline, IoLocationOutline, IoPersonOutline} from 'react-icons/io5';
import type {IconType} from 'react-icons';
import type {SearchGroup} from './types';

export const TYPE_ICONS: Record<SearchGroup, IconType> = {
  trips: IoAirplaneOutline,
  posts: IoChatbubblesOutline,
  users: IoPersonOutline,
  places: IoLocationOutline,
};
