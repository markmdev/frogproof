export const JUDGE_HEADER = 'X-Judge-Token';

const SHORTEST = 16;

const digest = async (text: string): Promise<Uint8Array> =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

export const isJudge = async (supplied: string | null, secret: string | undefined): Promise<boolean> => {
  if (secret === undefined || secret.length < SHORTEST || supplied === null) return false;
  const [given, expected] = await Promise.all([digest(supplied), digest(secret)]);
  return given.reduce((difference, byte, at) => difference | (byte ^ expected[at]!), 0) === 0;
};
