"use client";

import React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Sparkles,
  ArrowRight,
  Layers,
  Zap,
  Infinity as InfinityIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

export function WalletAndPlansTab() {
  const { toast } = useToast();

  return (
    <div className="space-y-8 max-w-5xl">
      {/* ── CARD 1: CURRENT PLAN & UNLIMITED MCP STATUS ────────────────────────── */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#16161a] p-6 relative overflow-hidden shadow-xl">
        <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <Zap className="size-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-white">Free Forever</h2>
                  <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-300 border-emerald-500/25">
                    Active Plan
                  </Badge>
                </div>
                <p className="text-xs text-neutral-400">
                  Bring Your Own Key (BYOK) + Local ONNX Classifier + Unlimited MCP tool requests.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="px-4 py-2.5 rounded-xl bg-[#111114] border border-white/[0.06] text-right">
              <div className="text-[10px] text-neutral-500 font-medium uppercase tracking-wider">MCP &amp; Tool Requests</div>
              <div className="text-sm font-bold text-emerald-400 font-mono mt-0.5 flex items-center justify-end gap-1.5">
                <InfinityIcon className="size-4" />
                <span>Unlimited</span>
              </div>
            </div>

            <Link href="/price">
              <Button
                type="button"
                size="sm"
                className="h-10 px-4 text-xs font-semibold bg-[#aff33e] hover:bg-[#9ee032] text-black rounded-xl shadow-md transition-all"
              >
                <span>Upgrade to Pro — $19/mo</span>
                <ArrowRight className="size-3.5 ml-1.5" />
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* ── CARD 2: WORKSPACE PLANS & TIERS ────────────────────────────────────── */}
      <div className="space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">Workspace Plans &amp; Tiers</h3>
            <Badge className="bg-indigo-500/20 text-indigo-300 border-indigo-500/30 text-[10px]">
              Beta Preview • Coming Soon
            </Badge>
          </div>
          <p className="text-xs text-neutral-400 mt-1">
            All core workspace tools, Model Context Protocol endpoints, and local ATS engines are 100% free with no MCP request limits.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Free Forever */}
          <div className="p-5 rounded-2xl border border-white/10 bg-[#16161a] space-y-4 shadow-lg relative flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">Current Plan</span>
                <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-300 border-emerald-500/25">
                  Active
                </Badge>
              </div>
              <div className="text-xl font-bold text-white">Free Forever</div>
              <div className="text-2xl font-black text-white font-mono">
                $0 <span className="text-xs font-normal text-neutral-400">/ forever</span>
              </div>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Complete career workspace with full AI resume tailoring, vector RAG grounding, and unlimited personal MCP.
              </p>
              <div className="space-y-2 pt-3 border-t border-white/[0.06] text-xs text-neutral-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
                  <span>Unlimited MCP requests</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
                  <span>Full Memory Vault RAG storage</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
                  <span>Bring Your Own Key (BYOK)</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-emerald-400 shrink-0" />
                  <span>All 10+ Vector ATS PDF templates</span>
                </div>
              </div>
            </div>
            <Button
              size="sm"
              disabled
              variant="outline"
              className="w-full mt-4 h-9 text-xs border-white/10 text-neutral-400 bg-white/5 cursor-default"
            >
              Current Active Plan
            </Button>
          </div>

          {/* Pro Builder (Most Popular) */}
          <div className="p-5 rounded-2xl border border-indigo-500/30 bg-gradient-to-b from-indigo-950/20 to-[#16161a] space-y-4 shadow-xl relative flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-400">Most Popular</span>
                <Badge className="bg-indigo-600 text-white text-[10px]">
                  Coming Soon
                </Badge>
              </div>
              <div className="text-xl font-bold text-white">Pro Builder</div>
              <div className="text-2xl font-black text-white font-mono">
                $19 <span className="text-xs font-normal text-neutral-400">/ month</span>
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                Unlimited AI requests, priority reasoning models, automated GitHub cloud sync, and autonomous job scrapers.
              </p>
              <div className="space-y-2 pt-3 border-t border-white/[0.06] text-xs text-neutral-200">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-indigo-400 shrink-0" />
                  <span>Unlimited AI &amp; priority speed</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-indigo-400 shrink-0" />
                  <span>Priority Claude &amp; Gemini thinking</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-indigo-400 shrink-0" />
                  <span>Autonomous Playwright job scrapers</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-indigo-400 shrink-0" />
                  <span>Unlimited LaTeX &amp; Vector PDF renders</span>
                </div>
              </div>
            </div>
            <Button
              size="sm"
              onClick={() =>
                toast({
                  title: "Pro Waitlist Registered",
                  description: "You are on the Pro waitlist! During public beta, core features remain free.",
                })
              }
              className="w-full mt-4 h-9 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-md transition-all"
            >
              Join Pro Waitlist (Free)
            </Button>
          </div>

          {/* Power Agent */}
          <div className="p-5 rounded-2xl border border-white/10 bg-[#16161a] space-y-4 shadow-lg relative flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-purple-400">High Concurrency</span>
                <Badge variant="outline" className="text-[10px] bg-purple-500/10 text-purple-300 border-purple-500/25">
                  In Design
                </Badge>
              </div>
              <div className="text-xl font-bold text-white">Power Agent</div>
              <div className="text-2xl font-black text-white font-mono">
                $49 <span className="text-xs font-normal text-neutral-400">/ month</span>
              </div>
              <p className="text-xs text-neutral-400 leading-relaxed">
                For recruiters, career agencies, and autonomous multi-agent pipelines with dedicated MCP subdomains.
              </p>
              <div className="space-y-2 pt-3 border-t border-white/[0.06] text-xs text-neutral-300">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-purple-400 shrink-0" />
                  <span>Dedicated OAuth 2.0 MCP subdomain</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-purple-400 shrink-0" />
                  <span>Automated batch application packages</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-purple-400 shrink-0" />
                  <span>Role-based access &amp; audit telemetry</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-purple-400 shrink-0" />
                  <span>SAML SSO / enterprise auth</span>
                </div>
              </div>
            </div>
            <Button
              size="sm"
              onClick={() =>
                toast({
                  title: "Power Agent Interest Recorded",
                  description: "Thanks for your interest! Team features are launching soon.",
                })
              }
              variant="outline"
              className="w-full mt-4 h-9 text-xs border-purple-500/30 text-purple-300 hover:bg-purple-500/10 rounded-xl transition-all"
            >
              Request Studio Early Access
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
