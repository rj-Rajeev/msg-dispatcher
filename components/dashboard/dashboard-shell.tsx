"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard,
  Megaphone,
  Users,
  FileText,
  RadioTower,
  LogOut,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const links = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/dashboard/contacts", label: "Contacts", icon: Users },
  { href: "/dashboard/templates", label: "Templates", icon: FileText },
  { href: "/dashboard/channels", label: "Channels", icon: RadioTower },
];

export function DashboardShell({
  user,
  children,
}: {
  user: { name?: string | null; email?: string | null; role?: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="mx-auto flex min-h-screen max-w-[1400px] gap-6 px-4 py-6 lg:px-8">
      <aside className="sticky top-6 hidden h-[calc(100vh-3rem)] w-64 shrink-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4 shadow-soft backdrop-blur-xl lg:flex">
        <div className="mb-8 px-2">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-200/80">
            PulseReach
          </div>
          <div className="mt-2 text-lg font-semibold text-white">Control center</div>
          <p className="mt-1 text-xs text-muted-foreground">Queue-backed WhatsApp delivery</p>
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {links.map((link) => {
            const active =
              link.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(link.href);
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition",
                  active
                    ? "bg-indigo-500/15 text-white shadow-inner"
                    : "text-muted-foreground hover:bg-white/5 hover:text-white"
                )}
              >
                <Icon className="h-4 w-4 opacity-80 group-hover:opacity-100" />
                <span className="flex-1">{link.label}</span>
                <ChevronRight
                  className={cn(
                    "h-4 w-4 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-60",
                    active && "opacity-60"
                  )}
                />
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-xl border border-white/10 bg-black/20 p-3">
          <div className="text-xs text-muted-foreground">Signed in</div>
          <div className="truncate text-sm font-medium text-white">{user.email}</div>
          <div className="mt-1 text-[11px] uppercase tracking-wide text-indigo-200/80">
            {user.role}
          </div>
        </div>
      </aside>

      <div className="flex min-h-[calc(100vh-3rem)] flex-1 flex-col gap-6">
        <header className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 shadow-soft backdrop-blur-xl lg:hidden">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-indigo-200/80">PulseReach</div>
            <div className="text-sm font-semibold text-white">Dashboard</div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="sm" className="rounded-xl">
                Menu
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {links.map((link) => (
                <DropdownMenuItem key={link.href} asChild>
                  <Link href={link.href}>{link.label}</Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <header className="hidden items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-4 shadow-soft backdrop-blur-xl lg:flex">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-indigo-200/80">Workspace</p>
            <h1 className="text-xl font-semibold text-white">Messaging operations</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-sm font-medium text-white">{user.name}</div>
              <div className="text-xs text-muted-foreground">{user.email}</div>
            </div>
            <Button
              variant="secondary"
              className="rounded-xl border border-white/10"
              onClick={() => signOut({ callbackUrl: "/" })}
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </Button>
          </div>
        </header>

        <div className="flex-1 animate-fade-in">{children}</div>
      </div>
    </div>
  );
}
