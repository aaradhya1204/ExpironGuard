import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useAiStatus } from "@/hooks/use-ai";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LogOut, LayoutDashboard, Scan, Flame, Sparkles } from "lucide-react";

export function Navigation() {
  const { user, logout } = useAuth();
  const { data: aiStatus } = useAiStatus();
  const [location] = useLocation();

  if (!user) return null;

  const isAdmin = user.role === "admin";

  return (
    <nav
      className="border-b bg-white/85 backdrop-blur-md sticky top-0 z-50"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center">
            <Link
              href={isAdmin ? "/admin" : "/dashboard"}
              className="flex-shrink-0 flex items-center gap-2 cursor-pointer"
            >
              <span className="font-display text-2xl font-bold text-primary tracking-tight">
                ExpironGuard
              </span>
              <Badge className="bg-emerald-600 text-white text-[10px] px-2 py-0">
                v2.0
              </Badge>
            </Link>

            <div className="hidden sm:ml-6 sm:flex sm:items-center sm:space-x-6">
              {isAdmin ? (
                <Link
                  href="/admin"
                  className={`inline-flex items-center whitespace-nowrap px-1 py-2 text-sm font-medium border-b-2 ${
                    location === "/admin"
                      ? "border-primary text-gray-900"
                      : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  Inventory Studio
                </Link>
              ) : (
                <Link
                  href="/dashboard"
                  className={`inline-flex items-center whitespace-nowrap px-1 py-2 text-sm font-medium border-b-2 ${
                    location === "/dashboard" || location === "/"
                      ? "border-primary text-gray-900"
                      : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  Smart Pantry & Heatmap
                </Link>
              )}

              <Link
                href="/trolley"
                className={`inline-flex items-center whitespace-nowrap px-1 py-2 text-sm font-medium border-b-2 ${
                  location === "/trolley"
                    ? "border-primary text-gray-900"
                    : "border-transparent text-gray-500 hover:text-gray-700"
                }`}
              >
                Label Scanner & Trolley
              </Link>
            </div>
          </div>

          <div className="flex items-center space-x-3 shrink-0">
            {aiStatus && (
              <span
                className={`hidden md:inline-flex items-center whitespace-nowrap gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                  aiStatus.nvidiaConfigured
                    ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                    : "bg-slate-100 text-slate-600 border-slate-200"
                }`}
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                {aiStatus.nvidiaConfigured ? "NVIDIA AI" : "Smart Engine"}
              </span>
            )}
            <span className="text-sm text-muted-foreground hidden lg:inline-block whitespace-nowrap">
              {user.username} ({user.role})
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="whitespace-nowrap shrink-0"
              onClick={() => logout()}
            >
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </div>
      </div>

      {/* Mobile bottom/secondary menu */}
      <div className="sm:hidden border-t border-gray-200">
        <div className="flex justify-around p-2">
          <Link href={isAdmin ? "/admin" : "/dashboard"}>
            <Button
              variant="ghost"
              size="sm"
              className={
                location === (isAdmin ? "/admin" : "/dashboard")
                  ? "text-primary bg-primary/10"
                  : ""
              }
            >
              {isAdmin ? (
                <>
                  <LayoutDashboard className="h-4 w-4 mr-1.5" /> Studio
                </>
              ) : (
                <>
                  <Flame className="h-4 w-4 mr-1.5" /> Pantry
                </>
              )}
            </Button>
          </Link>
          <Link href="/trolley">
            <Button
              variant="ghost"
              size="sm"
              className={
                location === "/trolley" ? "text-primary bg-primary/10" : ""
              }
            >
              <Scan className="h-4 w-4 mr-1.5" /> Scanner
            </Button>
          </Link>
        </div>
      </div>
    </nav>
  );
}
