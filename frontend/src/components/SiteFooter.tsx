export function SiteFooter() {
  return <footer className="site-footer">
    <div className="footer-brand"><strong>eventora<span className="brand-period">.</span></strong><p>Discover events. Book tickets.</p></div>
    <p className="footer-copyright">© {new Date().getFullYear()} Trushant Rathod. All rights reserved.</p>
  </footer>;
}
