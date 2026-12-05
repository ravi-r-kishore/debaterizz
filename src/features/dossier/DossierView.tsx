import { CoverBanner } from '../../components/art/CoverBanner';
import { DossierMarkdown } from './DossierMarkdown';
import { dossierStrings as s } from './strings';

export interface DossierViewProps {
  motion: string;
  body: string;
  authorName: string | null;
  facultyVerified: boolean;
}

/** Read-only dossier page. The body is always rendered through the safe renderer. */
export function DossierView({ motion, body, authorName, facultyVerified }: DossierViewProps) {
  return (
    <article className="dossier-print mx-auto max-w-[720px] space-y-4 text-[18px] leading-relaxed">
      <CoverBanner category={motion} />
      <h1>{motion}</h1>
      <p className="flex flex-wrap items-center gap-2 text-muted">
        {authorName ? <span>{s.by(authorName)}</span> : null}
        {facultyVerified ? (
          <span className="rounded-full border border-border px-3 font-semibold">{s.facultyVerified}</span>
        ) : null}
      </p>
      <DossierMarkdown source={body} />
    </article>
  );
}
