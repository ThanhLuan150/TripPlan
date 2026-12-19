import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import type {Role} from '@/features/auth/types';
import type {AdminUserCreate, AdminUserUpdate} from '../types';
import {fetchTrip, fetchUser, fetchUsers, patchUser, patchUserRole, postUser, patchUsersStatus, type UserStatusChange} from './api';

export const usersKey = ['admin', 'users'] as const;

export const useAdminUsers = () => useQuery({queryKey: usersKey, queryFn: fetchUsers});

export const useAdminUser = (id: string | undefined) =>
  useQuery({queryKey: [...usersKey, id], queryFn: () => fetchUser(id!), enabled: !!id});

// Every change refetches the list and the open detail page.
const useRefresh = () => {
  const client = useQueryClient();
  return () => client.invalidateQueries({queryKey: usersKey});
};

export const useUpdateUser = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({id, update}: {id: string; update: AdminUserUpdate}) => patchUser(id, update),
    onSuccess: refresh,
  });
};

export const useChangeUserRole = () => {
  const refresh = useRefresh();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({id, role}: {id: string; role: Role}) => patchUserRole(id, role),
    onSuccess: () => {
      // the role counts of the Roles page and the activity log change too
      client.invalidateQueries({queryKey: ['admin', 'roles']});
      client.invalidateQueries({queryKey: ['admin', 'logs']});
      return refresh();
    },
  });
};

export const useCreateUser = () => {
  const refresh = useRefresh();
  return useMutation({mutationFn: (user: AdminUserCreate) => postUser(user), onSuccess: refresh});
};

export const useAdminTrip = (id: string | null) =>
  useQuery({queryKey: ['admin', 'trip', id], queryFn: () => fetchTrip(id!), enabled: !!id});

export const useBulkUserStatus = () => {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ids, status, reason, days, note}: {ids: string[]; status: UserStatusChange; reason?: string; days?: number | null; note?: string}) =>
      patchUsersStatus(ids, status, reason, days, note),
    onSuccess: refresh,
  });
};
