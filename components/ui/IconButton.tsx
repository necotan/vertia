import type { ReactNode } from "react";

/** 40pxの丸ボタンの形。位置と色は含まないので、地図の上に absolute で重ねるボタンにも使う。押せる範囲は疑似要素で外側に広げる */
export const iconButtonShapeClass =
  "flex size-10 items-center justify-center rounded-full transition-all after:absolute after:-inset-1.5 after:rounded-full after:content-[''] active:scale-90";

/** 押されていない状態の色。オンの状態は bg-foreground text-background で反転させる */
export const iconButtonColorClass = "bg-muted text-muted-foreground hover:text-foreground";

export const iconButtonClass = `relative ${iconButtonShapeClass} ${iconButtonColorClass}`;

type Props = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
};

export function IconButton({ label, onClick, disabled = false, className = "", children }: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`${iconButtonClass} disabled:pointer-events-none disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}
