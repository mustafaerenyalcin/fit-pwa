import React from 'react';
import { getLang } from '../lib/i18n.js';
import { reportError } from '../lib/errorLog.js';

const COPY = {
  tr: ['Bir şeyler ters gitti', 'Kayıtların güvende. Tekrar dene, olmazsa sayfayı yenile.', 'Tekrar dene', 'Sayfayı yenile', 'Hata ayrıntısı'],
  en: ['Something went wrong', 'Your data is safe. Try again, or reload the page.', 'Try again', 'Reload', 'Error details'],
  de: ['Etwas ist schiefgelaufen', 'Deine Daten sind sicher. Versuche es erneut oder lade die Seite neu.', 'Erneut versuchen', 'Neu laden', 'Fehlerdetails'],
  es: ['Algo salió mal', 'Tus datos están a salvo. Inténtalo de nuevo o recarga la página.', 'Reintentar', 'Recargar', 'Detalles del error']
};

export default class ErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    reportError(error, 'render');
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const [title, text, retry, reload, details] = COPY[getLang()] || COPY.tr;
    return (
      <main className="dz-auth dz-page" role="alert">
        <div className="dz-authBox dz-stack">
          <h1 className="dz-authTitle">{title}</h1>
          <p className="dz-sub">{text}</p>
          <button type="button" className="fx-btn fx-btn--primary fx-btn--block" onClick={() => this.setState({ error: null })}>
            {retry}
          </button>
          <button type="button" className="fx-btn fx-btn--ghost fx-btn--block" onClick={() => window.location.reload()}>
            {reload}
          </button>
          <details className="dz-facts">
            <summary>{details}</summary>
            <p className="dz-footnote dz-factsBody">{String(error.message || error)}</p>
          </details>
        </div>
      </main>
    );
  }
}
