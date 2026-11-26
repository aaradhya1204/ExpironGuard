import { useState } from "react";
import type { HouseholdProfile, Product } from "@shared/schema";
import {
  analyzeLabel,
  evaluateHouseholdShield,
  getPreservationGuide,
} from "@shared/intelligence";
import { useAiFeatures } from "@/hooks/use-ai";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";

interface LabelIntelligenceCardProps {
  product: Product;
  profiles: HouseholdProfile[];
  compact?: boolean;
  defaultTab?: "bs" | "shield" | "coach";
}

const GRADE_STYLES: Record<string, string> = {
  A: "bg-emerald-600 text-white",
  B: "bg-emerald-500 text-white",
  C: "bg-amber-500 text-white",
  D: "bg-orange-500 text-white",
  E: "bg-red-500 text-white",
  F: "bg-red-700 text-white",
};

export function LabelIntelligenceCard({
  product,
  profiles,
  compact = false,
  defaultTab = "bs",
}: LabelIntelligenceCardProps) {
  const [activeTab, setActiveTab] = useState<"bs" | "shield" | "coach">(defaultTab);
  const analysis = analyzeLabel(product);
  const shield = evaluateHouseholdShield(product, profiles);
  const guide = getPreservationGuide(product);
  const { analyzeLabel: aiAudit } = useAiFeatures();

  const hasBlockedMember = shield.some((s) => s.status === "blocked");
  const hasCautionMember = shield.some((s) => s.status === "caution");

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
      {/* Top Score Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-10 h-10 rounded-xl font-display font-bold text-lg flex items-center justify-center shadow-sm ${
              GRADE_STYLES[analysis.healthGrade] || "bg-slate-700 text-white"
            }`}
            title={`Health Score: ${analysis.healthScore}/100`}
          >
            {analysis.healthGrade}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                NOVA {analysis.novaScore}/4
              </span>
              <span className="text-xs text-slate-500">
                ({analysis.healthScore}/100)
              </span>
            </div>
            <p className="text-xs text-slate-600 font-medium">{analysis.verdict}</p>
          </div>
        </div>

        {/* Household Quick Summary Pill */}
        {shield.length > 0 && (
          <Badge
            variant="outline"
            className={
              hasBlockedMember
                ? "bg-red-50 text-red-700 border-red-200"
                : hasCautionMember
                ? "bg-amber-50 text-amber-700 border-amber-200"
                : "bg-emerald-50 text-emerald-700 border-emerald-200"
            }
          >
            {hasBlockedMember ? (
              <ShieldAlert className="w-3.5 h-3.5 mr-1" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 mr-1" />
            )}
            {hasBlockedMember
              ? "Allergy/Diet Alert"
              : hasCautionMember
              ? "Family Caution"
              : `Safe for all (${shield.length})`}
          </Badge>
        )}
      </div>

      {/* Multi-Profile Household Strip (always visible if alerts exist or non-compact) */}
      {shield.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {shield.map((item) => (
            <span
              key={item.profileId}
              className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full border ${
                item.status === "blocked"
                  ? "bg-red-50 text-red-700 border-red-200"
                  : item.status === "caution"
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
              }`}
            >
              {item.status === "blocked" ? (
                <XCircle className="w-3.5 h-3.5" />
              ) : item.status === "caution" ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              {item.summaryBadge.replace(/^[✅⚠️❌]\s*/, "")}
            </span>
          ))}
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex gap-1.5 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("bs")}
          className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors ${
            activeTab === "bs"
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-200/70"
          }`}
        >
          BS Detector ({analysis.bsAlerts.length + analysis.decodedAdditives.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("shield")}
          className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors ${
            activeTab === "shield"
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-200/70"
          }`}
        >
          Family Shield ({shield.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("coach")}
          className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors ${
            activeTab === "coach"
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-200/70"
          }`}
        >
          Preservation Coach
        </button>
      </div>

      {/* Tab 1: BS Detector */}
      {activeTab === "bs" && (
        <div className="space-y-2.5 text-xs">
          {analysis.bsAlerts.length > 0 && (
            <div className="space-y-1.5">
              {analysis.bsAlerts.map((alert, i) => (
                <div
                  key={i}
                  className={`p-2.5 rounded-lg border ${
                    alert.severity === "bs"
                      ? "bg-red-50/90 border-red-200 text-red-900"
                      : "bg-amber-50/90 border-amber-200 text-amber-900"
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    Claim vs Reality: “{alert.claim}”
                  </div>
                  <p className="mt-0.5 text-[11px] opacity-90">{alert.reality}</p>
                </div>
              ))}
            </div>
          )}

          {analysis.decodedAdditives.length > 0 ? (
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-700">
                Decoded Additives & E-Numbers:
              </div>
              {analysis.decodedAdditives.slice(0, compact ? 3 : 8).map((add, i) => (
                <div
                  key={i}
                  className="bg-white rounded-lg border border-slate-200 p-2 flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {add.ingredient} → {add.plainName}
                    </span>
                    <span
                      className={`text-[10px] uppercase font-bold px-1.5 py-0.5 rounded ${
                        add.risk === "high"
                          ? "bg-red-100 text-red-700"
                          : add.risk === "moderate"
                          ? "bg-amber-100 text-amber-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {add.risk}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-600">{add.reason}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-emerald-800 font-medium">
              No hidden industrial additives, artificial dyes, or deceptive sweeteners detected.
            </div>
          )}

          {/* Optional NVIDIA AI Deep Label Audit */}
          <div className="pt-1">
            {aiAudit.data ? (
              <div className="bg-indigo-50/80 border border-indigo-200 rounded-lg p-3 space-y-1.5 text-indigo-950">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1 text-indigo-800">
                    <Sparkles className="w-3.5 h-3.5" />
                    Deep Label Audit ({aiAudit.data.source === "nvidia" ? "NVIDIA AI" : "Smart Engine"})
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed">{aiAudit.data.aiDeepDive}</p>
                <p className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded p-1.5">
                  Cleaner Swap: {aiAudit.data.cleanerSwap}
                </p>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full h-8 text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                disabled={aiAudit.isPending}
                onClick={() => aiAudit.mutate(product.id)}
              >
                {aiAudit.isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Auditing Label...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                    Run AI Deep Label Audit & Swap Suggestion
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Family Shield */}
      {activeTab === "shield" && (
        <div className="space-y-2 text-xs">
          {shield.length === 0 ? (
            <p className="text-slate-500">
              No active household profiles. Add family members in the Household Shield panel to check allergies & diets automatically.
            </p>
          ) : (
            shield.map((item) => (
              <div
                key={item.profileId}
                className="bg-white rounded-lg border border-slate-200 p-2.5 flex items-start justify-between gap-2"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    {item.profileName}{" "}
                    <span className="text-slate-400 font-normal">({item.relation})</span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {item.reasons.length > 0
                      ? item.reasons.join(" • ")
                      : "Matches dietary & allergy preferences"}
                  </div>
                </div>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                    item.status === "blocked"
                      ? "bg-red-100 text-red-700"
                      : item.status === "caution"
                      ? "bg-amber-100 text-amber-700"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  {item.status.toUpperCase()}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Preservation Coach */}
      {activeTab === "coach" && (
        <div className="space-y-2 text-xs">
          <div className="bg-white rounded-lg border border-slate-200 p-2.5 flex items-center justify-between">
            <div>
              <span className="text-slate-500 block text-[11px]">Ideal Storage Zone</span>
              <span className="font-semibold text-slate-900">{guide.idealZone}</span>
            </div>
            <div className="text-right">
              <span className="text-slate-500 block text-[11px]">Dynamic Timers</span>
              <span className="font-semibold text-emerald-700">
                Opened: {guide.openedDays}d • Frozen: {guide.freezerFriendly ? `+${guide.frozenDays}d` : "N/A"}
              </span>
            </div>
          </div>
          <ul className="space-y-1.5">
            {guide.hacks.map((hack, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 bg-emerald-50/70 border border-emerald-100 rounded-lg p-2 text-slate-700"
              >
                <Lightbulb className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span className="text-[11px] leading-relaxed">{hack}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
