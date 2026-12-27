"use client";

import { Download, Printer } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface DocumentPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  html: string;
  fileName: string;
}

export function DocumentPreviewDialog({
  open,
  onOpenChange,
  title,
  description,
  html,
  fileName,
}: DocumentPreviewDialogProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const printButtonRef = useRef<HTMLButtonElement | null>(null);

  const handlePrint = () => {
    const frameWindow = iframeRef.current?.contentWindow;
    if (!frameWindow) {
      toast.error("Preview is not ready yet. Try again or use Download HTML.");
      return;
    }
    frameWindow.focus();
    frameWindow.print();
  };

  const handleDownload = () => {
    const safeName = fileName
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = safeName.endsWith(".html") ? safeName : `${safeName || "document"}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        tabIndex={-1}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          printButtonRef.current?.focus();
        }}
        className="flex max-h-[90vh] max-w-4xl flex-col"
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? (
            <DialogDescription>{description}</DialogDescription>
          ) : null}
        </DialogHeader>
        <div className="bg-muted min-h-[420px] flex-1 overflow-hidden rounded-md border">
          <iframe
            ref={iframeRef}
            title={title}
            srcDoc={html}
            sandbox="allow-same-origin allow-modals"
            className="h-[60vh] w-full bg-white"
          />
        </div>
        <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground text-xs sm:text-left">
            Use Print to save directly as PDF from your browser.
          </p>
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={handleDownload}>
              <Download className="size-4" />
              Download HTML
            </Button>
            <Button ref={printButtonRef} onClick={handlePrint}>
              <Printer className="size-4" />
              Print / Save PDF
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
