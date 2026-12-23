import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {disruptionApi} from './api/disruptionApi';
import type {DisruptionDetail, DisruptionReport} from './types';

export const disruptionKeys = {
  list: (tripId: string | undefined) => ['disruptions', tripId] as const,
  detail: (id: string | undefined) => ['disruption', id] as const,
};

export const useDisruptions = (tripId: string | undefined) =>
  useQuery({queryKey: disruptionKeys.list(tripId), enabled: !!tripId, queryFn: () => disruptionApi.list(tripId!), retry: false});

export const useDisruption = (id: string | undefined) =>
  useQuery({queryKey: disruptionKeys.detail(id), enabled: !!id, queryFn: () => disruptionApi.get(id!), retry: false});

export const useReportDisruption = (tripId: string | undefined) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: DisruptionReport) => disruptionApi.report(tripId!, input),
    onSuccess: () => client.invalidateQueries({queryKey: disruptionKeys.list(tripId)}),
  });
};

// Every step answers with the whole disruption, which replaces the one on screen. `changesTrip` also refetches the trip.
export const useDisruptionStep = <TInput = void>(
  tripId: string | undefined,
  id: string | undefined,
  step: (input: TInput) => Promise<DisruptionDetail>,
  {changesTrip = false} = {},
) => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: step,
    onSuccess: detail => {
      client.setQueryData(disruptionKeys.detail(id), detail);
      client.invalidateQueries({queryKey: disruptionKeys.list(tripId)});
      if (changesTrip) {
        client.invalidateQueries({queryKey: ['trip', tripId]});
      }
    },
    // a refusal (changed itinerary, already applied) means the screen is out of date
    onError: () => client.invalidateQueries({queryKey: disruptionKeys.detail(id)}),
  });
};
