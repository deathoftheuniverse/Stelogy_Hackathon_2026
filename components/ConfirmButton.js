'use client';
// Bouton d'un formulaire serveur qui demande une confirmation avant l'envoi.
export default function ConfirmButton({ message, children, className = 'btn ghost small', title }) {
  return (
    <button
      className={className}
      title={title}
      onClick={e => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
