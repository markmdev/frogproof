import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JUDGE_HEADER as SITE_HEADER, judgeLink } from '../site/src/judge-link.ts';
import { JUDGE_HEADER as WORKER_HEADER } from '../worker/judge.ts';

test('a judge link gives up its token and leaves an address without it', () => {
  assert.deepEqual(judgeLink('https://frogproof.dev/?judge=0a1b2c3d4e5f60718293a4b5c6d7e8f9#count-it'), {
    token: '0a1b2c3d4e5f60718293a4b5c6d7e8f9',
    address: '/#count-it',
  });
  assert.deepEqual(judgeLink('https://frogproof.dev/patterns/elf-hat/?from=results&judge=abc123'), {
    token: 'abc123',
    address: '/patterns/elf-hat/?from=results',
  });
});

test('an address without a judge token is left as it is', () => {
  assert.deepEqual(judgeLink('https://frogproof.dev/?x=1#count-it'), { token: null, address: '/?x=1#count-it' });
  assert.deepEqual(judgeLink('https://frogproof.dev/?judge='), { token: null, address: '/' });
});

test('the site sends the judge token in the header the Worker reads', () => {
  assert.equal(SITE_HEADER, WORKER_HEADER);
});
