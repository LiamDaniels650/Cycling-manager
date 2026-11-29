// Si un écran plante pendant l'affichage : au lieu d'une page blanche, un message, le signalement en un clic et le
// retour à l'accueil (l'erreur est notée par errCapture, src/ui/09-errors.js).
import { Component } from 'react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err) {
    return { err };
  }
  componentDidCatch(err, info) {
    const e = new Error(err && err.message ? err.message : String(err));
    e.stack = `${(err && err.stack) || ''}\nÉcran :${(info && info.componentStack) || ''}`.slice(0, 2000);
    errCapture('affichage', e);
  }
  render() {
    if (!this.state.err) return this.props.children;
    const home = () => {
      UI.view = 'home';
      UI.sim = null;
      UI.errBanner = null;
      this.setState({ err: null });
    };
    return (
      <div className="mx-auto max-w-lg p-6 text-slate-100">
        <h1 className="font-display text-2xl font-bold">😬 Cet écran a rencontré une erreur</h1>
        <p className="mt-2 text-sm text-slate-300">
          Votre partie n'est pas perdue. Signalez l'erreur : le rapport contient de quoi la retrouver et la corriger.
        </p>
        <p className="mt-2 rounded-lg bg-slate-800 p-2 font-mono text-xs text-rose-200">
          {String((this.state.err && this.state.err.message) || this.state.err)}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="min-h-11 rounded-md bg-sky-500 px-4 font-semibold text-slate-950"
            onClick={() => errReport()}
          >
            🚩 Signaler cette erreur
          </button>
          <button type="button" className="min-h-11 rounded-md bg-slate-800 px-4 font-semibold" onClick={home}>
            Revenir à l'accueil
          </button>
        </div>
      </div>
    );
  }
}
