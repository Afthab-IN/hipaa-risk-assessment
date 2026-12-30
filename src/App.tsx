import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { StoreProvider, useStore } from './app/store';
import { Overview } from './pages/Overview';
import { NotFound } from './pages/NotFound';
import { Shell } from './ui/Shell';

const Wizard = lazy(() => import('./pages/wizard/Wizard'));
const Assessments = lazy(() => import('./pages/Assessments'));
const Library = lazy(() => import('./pages/Library'));

function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skeleton skel-head" />
      <div className="skeleton skel-body" />
    </div>
  );
}

function ResumeAssessment() {
  const { id } = useParams();
  const { get, status } = useStore();
  if (status === 'loading') return <Loading />;
  const a = get(id);
  return <Navigate to={a ? `/a/${a.id}/${a.currentStep}` : '/assessments'} replace />;
}

function Gate({ children }: { children: React.ReactNode }) {
  const { status, error } = useStore();
  if (status === 'error') {
    return (
      <div className="sheet sheet-pad stack" role="alert">
        <h1>The assessment database could not be opened</h1>
        <p>
          This app keeps its data in your browser (IndexedDB). Some private browsing modes and strict settings
          block it. Try a normal window, or allow site data for this page.
        </p>
        <p className="small muted">Details: {error}</p>
      </div>
    );
  }
  return <>{children}</>;
}

export function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Shell>
          <Gate>
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route path="/" element={<Overview />} />
                <Route path="/assessments" element={<Assessments />} />
                <Route path="/library" element={<Library />} />
                <Route path="/a/:id" element={<ResumeAssessment />} />
                <Route path="/a/:id/:step" element={<Wizard />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </Gate>
        </Shell>
      </BrowserRouter>
    </StoreProvider>
  );
}
