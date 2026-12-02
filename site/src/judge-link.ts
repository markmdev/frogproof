export const JUDGE_HEADER = 'X-Judge-Token';

export type JudgeLink = { token: string | null; address: string };

export const judgeLink = (href: string): JudgeLink => {
  const url = new URL(href);
  const token = url.searchParams.get('judge');
  url.searchParams.delete('judge');
  return { token: token === null || token === '' ? null : token, address: url.pathname + url.search + url.hash };
};
