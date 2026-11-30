export function SiteFooter() {
  return (
    <footer className="site-footer">
      <a className="vxvware-mark" href="https://vxvware.com">
        <img src="/vxvware-logo.png" alt="VXVware" width="600" height="468" />
      </a>
      <div>
        <p>
          A little project by <a href="https://vxvware.com">VXVware</a>
        </p>
        <p className="site-credit">
          <a href="https://trevorvincent.com/">Trevor Vincent</a>
          {" & "}
          <a href="https://vprusso.github.io/">Vincent Russo</a>
        </p>
      </div>
    </footer>
  );
}
