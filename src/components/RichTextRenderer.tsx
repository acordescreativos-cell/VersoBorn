import type { ReactNode } from 'react';
import type { TextAlignment } from '../types';

interface RichTextRendererProps {
  text: string;
  alignment?: TextAlignment;
  className?: string;
}

/**
 * Safely renders lightweight Wattpad-style formatting tokens (**bold**, *italic*, __underline__)
 * and scene separators (✦) using pure React JSX — zero raw HTML injection.
 */
function renderInlineTokens(line: string, keyPrefix: string): ReactNode[] {
  const regex = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*)/g;
  const parts = line.split(regex);
  return parts.map((part, idx) => {
    const k = `${keyPrefix}-${idx}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={k} className="font-bold text-[#F9F4E8]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
      return (
        <span key={k} className="underline underline-offset-4 decoration-[#F4C96B]/70">
          {part.slice(2, -2)}
        </span>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={k} className="italic text-[#EDE8D8]">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={k}>{part}</span>;
  });
}

export function RichTextRenderer({
  text,
  alignment = 'left',
  className = '',
}: RichTextRendererProps) {
  const alignClass =
    alignment === 'center'
      ? 'text-center'
      : alignment === 'right'
        ? 'text-right'
        : 'text-left';

  const paragraphs = text.split(/\n{2,}/);

  return (
    <div className={`flex flex-col gap-5 ${alignClass} ${className}`}>
      {paragraphs.map((para, pIdx) => {
        const trimmed = para.trim();
        if (!trimmed) return null;

        if (trimmed === '✦' || trimmed === '***' || trimmed === '---') {
          return (
            <div
              key={`sep-${pIdx}`}
              className="flex items-center justify-center gap-3 py-2 text-[#F4C96B]/85"
              aria-hidden="true"
            >
              <span className="h-[1px] w-12 bg-[#F4C96B]/30" />
              <span className="text-sm">✦</span>
              <span className="h-[1px] w-12 bg-[#F4C96B]/30" />
            </div>
          );
        }

        const lines = para.split('\n');
        return (
          <p
            key={`p-${pIdx}`}
            className="text-base sm:text-[17px] leading-[1.85] text-[#E6E2D6] whitespace-pre-wrap"
          >
            {lines.map((line, lIdx) => (
              <span key={`l-${pIdx}-${lIdx}`}>
                {renderInlineTokens(line, `t-${pIdx}-${lIdx}`)}
                {lIdx < lines.length - 1 && <br />}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
