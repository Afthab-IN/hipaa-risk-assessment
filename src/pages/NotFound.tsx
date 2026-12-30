import { Link } from 'react-router-dom';

export function NotFound() {
  return (
    <div className="sheet sheet-pad stack narrow">
      <h1>Page not found</h1>
      <p className="muted">
        There is no page at this address. The assessment may have been deleted or the link is out of date.
      </p>
      <div className="btn-row">
        <Link className="btn btn-primary" to="/">
          Go to the overview
        </Link>
        <Link className="btn" to="/assessments">
          All assessments
        </Link>
      </div>
    </div>
  );
}
