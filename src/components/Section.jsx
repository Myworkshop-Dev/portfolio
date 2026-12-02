// Shared wrapper so every section has the same heading style.
export default function Section({ id, kicker, title, intro, children }) {
  return (
    <section className="section" id={id} aria-labelledby={`${id}-title`}>
      <div className="container">
        <div className="section-head">
          <span className="kicker">{kicker}</span>
          <h2 className="section-title" id={`${id}-title`}>
            {title}
          </h2>
          {intro && <p className="section-intro">{intro}</p>}
        </div>
        {children}
      </div>
    </section>
  )
}
