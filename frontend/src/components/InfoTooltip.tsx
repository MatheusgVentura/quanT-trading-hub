import { useRef, useState } from "react";
import { HelpCircle } from "lucide-react";

interface InfoTooltipProps {
  title: string;
  description: string;
  howToRead?: string;
}

export function InfoTooltip({
  title,
  description,
  howToRead,
}: InfoTooltipProps) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(
    null
  );

  const show = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popupWidth = 280;
    const left = Math.min(
      window.innerWidth - popupWidth - 12,
      Math.max(12, rect.left - popupWidth / 2 + rect.width / 2)
    );
    const top =
      rect.bottom + 140 > window.innerHeight ? rect.top - 8 : rect.bottom + 8;
    setCoords({ top, left });
  };

  const hide = () => setCoords(null);

  return (
    <span className="inline-flex items-center">
      <button
        ref={triggerRef}
        type="button"
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        aria-label={`Explicação: ${title}`}
        className="text-[#5C6473] hover:text-[#E6E8EC] transition-colors cursor-help p-0.5"
      >
        <HelpCircle className="w-3 h-3" />
      </button>

      {coords && (
        <div
          role="tooltip"
          style={{
            position: "fixed",
            top: coords.top,
            left: coords.left,
            width: 280,
          }}
          className="z-50 pointer-events-none border border-[#2F3542] bg-[#16191F] p-2.5 shadow-2xl text-left font-sans normal-case tracking-normal"
        >
          <div className="font-mono text-[11px] font-semibold text-[#E6E8EC] mb-1">
            {title}
          </div>
          <p className="text-[11px] leading-relaxed text-[#C8CDD6]">
            {description}
          </p>
          {howToRead && (
            <p className="mt-1.5 pt-1.5 border-t border-[#22262F] text-[10px] leading-relaxed text-[#8B93A1]">
              <span className="text-[#E6E8EC] font-medium">Como ler: </span>
              {howToRead}
            </p>
          )}
        </div>
      )}
    </span>
  );
}
