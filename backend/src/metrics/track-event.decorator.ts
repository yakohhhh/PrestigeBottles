import { SetMetadata } from '@nestjs/common';

export const TRACK_EVENT_KEY = 'metrics:track-event';

export interface TrackedEvent {
  feature: string;
  event: string;
}

/**
 * Marque un handler comme flow critique : chaque appel est compté dans
 * `pb_feature_events_total` (succès/échec) et loggé en JSON structuré.
 *
 * @example
 *   @Post('login')
 *   @TrackEvent('auth', 'login')
 */
export const TrackEvent = (feature: string, event: string) =>
  SetMetadata(TRACK_EVENT_KEY, { feature, event } satisfies TrackedEvent);
