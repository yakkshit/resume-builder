"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Plug,
  Server,
  Settings,
  Sparkles,
} from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ChatSettings } from "./chat-store";
import { MCPDialog } from "./mcp-dialog";

type ToastVariant = "default" | "success" | "error" | "warning";

type Props = {
  settings: ChatSettings;
  onSettingsChange: (patch: Partial<ChatSettings>) => void;
  onToast?: (variant: ToastVariant, message: string) => void;
};

export function SidebarIntegrationsAccordion({ settings, onSettingsChange }: Props) {
  const [mcpDialogOpen, setMcpDialogOpen] = useState(false);

  return (
    <div className="border-b border-border/50 px-1 py-1">
      <p className="mb-1.5 flex items-center gap-1.5 px-1.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        <Plug className="h-3 w-3 text-primary" />
        Tools & Integrations
      </p>
      <Accordion type="multiple" className="w-full" defaultValue={["mcp-servers"]}>
        <AccordionItem value="mcp-servers" className="border-border/40">
          <AccordionTrigger className="py-2 text-left text-xs font-medium hover:no-underline [&>svg]:text-muted-foreground">
            <span className="flex flex-1 items-center justify-between pr-2">
              <span className="flex items-center gap-2">
                <Server className="h-3.5 w-3.5 shrink-0 text-primary" />
                MCP Servers & Tools
              </span>
              <Badge variant="secondary" className="border-primary/20 bg-primary/10 text-primary text-[10px]">
                Active
              </Badge>
            </span>
          </AccordionTrigger>
          <AccordionContent className="space-y-2 pb-2.5 pt-0 text-[11px] leading-relaxed text-muted-foreground">
            <p className="text-xs">
              Configure Dynamic MCP tools, shared Memory Vault, and unlimited MCP requests.
            </p>
            <div className="flex items-center gap-1.5 pt-1">
              <Button
                type="button"
                size="sm"
                onClick={() => setMcpDialogOpen(true)}
                className="h-7 flex-1 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 text-xs font-medium"
              >
                <Settings className="mr-1.5 h-3.5 w-3.5" />
                Quick View
              </Button>
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-7 flex-1 rounded-lg border-white/10 text-neutral-300 hover:text-white text-xs font-medium"
              >
                <Link href="/profile?tab=mcp">
                  <Server className="mr-1.5 h-3.5 w-3.5 text-purple-400" />
                  Hub
                </Link>
              </Button>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <MCPDialog open={mcpDialogOpen} onOpenChange={setMcpDialogOpen} />
    </div>
  );
}
