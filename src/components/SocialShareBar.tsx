import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';

interface SocialShareBarProps {
  title: string;
  text: string;
  url?: string;
}

export function SocialShareBar({ title, text, url }: SocialShareBarProps) {
  const [igFeedback, setIgFeedback] = useState(false);

  const shareUrl = url ?? (typeof window !== 'undefined' ? window.location.href : '');
  const fullMessage = `${text}${shareUrl ? `\n${shareUrl}` : ''}`;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(fullMessage)}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl,
  )}&quote=${encodeURIComponent(text)}`;

  const handleInstagramShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title, text, url: shareUrl });
        return;
      }
    } catch {
      // User cancelled native share or unavailable — fall back to clipboard copy
    }

    try {
      await navigator.clipboard.writeText(fullMessage);
      setIgFeedback(true);
      window.setTimeout(() => setIgFeedback(false), 3500);
    } catch {
      setIgFeedback(true);
      window.setTimeout(() => setIgFeedback(false), 3500);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-1.5 text-xs text-[#B0B7CF]">
        <Share2 className="w-3.5 h-3.5" />
        <span>Compartir en redes</span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] px-3 rounded-xl bg-[#1F4A33]/60 hover:bg-[#1F4A33] border border-[#25D366]/30 text-[#E7FAEE] text-xs font-semibold flex items-center justify-center transition-colors whitespace-nowrap"
        >
          WhatsApp
        </a>

        <button
          type="button"
          onClick={() => void handleInstagramShare()}
          className="min-h-[44px] px-3 rounded-xl bg-[#422038]/60 hover:bg-[#572949] border border-[#E1306C]/35 text-[#FBE8EF] text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
        >
          {igFeedback ? (
            <>
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>Copiado</span>
            </>
          ) : (
            <span>Instagram</span>
          )}
        </button>

        <a
          href={facebookHref}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[44px] px-3 rounded-xl bg-[#1C2F4E]/65 hover:bg-[#243E68] border border-[#1877F2]/35 text-[#E8F1FE] text-xs font-semibold flex items-center justify-center transition-colors whitespace-nowrap"
        >
          Facebook
        </a>
      </div>

      {igFeedback && (
        <p className="text-[11px] text-[#EDE8D8] leading-snug">
          Lista copiada. Ábrela en Instagram y pégala en tu historia o biografía.
        </p>
      )}
    </div>
  );
}
