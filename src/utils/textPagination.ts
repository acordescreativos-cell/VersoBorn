/**
 * Splits Wattpad-style chapter prose into balanced, readable book pages
 * so text-only stories feel like turning real full-screen pages on mobile.
 */
export function paginateStoryText(body: string, maxCharsPerPage = 640): string[] {
  const cleaned = body.trim();
  if (!cleaned) return [];

  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const pages: string[] = [];
  let currentChunk = '';

  const pushOversizedParagraph = (paragraph: string) => {
    const sentences = paragraph.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) ?? [paragraph];
    for (const rawSentence of sentences) {
      const sentence = rawSentence.trim();
      if (!sentence) continue;

      if (sentence.length > maxCharsPerPage) {
        const words = sentence.split(/\s+/);
        for (const word of words) {
          const candidate = currentChunk ? `${currentChunk} ${word}` : word;
          if (candidate.length > maxCharsPerPage && currentChunk) {
            pages.push(currentChunk.trim());
            currentChunk = word;
          } else {
            currentChunk = candidate;
          }
        }
        continue;
      }

      const candidate = currentChunk ? `${currentChunk} ${sentence}` : sentence;
      if (candidate.length > maxCharsPerPage && currentChunk) {
        pages.push(currentChunk.trim());
        currentChunk = sentence;
      } else {
        currentChunk = candidate;
      }
    }
  };

  for (const para of paragraphs) {
    if (para === '✦' || para === '***' || para === '---') {
      if (currentChunk && currentChunk.length + 12 <= maxCharsPerPage) {
        currentChunk = `${currentChunk}\n\n${para}`;
      } else {
        if (currentChunk) pages.push(currentChunk.trim());
        currentChunk = para;
      }
      continue;
    }

    const candidate = currentChunk ? `${currentChunk}\n\n${para}` : para;
    if (candidate.length <= maxCharsPerPage) {
      currentChunk = candidate;
    } else if (para.length > maxCharsPerPage) {
      if (currentChunk) {
        pages.push(currentChunk.trim());
        currentChunk = '';
      }
      pushOversizedParagraph(para);
    } else {
      if (currentChunk) pages.push(currentChunk.trim());
      currentChunk = para;
    }
  }

  if (currentChunk.trim()) {
    pages.push(currentChunk.trim());
  }

  return pages;
}
