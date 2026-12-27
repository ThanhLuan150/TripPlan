import {useEffect, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {landmarkApi} from './api/landmarkApi';

export const landmarkKeys = {
  all: ['landmarks'] as const,
  history: (page: number) => ['landmarks', 'history', page] as const,
  detail: (id: string | undefined) => ['landmarks', 'recognition', id] as const,
  saved: ['landmarks', 'saved'] as const,
  savedOne: (id: string | undefined) => ['landmarks', 'savedOne', id] as const,
};

export const useHistory = (page: number) =>
  useQuery({queryKey: landmarkKeys.history(page), queryFn: () => landmarkApi.history(page), retry: false});

export const useRecognition = (id: string | undefined) =>
  useQuery({queryKey: landmarkKeys.detail(id), enabled: !!id, queryFn: () => landmarkApi.get(id!), retry: false});

export const useSavedLandmarks = () => useQuery({queryKey: landmarkKeys.saved, queryFn: landmarkApi.saved, retry: false});

export const useSavedLandmark = (id: string | undefined) =>
  useQuery({queryKey: landmarkKeys.savedOne(id), enabled: !!id, queryFn: () => landmarkApi.savedOne(id!), retry: false});

// Every change can move a saved mark, a list or a conversation, so all landmark data is read again.
export const useLandmarkChange = <TInput, TResult>(change: (input: TInput) => Promise<TResult>) => {
  const client = useQueryClient();
  return useMutation({mutationFn: change, onSettled: () => client.invalidateQueries({queryKey: landmarkKeys.all})});
};

// An object URL of the private photo, released when the page is left.
export const useLandmarkImage = (id: string | undefined, enabled: boolean) => {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!id || !enabled) {
      return;
    }
    let made: string | undefined;
    let cancelled = false;
    landmarkApi.image(id).then(
      blob => {
        if (!cancelled) {
          made = URL.createObjectURL(blob);
          setUrl(made);
        }
      },
      // the page works without the photo
      () => undefined,
    );
    return () => {
      cancelled = true;
      if (made) {
        URL.revokeObjectURL(made);
      }
      setUrl(undefined);
    };
  }, [id, enabled]);
  return url;
};
