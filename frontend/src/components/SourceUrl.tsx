import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';

/** A source URL holds the IPTV credentials: it stays closed until asked for. */
export function SourceUrl({ url }: { url: string }) {
  const { t } = useTranslation('playlist');
  const titleId = useId();

  return (
    <details className="occ-raw source-url">
      <summary>
        <ChevronRight size={14} aria-hidden="true" />
        <span id={titleId}>{t('drawer.rawUrlSection')}</span>
      </summary>
      <div className="occ-raw-body">
        <pre className="technical-block technical-block--url" tabIndex={0} role="region" aria-labelledby={titleId}>
          {url}
        </pre>
      </div>
    </details>
  );
}
