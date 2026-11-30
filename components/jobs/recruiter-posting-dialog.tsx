"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Briefcase, Sparkles, Star, Loader2, CheckCircle2 } from "lucide-react";
import type { JobPost } from "@/lib/jobs/types";

interface RecruiterPostingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onJobCreated?: (job: JobPost) => void;
}

export function RecruiterPostingDialog({
  open,
  onOpenChange,
  onJobCreated,
}: RecruiterPostingDialogProps) {
  const [title, setTitle] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [location, setLocation] = useState("Remote");
  const [remote, setRemote] = useState(true);
  const [salaryMin, setSalaryMin] = useState("140000");
  const [salaryMax, setSalaryMax] = useState("190000");
  const [requirements, setRequirements] = useState("TypeScript, React, Next.js, Node.js");
  const [description, setDescription] = useState("");
  const [applyUrl, setApplyUrl] = useState("");
  const [sponsored, setSponsored] = useState(true); // Promoted by default
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !companyName.trim() || !description.trim()) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          companyName: companyName.trim(),
          location: location.trim(),
          remote,
          salary: {
            min: Number(salaryMin) || 0,
            max: Number(salaryMax) || 0,
            currency: "USD",
          },
          requirements: requirements
            .split(",")
            .map((r) => r.trim())
            .filter(Boolean),
          description: description.trim(),
          applyUrl: applyUrl.trim() || undefined,
          sponsored,
          durationWeeks: sponsored ? 1 : undefined,
        }),
      });

      if (!res.ok) throw new Error("Failed to post job");
      const data = await res.json();
      setSuccess(true);
      if (onJobCreated && data.job) {
        onJobCreated(data.job);
      }
      setTimeout(() => {
        setSuccess(false);
        onOpenChange(false);
        // Reset form
        setTitle("");
        setDescription("");
      }, 1200);
    } catch (err) {
      console.error("Job post error:", err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-[#141417] border border-white/10 text-neutral-100 rounded-2xl shadow-2xl p-6">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <div className="p-2 rounded-xl bg-[#aff33e]/10 border border-[#aff33e]/30 text-[#aff33e]">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
                Post an Engineering Role
              </DialogTitle>
              <DialogDescription className="text-xs text-neutral-400">
                Target verified candidates with local AI match scoring and instant CV tailoring.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {success ? (
          <div className="py-8 flex flex-col items-center justify-center text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 text-[#aff33e] animate-in zoom-in-75 duration-200" />
            <p className="text-sm font-semibold text-white">Job Successfully Posted!</p>
            {sponsored && (
              <Badge className="bg-[#aff33e]/10 border border-[#aff33e]/30 text-[#aff33e] text-xs">
                ⭐ Sponsored Slot Activated ($29/wk) — Pinned to Top Feed
              </Badge>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Job Title</Label>
                <Input
                  required
                  placeholder="Senior Full-Stack Engineer"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-8 text-xs bg-[#1a1a1f] border-white/10 text-white rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Company Name</Label>
                <Input
                  required
                  placeholder="Acme Corp"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="h-8 text-xs bg-[#1a1a1f] border-white/10 text-white rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Location</Label>
                <Input
                  placeholder="San Francisco, CA"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="h-8 text-xs bg-[#1a1a1f] border-white/10 text-white rounded-lg"
                />
              </div>
              <div className="flex items-center justify-between pt-5 px-1">
                <Label className="text-xs text-neutral-300">Remote Eligible</Label>
                <Switch checked={remote} onCheckedChange={setRemote} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Min Salary (USD)</Label>
                <Input
                  type="number"
                  placeholder="140000"
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                  className="h-8 text-xs bg-[#1a1a1f] border-white/10 text-white rounded-lg"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-neutral-300">Max Salary (USD)</Label>
                <Input
                  type="number"
                  placeholder="190000"
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                  className="h-8 text-xs bg-[#1a1a1f] border-white/10 text-white rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">Required Skills (comma-separated)</Label>
              <Input
                placeholder="TypeScript, Next.js, Python, Docker"
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                className="h-8 text-xs bg-[#1a1a1f] border-white/10 text-white rounded-lg"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-neutral-300">Role Description & Requirements</Label>
              <Textarea
                required
                rows={3}
                placeholder="Describe key responsibilities, team impact, and required domain expertise..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="text-xs bg-[#1a1a1f] border-white/10 text-white rounded-lg resize-none"
              />
            </div>

            {/* Sponsored Slot Promotion Banner ($29/wk monetization) */}
            <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Star className="w-5 h-5 text-amber-400 shrink-0 fill-amber-400/20" />
                <div>
                  <p className="text-xs font-semibold text-amber-200">
                    Sponsor & Pin to Top Feed ($29/week)
                  </p>
                  <p className="text-[11px] text-amber-300/80">
                    Pins role above organic jobs and highlights match scores for active engineers.
                  </p>
                </div>
              </div>
              <Switch checked={sponsored} onCheckedChange={setSponsored} />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="text-neutral-400 hover:text-white"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submitting}
                className="bg-[#aff33e] hover:bg-[#aff33e]/90 text-black font-semibold text-xs"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                    Posting...
                  </>
                ) : sponsored ? (
                  <>
                    <Star className="w-3.5 h-3.5 mr-1.5 fill-black" />
                    Post & Promote ($29)
                  </>
                ) : (
                  "Post Organic Role"
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
