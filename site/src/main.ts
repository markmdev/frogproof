import { patternLines } from '../../src/pattern-lines.ts';
import { numberCheck } from '../../src/number-check/index.ts';
import { check } from '../../src/counter/check.ts';
import { drawView, sizeNames } from './check-view.ts';
import { drawResults, type ResultsData } from './results.ts';
import { savedView, type CheckData } from './saved-view.ts';
import { boxState, endState, type BoxState } from './paste-box.ts';
import { readStream, type StreamItem } from './read-stream.ts';
import { bandLines } from './bands.ts';
import { pastedTitle, topWords, ownBandWords, boxStateWords, tryHat, pasteBoxPlaceholder, judgeActiveWords } from './words.ts';
import { JUDGE_HEADER, judgeLink } from './judge-link.ts';
import { pastedSizeNames } from './size-names.ts';
import testHat from '../test-hat.txt';

declare global {
  interface Window {
    turnstile?: {
      render(element: string, options: TurnstileOptions): string;
      reset(widgetId: string): void;
      execute(widgetId: string): void;
      getResponse(widgetId: string): string;
    };
  }
}

interface TurnstileOptions {
  sitekey: string;
  execution: 'execute';
  callback: (token: string) => void;
  'error-callback': () => void;
  'expired-callback': () => void;
}

const name = document.body.dataset.check;
const root = document.getElementById('check');
const results = document.getElementById('results');
const pasteBoxElem = document.getElementById('paste-box');
const boxStateElem = document.getElementById('box-state');
const topButton = document.getElementById('top-button');

const judge = judgeLink(location.href);
if (judge.token !== null) history.replaceState(history.state, '', judge.address);
const judgeHeaders: Record<string, string> = judge.token === null ? {} : { [JUDGE_HEADER]: judge.token };

if (name && root) {
  fetch(`/checks/${name}.json`)
    .then((response) => response.json())
    .then((data: CheckData) => drawView(root, savedView(data)));
}

if (results) {
  fetch('/results.json')
    .then((response) => response.json())
    .then((data: ResultsData) => drawResults(results, data));
}

// Paste box and counting
if (pasteBoxElem && boxStateElem) {
  const siteKey = document.body.dataset.siteKey ?? '';
  let turnstileId: string | undefined;
  let currentPattern = '';
  let currentState: BoxState = { kind: 'empty' };
  let currentReading: string[] = [];
  let judgeActive = false;

  const textarea = document.createElement('textarea');
  textarea.className = 'paste-textarea';
  textarea.placeholder = pasteBoxPlaceholder;
  pasteBoxElem.appendChild(textarea);

  const countLine = document.createElement('div');
  countLine.className = 'paste-count';
  pasteBoxElem.appendChild(countLine);

  const tryButton = document.createElement('button');
  tryButton.type = 'button';
  tryButton.className = 'try-button';
  tryButton.textContent = tryHat;
  pasteBoxElem.appendChild(tryButton);

  tryButton.addEventListener('click', () => {
    textarea.value = testHat;
    updateCountLine();
    updateBoxState(null);
    textarea.focus();
    document.getElementById('count-button')?.focus();
    textarea.scrollTop = 0;
  });

  const updateCountLine = () => {
    const text = textarea.value;
    const lines = text === '' ? 0 : patternLines(text).length;
    const chars = text.length;
    const over = chars > 30_000;
    const marked = over ? `<mark>${chars.toLocaleString()}</mark>` : chars.toLocaleString();
    countLine.innerHTML = lines > 0 ? `${lines} lines · ${marked} of 30,000 characters` : '';
    countLine.className = over ? 'paste-count paste-over' : 'paste-count';
  };

  const drawBoxState = (state: BoxState) => {
    const words = boxStateWords[state.kind];
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'count-button';
    button.className = 'button';
    button.textContent = words.button;
    button.disabled = state.kind === 'empty' || state.kind === 'over' || state.kind === 'day' || state.kind === 'paused' || state.kind === 'unreachable';

    const stateBox = document.createElement('div');
    stateBox.className = 'box-state';

    if (state.kind !== 'ready') {
      const stateWords = document.createElement('div');
      stateWords.className = state.kind === 'over' || state.kind === 'robot' || state.kind === 'unreachable' || state.kind === 'nothing' || state.kind === 'dropped' ? 'state-words state-problem' : 'state-words';
      
      if ('bold' in words) {
        const bold = document.createElement('div');
        bold.className = 'state-bold';
        if (state.kind === 'day') {
          const time = new Date(state.opens).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          bold.textContent = `${words.bold} ${time}.`;
        } else if (state.kind === 'dropped') {
          bold.textContent = `${words.bold} line ${state.at} of ${state.of}.`;
        } else {
          bold.textContent = words.bold;
        }
        stateWords.appendChild(bold);
      }

      if ('plain' in words) {
        const plain = document.createElement('div');
        plain.className = 'state-plain';
        plain.textContent = words.plain;
        stateWords.appendChild(plain);
      }

      stateBox.appendChild(stateWords);
    }

    const keeps = document.createElement('div');
    keeps.className = 'box-keeps';
    keeps.textContent = ownBandWords.keeps;
    
    boxStateElem.innerHTML = '';
    boxStateElem.appendChild(button);
    boxStateElem.appendChild(stateBox);
    boxStateElem.appendChild(keeps);

    if (judgeActive) {
      const judgeLabel = document.createElement('div');
      judgeLabel.className = 'box-judge';
      judgeLabel.textContent = judgeActiveWords;
      boxStateElem.appendChild(judgeLabel);
    }

    button.addEventListener('click', startCounting);

    // Update frog
    const frog = document.querySelector('.own-band .frog') as HTMLImageElement | null;
    if (frog) {
      frog.src = state.kind === 'day' || state.kind === 'paused' ? '/frog-asleep.svg' : '/frog.svg';
    }
  };

  const updateBoxState = async (server: { state: 'open' } | { state: 'day'; opens: string } | { state: 'paused' } | { refused: 'length' | 'turnstile' } | null) => {
    currentState = boxState(textarea.value, server, currentState);
    drawBoxState(currentState);

    if (!judgeActive && !turnstileId && currentState.kind !== 'unreachable' && currentState.kind !== 'day' && currentState.kind !== 'paused') {
      await loadTurnstile();
    }
  };

  const loadTurnstile = (): Promise<void> => {
    return new Promise((resolve) => {
      if (window.turnstile) {
        renderTurnstile();
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload = () => {
        renderTurnstile();
        resolve();
      };
      script.onerror = () => {
        currentState = { kind: 'robot' };
        drawBoxState(currentState);
        resolve();
      };
      document.head.appendChild(script);
    });
  };

  let currentResolve: ((token: string) => void) | null = null;
  let currentReject: ((error: Error) => void) | null = null;

  const renderTurnstile = () => {
    if (!window.turnstile) return;
    const container = document.createElement('div');
    container.id = 'turnstile-container';
    container.style.display = 'none';
    document.body.appendChild(container);
    
    turnstileId = window.turnstile.render('#turnstile-container', {
      sitekey: siteKey,
      execution: 'execute',
      callback: (token: string) => {
        if (currentResolve) {
          currentResolve(token);
          currentResolve = null;
          currentReject = null;
        }
      },
      'error-callback': () => {
        if (currentReject) {
          currentReject(new Error('Turnstile error'));
          currentResolve = null;
          currentReject = null;
        } else {
          currentState = { kind: 'robot' };
          drawBoxState(currentState);
        }
      },
      'expired-callback': () => {
        if (currentReject) {
          currentReject(new Error('Turnstile expired'));
          currentResolve = null;
          currentReject = null;
        } else {
          currentState = { kind: 'robot' };
          drawBoxState(currentState);
        }
      },
    });
  };

  const getTurnstileToken = (): Promise<string> => {
    return new Promise((resolve, reject) => {
      if (!turnstileId || !window.turnstile) {
        reject(new Error('Turnstile not ready'));
        return;
      }

      currentResolve = resolve;
      currentReject = reject;
      window.turnstile.reset(turnstileId);
      window.turnstile.execute(turnstileId);
    });
  };

  const startCounting = async () => {
    currentPattern = textarea.value;

    let token = '';
    if (!judgeActive) {
      try {
        token = await getTurnstileToken();
      } catch {
        currentState = { kind: 'robot' };
        drawBoxState(currentState);
        return;
      }
    }

    try {
      const response = await fetch('/api/read', {
        method: 'POST',
        headers: judgeHeaders,
        body: JSON.stringify({ pattern: currentPattern, token }),
      });

      const contentType = response.headers.get('content-type');
      
      if (contentType?.includes('application/json')) {
        const json = await response.json();
        await updateBoxState(json);
        return;
      }

      if (contentType?.includes('application/x-ndjson')) {
        await handleStream(response);
        return;
      }

      currentState = { kind: 'unreachable' };
      drawBoxState(currentState);
    } catch {
      currentState = { kind: 'unreachable' };
      drawBoxState(currentState);
    }
  };

  const handleStream = async (response: Response) => {
    if (topButton) {
      topButton.textContent = topWords.buttonAgain;
    }

    const words = currentPattern;
    const lines = patternLines(words);
    currentReading = [];

    if (root) {
      const view = {
        title: pastedTitle,
        under: { kind: 'pasted' as const, lines: lines.length, sizes: 0 },
        sizeNames: [],
        words: lines,
        checked: [],
        result: { sizes: 0, lines: [] },
        notes: {},
        reading: { at: 1 },
      };
      drawView(root, view);
      root.scrollIntoView({ behavior: 'smooth' });
    }

    try {
      for await (const item of readStream(response)) {
        if ('line' in item) {
          currentReading.push(item.line);
          
          const checked = numberCheck(currentReading.join('\n'), words);
          const result = check(checked.map((c) => c.text).join('\n'));
          
          if (root) {
            const bands = bandLines(checked);
            const lastBand = bands.length > 0 ? bands[bands.length - 1] : 1;
            
            const view = {
              title: pastedTitle,
              under: { kind: 'pasted' as const, lines: lines.length, sizes: result.sizes },
              sizeNames: sizeNames(pastedSizeNames(lines, result.sizes), result.sizes),
              words: lines,
              checked,
              result,
              notes: {},
              reading: { at: lastBand ?? 1 },
            };
            drawView(root, view);
          }
        } else if ('end' in item) {
          const checked = numberCheck(currentReading.join('\n'), words);
          const result = check(checked.map((c) => c.text).join('\n'));
          const hasColour = result.lines.some((line) => 
            line.sizes.some((size) => size.worked && size.colour !== null)
          );
          
          const bands = bandLines(checked);
          const lastBand = bands.length > 0 ? bands[bands.length - 1] : null;
          const state = endState(item.end, hasColour, lastBand, lines.length);
          
          if (state === 'counted' && root) {
            const view = {
              title: pastedTitle,
              under: { kind: 'pasted' as const, lines: lines.length, sizes: result.sizes },
              sizeNames: sizeNames(pastedSizeNames(lines, result.sizes), result.sizes),
              words: lines,
              checked,
              result,
              notes: {},
            };
            drawView(root, view);
          } else {
            currentState = state as BoxState;
            drawBoxState(currentState);
          }
          return;
        } else if ('refused' in item) {
          await updateBoxState({ refused: item.refused });
          return;
        } else if ('state' in item) {
          if (item.state === 'day') {
            await updateBoxState({ state: 'day', opens: item.opens });
          } else {
            await updateBoxState({ state: 'paused' });
          }
          return;
        }
      }
    } catch {
      currentState = { kind: 'unreachable' };
      drawBoxState(currentState);
    }
  };

  textarea.addEventListener('input', () => {
    updateCountLine();
    if (currentState.kind !== 'day' && currentState.kind !== 'paused' && currentState.kind !== 'unreachable') {
      updateBoxState(null);
    }
  });

  updateCountLine();

  // Load initial state
  fetch('/api/state', { headers: judgeHeaders })
    .then((response) => response.json())
    .then((state: ({ state: 'open' } | { state: 'day'; opens: string } | { state: 'paused' }) & { judge?: true }) => {
      judgeActive = state.judge === true;
      if (state.state === 'day') {
        updateBoxState({ state: 'day', opens: state.opens });
      } else if (state.state === 'paused') {
        updateBoxState({ state: 'paused' });
      } else {
        updateBoxState({ state: 'open' });
      }
    })
    .catch(() => {
      currentState = { kind: 'unreachable' };
      drawBoxState(currentState);
    });
}
