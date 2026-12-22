import React from 'react';
import { ExternalLink, Play } from 'lucide-react';

export interface GroundedLink {
  url: string;
  title: string;
  isVideo: boolean;
  youtubeId?: string;
}

function isSafeUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInline(text: string): React.ReactNode[] {
  // Parse **bold** and [label](url) safely into React nodes
  const tokenRegex = /(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#111318] dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (linkMatch && isSafeUrl(linkMatch[2])) {
      return (
        <a
          key={idx}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-orange-600 dark:text-orange-400 underline underline-offset-2 hover:opacity-80"
        >
          {linkMatch[1]}
        </a>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MentorMarkdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: { ordered: boolean; content: string }[] = [];

  const flushList = (keyBase: string) => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    if (isOrdered) {
      elements.push(
        <ol key={keyBase} className="list-decimal list-inside space-y-1 text-xs sm:text-[13px] text-[#3B4250] dark:text-[#CBD2DC] leading-relaxed">
          {listItems.map((it, i) => (
            <li key={i}>{renderInline(it.content)}</li>
          ))}
        </ol>
      );
    } else {
      elements.push(
        <ul key={keyBase} className="list-disc list-inside space-y-1 text-xs sm:text-[13px] text-[#3B4250] dark:text-[#CBD2DC] leading-relaxed">
          {listItems.map((it, i) => (
            <li key={i}>{renderInline(it.content)}</li>
          ))}
        </ul>
      );
    }
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`list_${idx}`);
      return;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList(`list_h_${idx}`);
      elements.push(
        <h4 key={`h_${idx}`} className="text-xs sm:text-sm font-bold text-[#111318] dark:text-white pt-1.5">
          {renderInline(headingMatch[1])}
        </h4>
      );
      return;
    }

    const ulMatch = line.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList(`list_sw_${idx}`);
      listItems.push({ ordered: false, content: ulMatch[1] });
      return;
    }

    const olMatch = line.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList(`list_sw_${idx}`);
      listItems.push({ ordered: true, content: olMatch[1] });
      return;
    }

    flushList(`list_p_${idx}`);
    elements.push(
      <p key={`p_${idx}`} className="text-xs sm:text-[13px] text-[#3B4250] dark:text-[#CBD2DC] leading-relaxed">
        {renderInline(line)}
      </p>
    );
  });

  flushList('list_end');
  return <div className="space-y-2">{elements}</div>;
}

export function GroundedVideoList({ videos, sources }: { videos: GroundedLink[]; sources: GroundedLink[] }) {
  const safeVideos = videos.filter((v) => isSafeUrl(v.url));
  const safeSources = sources.filter((s) => isSafeUrl(s.url));

  if (safeVideos.length === 0 && safeSources.length === 0) return null;

  return (
    <div className="space-y-3 pt-2">
      {safeVideos.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6]">Recommended Video Tutorials</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {safeVideos.map((vid) => (
              <a
                key={vid.url}
                href={vid.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-xl border border-[#E2E5EA] dark:border-[#262C36] bg-[#F5F6F8] dark:bg-[#0F1216] hover:border-orange-500/50 transition-colors overflow-hidden flex items-center gap-3 p-2.5"
              >
                <div className="w-12 h-12 rounded-lg bg-orange-600/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0 group-hover:bg-orange-600 group-hover:text-white transition-colors">
                  <Play className="w-4 h-4 fill-current" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#111318] dark:text-white line-clamp-2 leading-snug">
                    {vid.title}
                  </p>
                  <p className="text-[11px] text-[#5A6270] dark:text-[#949BA6] mt-0.5 flex items-center gap-1">
                    Watch on YouTube <ExternalLink className="w-3 h-3" />
                  </p>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      {safeSources.length > 0 && (
        <div className="space-y-1">
          <p className="text-[11px] font-semibold text-[#5A6270] dark:text-[#949BA6]">References</p>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {safeSources.map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
              >
                <span className="truncate max-w-[220px]">{src.title}</span>
                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
