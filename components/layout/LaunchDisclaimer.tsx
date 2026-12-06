"use client";

import { useTranslations } from "next-intl";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

const ITEMS = ["driving", "accuracy", "laws", "liability"] as const;

/** 起動のたびに表示する。閉じた状態は AppShell の state だけに持ち、画面遷移では再表示しない */
export function LaunchDisclaimer() {
  const t = useTranslations("disclaimer");
  const [open, setOpen] = useState(true);

  return (
    <DialogPrimitive.Root open={open}>
      {/* Portal を使わず AppShell の枠の中に置く。fixed のずれ (OverlayContainer) を避け、背景も上部バーの色と同じ bg-page にする */}
      <DialogPrimitive.Content
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        // 起動直後にボタンへフォーカスが移るとフォーカス枠が表示されるため、自動フォーカスを止める
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="absolute inset-0 z-60 flex touch-none flex-col overflow-hidden overscroll-none bg-page text-foreground duration-300 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
      >
        {/* iOS 26 は上端から約30pxの文字をぼかすため、上の余白をほかの画面と同じだけ取る */}
        <div className="mx-auto flex h-full w-full max-w-md flex-col justify-center gap-6 px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+2.5rem)]">
          {/* letter-spacing は最後の文字の後ろにも付き中央からずれるため、同じ幅を左に足す */}
          <DialogPrimitive.Title className="pl-[0.08em] text-center text-[min(12vw,3.5rem)] font-black leading-none tracking-[0.08em]">
            {t("heading")}
          </DialogPrimitive.Title>
          {/* 1画面に収める必要があるため、iPhone SE など背の低い画面では行間を詰める */}
          <ol className="list-inside list-decimal space-y-3 text-sm leading-6 marker:tabular-nums [@media(min-height:740px)]:space-y-4 [@media(min-height:740px)]:leading-7">
            {ITEMS.map((key) => (
              <li key={key}>
                {t(`items.${key}`)}
              </li>
            ))}
          </ol>
          <DialogPrimitive.Description className="text-sm leading-6 text-muted-foreground [@media(min-height:740px)]:leading-7">{t("consent")}</DialogPrimitive.Description>
          <Button className="w-full" onClick={() => setOpen(false)}>
            {t("accept")}
          </Button>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Root>
  );
}
