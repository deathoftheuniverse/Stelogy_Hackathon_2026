// En-tête de document façon formulaires Word Stelogy : logo centré, code surligné en jaune, titre.
export default function DocHead({ code, title, meta }) {
  return (
    <div className="doc-head">
      <img src="/stelogy-logo.svg" alt="Stelogy" />
      <div className="doc-title">
        <span className="doc-plus" aria-hidden>
          ✚
        </span>
        <span className="doc-code">{code ? code.replace(/^RH/, 'Rh') : ''}</span>
        {code ? ' – ' : ''}
        {title}
      </div>
      {meta && <div className="doc-meta">{meta}</div>}
    </div>
  );
}
