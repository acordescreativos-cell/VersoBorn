import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Ocurrió un error inesperado.' };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] bg-[#090B14] text-[#F9F4E8] flex flex-col items-center justify-center px-6 text-center">
          <h1 className="font-display text-2xl font-bold mb-3">Algo salió mal</h1>
          <p className="text-sm text-[#B0B7CF] max-w-sm mb-6 leading-relaxed">
            No pudimos cargar esta pantalla. Intenta recargar la aplicación para continuar.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="min-h-[48px] px-6 bg-[#DC323C] hover:bg-[#EE444F] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Recargar página
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
