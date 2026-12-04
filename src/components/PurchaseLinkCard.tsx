import { useEffect, useState } from 'react';
import { ExternalLink, Globe } from 'lucide-react';
import type { PurchaseLinkPreview } from '../types';

interface Props {
  purchaseLink: PurchaseLinkPreview;
  fallbackCoverUrl?: string;
}

export default function PurchaseLinkCard({ purchaseLink, fallbackCoverUrl }: Props) {
  const [imageStep, setImageStep] = useState(0);
  const [faviconBroken, setFaviconBroken] = useState(false);
  const [siteFaviconBroken, setSiteFaviconBroken] = useState(false);
  const faviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(purchaseLink.siteName)}&sz=128`;
  const siteFaviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(purchaseLink.siteName)}&sz=32`;
  const imageCandidates = [purchaseLink.imageUrl, fallbackCoverUrl, faviconUrl].filter(
    (url): url is string => Boolean(url),
  );
  const currentImage = imageCandidates[Math.min(imageStep, imageCandidates.length - 1)];

  useEffect(() => {
    setImageStep(0);
    setFaviconBroken(false);
    setSiteFaviconBroken(false);
  }, [purchaseLink.imageUrl, fallbackCoverUrl, purchaseLink.siteName]);

  return (
    <a
      href={purchaseLink.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3.5 rounded-lg border border-[#2C3440] bg-[#1E242B] p-3 transition-colors hover:bg-[#2C3440]"
    >
      <div className="flex h-20 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded bg-[#14181C]">
        {currentImage && !faviconBroken ? (
          <img
            src={currentImage}
            alt=""
            className={`h-full w-full ${currentImage === faviconUrl ? 'object-contain p-2' : 'object-cover'}`}
            onError={() => {
              if (imageStep < imageCandidates.length - 1) {
                setImageStep((step) => step + 1);
              } else {
                setFaviconBroken(true);
              }
            }}
          />
        ) : (
          <Globe size={24} className="text-[#99AABB]" aria-hidden="true" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-1.5">
          {!siteFaviconBroken ? (
            <img
              src={siteFaviconUrl}
              alt=""
              className="h-4 w-4 flex-shrink-0 rounded-sm"
              onError={() => setSiteFaviconBroken(true)}
            />
          ) : (
            <Globe size={14} className="flex-shrink-0 text-[#99AABB]" aria-hidden="true" />
          )}
          <span className="truncate text-xs text-[#99AABB]">{purchaseLink.siteName}</span>
        </div>
        <p className="line-clamp-2 text-sm font-medium text-white transition-colors group-hover:text-[#00E054]">
          {purchaseLink.title}
        </p>
      </div>

      <ExternalLink
        size={16}
        className="flex-shrink-0 text-[#99AABB] transition-colors group-hover:text-[#00E054]"
        aria-hidden="true"
      />
    </a>
  );
}
