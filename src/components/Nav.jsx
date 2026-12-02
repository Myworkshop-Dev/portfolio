export default function Nav({ links, profile }) {
  const initials = `${profile.firstName[0]}${profile.lastName[0]}`
  return (
    <header className="nav">
      <div className="container nav-inner">
        <a href="#top" className="logo" aria-label="Back to top">
          <span className="logo-mark">{initials}</span>
          <span className="logo-name">
            {profile.firstName} {profile.lastName}
          </span>
        </a>
        <nav aria-label="Main" className="nav-links">
          <ul>
            {links.map((l) => (
              <li key={l.id}>
                <a href={`#${l.id}`}>{l.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <a href="#contact" className="btn btn-primary nav-cta">
          Let&apos;s talk
        </a>
      </div>
    </header>
  )
}
