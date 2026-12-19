// A suspended account (ADMIN-006): the backend answers 403 { code: "ACCOUNT_SUSPENDED", reason, until } to the
// sign-in and to every authenticated request. The notice survives the redirect to the login page.

export interface SuspensionNotice {
  reason: string;
  // end of the suspension (ISO date); null = indefinite
  until: string | null;
}

const KEY = 'suspensionNotice';
export const SUSPENDED_CODE = 'ACCOUNT_SUSPENDED';

// The notice inside an error response of the backend, if it is a suspension.
export const noticeFromError = (error: unknown): SuspensionNotice | null => {
  const response = (error as {response?: {status?: number; data?: {code?: string; reason?: string; until?: string | null}}})?.response;
  if (response?.status !== 403 || response.data?.code !== SUSPENDED_CODE) {
    return null;
  }
  return {reason: response.data.reason ?? '', until: response.data.until ?? null};
};

export const saveNotice = (notice: SuspensionNotice) => {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(notice));
  } catch {
    // storage blocked: the notice is just not kept
  }
};

export const readNotice = (): SuspensionNotice | null => {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SuspensionNotice) : null;
  } catch {
    return null;
  }
};

export const clearNotice = () => {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // nothing to clear
  }
};
