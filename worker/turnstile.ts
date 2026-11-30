export const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export type FetchFn = (input: string, init: RequestInit) => Promise<Response>;

const form = (token: string, ip: string | null, secret: string): URLSearchParams => {
  const fields = new URLSearchParams({ secret, response: token });
  if (ip) fields.set('remoteip', ip);
  return fields;
};

export const verify = async (token: string, ip: string | null, secret: string, fetchFn: FetchFn): Promise<boolean> => {
  try {
    const answer = await fetchFn(SITEVERIFY, { method: 'POST', body: form(token, ip, secret) });
    const outcome: unknown = await answer.json();
    return typeof outcome === 'object' && outcome !== null && (outcome as { success?: unknown }).success === true;
  } catch {
    return false;
  }
};
