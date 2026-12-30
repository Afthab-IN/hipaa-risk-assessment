import { ArrowCounterClockwiseIcon, ListIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useCurrent, useStore } from '../app/store';
import { ConfirmButton } from './kit';

function BrandMark() {
  return (
    <svg className="brand-mark" width="34" height="34" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#13335c" />
      <rect x="7" y="6" width="18" height="21" rx="3" fill="#fff" />
      <rect x="12" y="4" width="8" height="5" rx="2" fill="#6cc6a0" />
      <path
        d="M10 18h3l2-4 3 7 2-3h2"
        fill="none"
        stroke="#0b2545"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { reset, notices, dismiss } = useStore();
  const current = useCurrent();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);

  const wizardHref = current ? `/a/${current.id}/${current.currentStep}` : '/assessments';
  const reportHref = current ? `/a/${current.id}/report` : '/assessments';
  const p = loc.pathname;
  const links = [
    { label: 'Overview', to: '/', active: p === '/' },
    { label: 'Assessment', to: wizardHref, active: /^\/a\/[^/]+\/(?!report$)/.test(p) },
    { label: 'Report', to: reportHref, active: /^\/a\/[^/]+\/report$/.test(p) },
    { label: 'All assessments', to: '/assessments', active: p.startsWith('/assessments') },
    { label: 'Library', to: '/library', active: p.startsWith('/library') },
  ];

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-in">
          <Link to="/" className="brand" aria-label="Cedarline Health Security Risk Assessment, overview">
            <BrandMark />
            <span className="brand-text">
              <span className="brand-name">Cedarline Health</span>
              <span className="brand-sub">HIPAA Security Risk Assessment</span>
            </span>
          </Link>
          <button
            type="button"
            className="btn btn-ghost-dark btn-sm menu-btn"
            aria-expanded={open}
            aria-controls="main-nav"
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <XIcon size={18} aria-hidden /> : <ListIcon size={18} aria-hidden />}
            Menu
          </button>
          <nav id="main-nav" className={`nav ${open ? 'open' : ''}`} aria-label="Main">
            {links.map((l) => (
              <Link key={l.label} to={l.to} aria-current={l.active ? 'page' : undefined}>
                {l.label}
              </Link>
            ))}
            <span className="reset-mobile">
              <ConfirmButton
                className="btn btn-ghost-dark btn-sm"
                label="Reset demo data"
                confirmLabel="Reset everything"
                onConfirm={() => void reset()}
              />
            </span>
          </nav>
          <span className="reset">
            <ConfirmButton
              className="btn btn-ghost-dark btn-sm"
              label={
                <>
                  <ArrowCounterClockwiseIcon size={16} aria-hidden /> Reset demo data
                </>
              }
              confirmLabel="Reset everything"
              onConfirm={() => void reset()}
            />
          </span>
        </div>
      </header>
      <main id="main" className="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="footer">
        <div className="footer-in">
          <p>
            Cedarline Health is fictional and every person, vendor and record here is invented. This tool
            supports the risk analysis and risk management that HIPAA requires; it is not legal advice and
            does not certify compliance. Data stays in this browser.
          </p>
          <p>
            Built by <a href="https://afthab-in.github.io/">Syed Afthab</a>
          </p>
        </div>
      </footer>
      <div className="notices" aria-live="polite" role="status">
        {notices.map((n) => (
          <div key={n.id} className={`notice ${n.tone === 'error' ? 'notice-error' : ''}`}>
            <span>{n.text}</span>
            <button type="button" onClick={() => dismiss(n.id)} aria-label="Dismiss">
              <XIcon size={16} aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
