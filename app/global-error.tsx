"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Global Error Boundary Caught Exception]:", error);
  }, [error]);

  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0c0c0e] text-zinc-100 flex items-center justify-center p-4 font-sans antialiased">
        <div className="max-w-md w-full bg-[#16161a] border border-zinc-800/80 rounded-2xl p-6 sm:p-8 shadow-2xl text-center space-y-6">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
            <AlertTriangle className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Application Error
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              A critical error occurred while initializing the application shell.
            </p>
            {error?.digest && (
              <p className="text-xs font-mono text-zinc-500 bg-zinc-900/60 py-1 px-2 rounded-md inline-block mt-2">
                Digest: {error.digest}
              </p>
            )}
          </div>

          <div className="pt-2">
            <button
              onClick={() => reset()}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#aff33e] text-black font-semibold text-sm hover:bg-[#9ee032] transition-colors shadow-lg shadow-[#aff33e]/10 active:scale-98"
            >
              <RefreshCw className="w-4 h-4" />
              Reload Application
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
