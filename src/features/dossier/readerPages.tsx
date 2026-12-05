import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FacultyVerifyToggle } from './FacultyVerifyToggle';
import { setFacultyVerified } from './model';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ErrorState } from '../shell/States';
import { getSupabase } from '../../lib/supabase';
import { loadViewer, useViewer } from '../session/viewer';
import { ReportButton } from '../reports/ReportButton';
import { DossierView } from './DossierView';
import { LibraryView } from './LibraryView';
import { ReaderTools } from './ReaderTools';
import {
  filtersFromParams,
  loadDossierForReading,
  loadLibrary,
  loadMotionOptions,
  paramsFromFilters,
  reportBrokenLink,
} from './library';
import { libraryStrings as s } from './libraryStrings';

export function DossierLibraryPage() {
  const [params, setParams] = useSearchParams();
  const filters = filtersFromParams(params);
  const list = useQuery({
    queryKey: ['dossier-library', filters],
    queryFn: () => loadLibrary(filters),
    retry: false,
  });
  const motions = useQuery({ queryKey: ['dossier-motions'], queryFn: loadMotionOptions, retry: false });
  const { role } = useViewer(getSupabase);
  if (list.isError) return <ErrorState onRetry={() => void list.refetch()} />;
  return (
    <LibraryView
      showMine={role === 'student' || role === 'mentor'}
      items={list.data?.items ?? []}
      total={list.data?.total ?? 0}
      filters={filters}
      motions={motions.data ?? []}
      onChange={(n) => setParams(paramsFromFilters(n))}
    />
  );
}

export function DossierReadPage() {
  const { id = '' } = useParams();
  const q = useQuery({ queryKey: ['dossier-read', id], queryFn: () => loadDossierForReading(id), retry: false });
  const client = useQueryClient();
  const viewer = useQuery({ queryKey: ['viewer-role'], queryFn: () => loadViewer(getSupabase()), retry: false });
  const canVerify = viewer.data?.role === 'mentor' || viewer.data?.role === 'council';
  if (q.isError) return <ErrorState onRetry={() => void q.refetch()} />;
  if (q.isLoading) return <h1>{s.title}</h1>;
  if (!q.data) {
    return (
      <div className="space-y-4">
        <h1>{s.title}</h1>
        <p>{s.notFound}</p>
        <Link to="/dossiers">{s.back}</Link>
      </div>
    );
  }
  const d = q.data;
  return (
    <div className="space-y-6">
      <DossierView motion={d.motion} body={d.body} authorName={null} facultyVerified={d.verified} />
      {canVerify ? (
        <div className="mx-auto max-w-[720px]">
          <FacultyVerifyToggle
            verified={d.verified}
            onSet={async (on) => {
              await setFacultyVerified(d.id, on);
              await client.invalidateQueries({ queryKey: ['dossier-read', id] });
            }}
          />
        </div>
      ) : null}
      <div className="mx-auto max-w-[720px]">
        <ReportButton type="dossier" id={d.id} label="Report this dossier" />
      </div>
      {/* Same column as the dossier, so the print button lines up with the text (live check 2026-12-05). */}
      <div className="mx-auto max-w-[720px]">
        <ReaderTools body={d.body} onReport={(url) => reportBrokenLink(d.id, url)} />
      </div>
    </div>
  );
}
