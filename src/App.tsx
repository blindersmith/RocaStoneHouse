import { lazy, Suspense, useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { retryImport, useUpdates } from './lib/update';
import { QAOverlay } from './qa/QA';
import { loadAvailability, useAvailability } from './data/availability';

// The site is one page (the listing) plus the owner's admin desk. Each is its
// own chunk.
const Listing = lazy(retryImport(() => import('./variants/listing/Listing')));
const Admin = lazy(retryImport(() => import('./admin/Admin')));

/** Old addresses still land somewhere. The site used to live under
 *  /stonehouse (Netlify redirects those first; this covers a local run), and
 *  /listing/... keeps its sub-page; the retired design layouts
 *  (/otherstone/..., /royal and the rest) go to the site. */
function OldPath({ keep }: { keep: boolean }) {
  const { '*': rest = '' } = useParams();
  const { search, hash } = useLocation();
  return <Navigate replace to={`/${keep ? rest : ''}${keep ? search : ''}${hash}`} />;
}

const RETIRED = ['otherstone', 'royal', 'estate', 'collage', 'studio', 'planner'];

export function App() {
  useUpdates();
  // booked dates from the admin page; everything re-renders when they arrive
  useAvailability();
  useEffect(() => {
    loadAvailability();
  }, []);
  return (
    <Suspense fallback={<div className="loading" aria-label="Loading" />}>
      <QAOverlay />
      <Routes>
        <Route path="/admin/*" element={<Admin />} />
        <Route path="/stonehouse/*" element={<OldPath keep />} />
        <Route path="/listing/*" element={<OldPath keep />} />
        {RETIRED.map((slug) => (
          <Route key={slug} path={`/${slug}/*`} element={<OldPath keep={false} />} />
        ))}
        <Route path="/*" element={<Listing />} />
        <Route
          path="*"
          element={
            <main className="notfound">
              <h1>That page isn’t here</h1>
              <Link to="/">Go to the Stone House</Link>
            </main>
          }
        />
      </Routes>
    </Suspense>
  );
}
