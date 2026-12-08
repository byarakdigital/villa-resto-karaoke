"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BedDouble,
  CalendarDays,
  ClipboardList,
  Coffee,
  LayoutDashboard,
  LogOut,
  Mic2,
  Settings,
  ShoppingCart,
  Tags,
  Wallet,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { logoutAction } from "@/actions/auth";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/calendar", label: "Kalender", icon: CalendarDays },
  { href: "/bookings", label: "Booking", icon: BedDouble },
  { href: "/karaoke", label: "Karaoke", icon: Mic2 },
  { href: "/cafe/pos", label: "Cafe POS", icon: ShoppingCart },
  { href: "/cafe/orders", label: "Pesanan", icon: ClipboardList },
  { href: "/cafe/menu", label: "Menu & Stok", icon: Coffee },
  { href: "/payments", label: "Pembayaran", icon: Wallet },
  { href: "/reports", label: "Laporan", icon: BarChart3 },
];

const roleLabel: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  front_desk: "Front Desk",
  karaoke: "Karaoke",
  cafe: "Cafe",
};

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const canSettings = user.role === "owner" || user.role === "admin";
  const items = [
    ...nav,
    ...(canSettings
      ? [
          { href: "/units", label: "Unit & Tarif", icon: Tags },
          { href: "/settings", label: "Pengaturan", icon: Settings },
        ]
      : []),
  ];

  const isActive = (href: string) =>
    href === "/dashboard" ? pathname === href : pathname.startsWith(href);

  return (
    <div className="min-h-screen lg:flex">
      {/* Sidebar desktop */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-slate-950 lg:flex">
        <div className="flex items-center gap-2 px-5 py-5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-500 text-sm font-black text-slate-950">
            VRK
          </span>
          <div className="leading-tight">
            <p className="text-sm font-bold text-white">Villa Resto</p>
            <p className="text-[11px] text-emerald-400">& Karaoke</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
          {items.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "text-slate-400 hover:bg-white/5 hover:text-white",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          <div className="mb-2 px-2">
            <p className="truncate text-sm font-semibold text-white">{user.name}</p>
            <p className="text-[11px] text-slate-400">{roleLabel[user.role] ?? user.role}</p>
          </div>
          <form action={logoutAction}>
            <button className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-xs font-medium text-slate-400 hover:bg-white/5 hover:text-rose-300">
              <LogOut className="h-4 w-4" /> Keluar
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-500 text-[10px] font-black text-slate-950">
              VRK
            </span>
            <div className="leading-tight">
              <p className="text-sm font-bold text-slate-900">Villa Resto</p>
              <p className="text-[10px] text-emerald-600">{roleLabel[user.role] ?? user.role}</p>
            </div>
          </div>
          <form action={logoutAction}>
            <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2">
          {items.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium",
                  active
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 text-slate-600",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <main className="min-w-0 flex-1 lg:pl-60 print:pl-0">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
      </main>
    </div>
  );
}
