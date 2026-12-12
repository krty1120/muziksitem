import { Component, ErrorInfo, ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "Beklenmeyen bir hata oluştu.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Application ErrorBoundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#030304] text-[#F2EFEB] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-[#7A523B]/50 bg-[#08080A] p-6 space-y-4 shadow-2xl">
            <h1 className="text-lg font-bold text-white">Bir Sorun Oluştu</h1>
            <p className="text-xs text-[#A89B90] leading-relaxed">
              Oturum veya veri senkronizasyonu sırasında beklenmeyen bir aksilik yaşandı.
              Sayfayı yenileyerek kaldığın yerden devam edebilirsin.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl bg-[#523526] border border-[#7D553F]/50 text-xs font-semibold text-[#F7F1EB] hover:bg-[#664330] transition-colors"
            >
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
