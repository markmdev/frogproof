export function patternLines(text: string): string[] {
  if (text === '') return [];
  const lines = text.split(/\r?\n/);
  if (/\r?\n$/.test(text)) lines.pop();
  return lines;
}

export function numberedPattern(text: string): string {
  return patternLines(text)
    .map((line, i) => `${i + 1}| ${line}`)
    .join('\n');
}
