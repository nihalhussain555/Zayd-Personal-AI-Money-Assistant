export function PageIntro({ eyebrow, title, description, actions }) {
  return <div className="page-intro">
    <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
    {actions && <div className="intro-actions">{actions}</div>}
  </div>
}
