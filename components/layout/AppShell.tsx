"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { OverlayContainerContext } from "@/components/ui/OverlayContainer";
import { ToastProvider } from "@/components/ui/Toast";
import { BottomNav } from "./BottomNav";
import { LaunchDisclaimer } from "./LaunchDisclaimer";

// iOS のホーム画面アプリでは fixed の要素が起動直後や画面遷移のあとにずれるため、画面全体の枠の中に absolute で配置し、スクロールも枠の中で行う
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [pathname]);

  // ホーム画面アプリの iOS は dvh をステータスバー分短く返すため、画面全体の高さになる lvh を使用する
  return (
    <div ref={setFrame} className="relative h-dvh overflow-hidden standalone:h-lvh">
      <OverlayContainerContext value={frame}>
        <ToastProvider>
          {/* overflow-y だけを指定すると横も auto になり、グラフのツールチップ等が一瞬はみ出したときに横へ動かせてしまうため、横は明示的に止める */}
          <div ref={scrollRef} className="h-full overflow-x-hidden overflow-y-auto overscroll-y-contain">
            {/* 内容が少なくてもスクロールとバウンドが効くよう、枠より 1px 高くする */}
            <div className="min-h-[calc(100%+1px)]">{children}</div>
          </div>
          <BottomNav />
          <LaunchDisclaimer />
        </ToastProvider>
      </OverlayContainerContext>
    </div>
  );
}
