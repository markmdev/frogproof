import { patternLines } from '../../src/pattern-lines.ts';
import { numberCheck } from '../../src/number-check/index.ts';
import { check } from '../../src/counter/check.ts';
import { drawView } from './check-view.ts';
import { drawResults, type ResultsData } from './results.ts';
import { savedView, type CheckData } from './saved-view.ts';
import { boxState, endState, type BoxState } from './paste-box.ts';
import { readStream, type StreamItem } from './read-stream.ts';
import { bandLines, entryBands } from './bands.ts';
import { pastedTitle, topWords, ownBandWords, boxStateWords, tryHat } from './words.ts';
import testHat from '../test-hat.txt';

const name = document.body.dataset.check;
const root = document.getElementById('check');
const results = document.getElementById('results');
const pasteBoxElem = document.getElementById('paste-box');
const boxStateElem = document.getElementById('box-state');
const topButton = document.getElementById('top-button');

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

  const textarea = document.createElement('textarea');
  textarea.className = 'paste-textarea';
  textarea.placeholder = 'Paste the written directions here, from the cast-on to the bind-off.';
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
    button.disabled = state.kind === 'empty' || state.kind === 'over' || state.kind === 'paused' || state.kind === 'unreachable';

    const stateBox = document.createElement('div');
    stateBox.className = 'box-state';

    if (state.kind !== 'ready') {
      const stateWords = document.createElement('div');
      stateWords.className = state.kind === 'over' || state.kind === 'robot' || state.kind === 'unreachable' || state.kind === 'nothing' || state.kind === 'dropped' ? 'box-words box-problem' : 'box-words';
      
      if ('bold' in words) {
        const bold = document.createElement('div');
        bold.className = 'box-bold';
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
        plain.className = 'box-plain';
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

    if (!turnstileId && currentState.kind !== 'unreachable') {
      await loadTurnstile();
    }
  };

  const loadTurnstile = (): Promise<void> => {
    return new Promise((resolve) => {
      if ((window as any).turnstile) {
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

  const renderTurnstile = () => {
    if (!(window as any).turnstile) return;
    const container = document.createElement('div');
    container.id = 'turnstile-container';
    container.style.display = 'none';
    document.body.appendChild(container);
    
    turnstileId = (window as any).turnstile.render('#turnstile-container', {
      sitekey: siteKey,
      execution: 'execute',
      callback: () => {},
      'error-callback': () => {
        currentState = { kind: 'robot' };
        drawBoxState(currentState);
      },
    });
  };

  const startCounting = async () => {
    if (!turnstileId || !(window as any).turnstile) {
      currentState = { kind: 'robot' };
      drawBoxState(currentState);
      return;
    }

    currentPattern = textarea.value;
    (window as any).turnstile.reset(turnstileId);
    (window as any).turnstile.execute(turnstileId);

    // Wait for token
    await new Promise((resolve) => setTimeout(resolve, 100));
    const token = (window as any).turnstile.getResponse(turnstileId);
    
    if (!token) {
      currentState = { kind: 'robot' };
      drawBoxState(currentState);
      return;
    }

    try {
      const response = await fetch('/api/read', {
        method: 'POST',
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
    // Show "Your pattern" immediately
    if (topButton) {
      topButton.textContent = topWords.buttonAgain;
    }

    const words = currentPattern;
    const lines = patternLines(words);
    currentReading = [];

    // Draw initial view
    if (root) {
      root.innerHTML = '';
      const titleBand = document.createElement('div');
      titleBand.className = 'row title-band';
      titleBand.innerHTML = `
        <div class="paper">
          <div class="paper-head">THE PATTERN SAYS</div>
          <h1 class="pattern-title">${pastedTitle}</h1>
          <div class="pattern-under">Pasted just now · ${lines.length} lines</div>
        </div>
        <div class="seam"></div>
        <div class="slate">
          <div class="slate-head">THE COUNT SAYS</div>
          <h2 class="slate-headline chalk">Reading line 0 of ${lines.length}</h2>
        </div>
      `;
      root.appendChild(titleBand);

      // Add all pattern lines
      lines.forEach((line, i) => {
        const band = document.createElement('div');
        band.className = 'row band';
        band.innerHTML = `
          <div class="paper">
            <div class="line-number">${i + 1}</div>
            <div class="line-words">${escapeHtml(line)}</div>
          </div>
          <div class="seam"></div>
          <div class="slate"></div>
        `;
        root.appendChild(band);
      });

      root.scrollIntoView({ behavior: 'smooth' });
    }

    let lastBandLine: number | null = null;

    try {
      for await (const item of readStream(response)) {
        if ('line' in item) {
          currentReading.push(item.line);
          
          const checked = numberCheck(currentReading.join('\n'), words);
          const result = check(checked.map((c) => c.text).join('\n'));
          
          // Update view with current reading
          if (root) {
            const view = {
              title: pastedTitle,
              under: { kind: 'pasted' as const, lines: lines.length, sizes: result.sizes },
              sizeNames: Array.from({ length: result.sizes }, (_, i) => String(i + 1)),
              words: lines,
              checked,
              result,
              notes: {},
              reading: { at: currentReading.length },
            };
            drawView(root, view);
            
            const bands = entryBands(checked);
            if (currentReading.length > 0) {
              const lastEntry = bands[currentReading.length - 1];
              if (lastEntry) {
                lastBandLine = lastEntry.line;
              }
            }
          }
        } else if ('end' in item) {
          const checked = numberCheck(currentReading.join('\n'), words);
          const result = check(checked.map((c) => c.text).join('\n'));
          const hasColour = result.lines.some((line) => 
            line.sizes.some((size) => size.worked && size.colour !== null)
          );
          
          const state = endState(item.end, hasColour, lastBandLine, lines.length);
          
          if (state === 'counted' && root) {
            const view = {
              title: pastedTitle,
              under: { kind: 'pasted' as const, lines: lines.length, sizes: result.sizes },
              sizeNames: Array.from({ length: result.sizes }, (_, i) => String(i + 1)),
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

  const escapeHtml = (text: string): string =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  textarea.addEventListener('input', () => {
    updateCountLine();
    updateBoxState(null);
  });

  updateCountLine();

  // Load initial state
  fetch('/api/state')
    .then((response) => response.json())
    .then((state: { state: 'open' } | { state: 'day'; opens: string } | { state: 'paused' }) => {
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
