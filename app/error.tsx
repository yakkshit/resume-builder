"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw, Home, MessageSquare } from "lucide-react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log the error to console or error reporting service
    console.error("[Root Error Boundary Caught Exception]:", error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#0c0c0e] text-zinc-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-[#16161a] border border-zinc-800/80 rounded-2xl p-6 sm:p-8 shadow-2xl text-center space-y-6">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400">
          <AlertTriangle className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Something went wrong
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            An unexpected error occurred while rendering this view. Your encrypted data and local sessions remain safe.
          </p>
          {error?.digest && (
            <p className="text-xs font-mono text-zinc-500 bg-zinc-900/60 py-1 px-2 rounded-md inline-block mt-2">
              Error Digest: {error.digest}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            onClick={() => reset()}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#aff33e] text-black font-semibold text-sm hover:bg-[#9ee032] transition-colors shadow-lg shadow-[#aff33e]/10 active:scale-98"
          >
            <RefreshCw className="w-4 h-4" />
            Try again
          </button>
          <Link
            href="/chat"
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-zinc-800/80 hover:bg-zinc-800 text-zinc-200 font-medium text-sm border border-zinc-700/60 transition-colors active:scale-98"
          >
            <MessageSquare className="w-4 h-4 text-zinc-400" />
            Go to Chat
          </Link>
        </div>

        <div className="pt-2 border-t border-zinc-800/60">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            Back to homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
