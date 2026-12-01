export function pastedSizeNames(words: string[], count: number): string[] {
  for (const line of words) {
    const lower = line.toLowerCase();
    if (!lower.startsWith('size') && !lower.startsWith('sizes')) continue;
    
    const sizeWord = lower.startsWith('sizes') ? 'sizes' : 'size';
    const after = line.slice(sizeWord.length);
    if (after.length === 0) continue;
    
    const startsWithColon = after[0] === ':';
    const startsWithSpace = after[0] === ' ';
    
    if (!startsWithColon && !startsWithSpace) {
      const names = after
        .split(/[\(\)\[\],\/\s]/)
        .map(s => s.trim())
        .filter(s => s !== '')
        .map(s => s.replace(/\.$/, ''))
        .filter(s => s !== '' && s.toLowerCase() !== 'only');
      
      return names.length === count ? names : [];
    }
    
    const rest = after.slice(1).trim();
    const names = rest
      .split(/[\(\)\[\],\/\s]/)
      .map(s => s.trim())
      .filter(s => s !== '')
      .map(s => s.replace(/\.$/, ''))
      .filter(s => s !== '' && s.toLowerCase() !== 'only');
    
    return names.length === count ? names : [];
  }
  
  return [];
}
