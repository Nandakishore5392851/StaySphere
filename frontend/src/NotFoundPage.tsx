import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return <main id="main-content" tabIndex={-1} className="recovery-page">
    <Link to="/">StaySphere</Link>
    <p>404</p>
    <h1>Page not found.</h1>
    <p>The link may be incorrect or the page has moved. Continue browsing properties or open your account.</p>
    <p><Link to="/">Browse property listings</Link></p>
    <p><Link to="/account">My account</Link></p>
  </main>;
}
