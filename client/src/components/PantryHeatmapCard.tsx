import { useState } from "react";
import { motion, useMotionValue, useTransform } from "framer-motion";
import type { HouseholdProfile, Product, Purchase, StorageState } from "@shared/schema";
import {
  analyzeLabel,
  evaluateHouseholdShield,
  getDaysRemaining,
  getEffectiveExpiryForPurchase,
  getPreservationGuide,
  getUrgencyTier,
} from "@shared/intelligence";
import { LabelIntelligenceCard } from "./LabelIntelligenceCard";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Lightbulb,
  PackageOpen,
  Snowflake,
  Trash2,
  X,
} from "lucide-react";
import { format, isValid } from "date-fns";

interface PantryHeatmapCardProps {
  purchase: Purchase;
  product: Product;
  profiles: HouseholdProfile[];
  onChangeStorage: (purchaseId: number, state: StorageState) => void;
  onDeletePurchase: (purchaseId: number, outcome: "ate" | "wasted" | "delete") => void;
  isUpdating?: boolean;
}

const URGENCY_STYLES = {
  expired: {
    border: "border-red-300 bg-red-50/40",
    pill: "bg-red-600 text-white",
    label: "Expired",
  },
  today: {
    border: "border-red-200 bg-white",
    pill: "bg-red-500 text-white",
    label: "Eat Today",
  },
  soon: {
    border: "border-amber-200 bg-white",
    pill: "bg-amber-500 text-white",
    label: "Next 48h",
  },
  week: {
    border: "border-emerald-200 bg-white",
    pill: "bg-emerald-600 text-white",
    label: "This Week",
  },
  fresh: {
    border: "border-slate-200 bg-white",
    pill: "bg-teal-600 text-white",
    label: "Fresh / Frozen",
  },
};

export function PantryHeatmapCard({
  purchase,
  product,
  profiles,
  onChangeStorage,
  onDeletePurchase,
  isUpdating = false,
}: PantryHeatmapCardProps) {
  const [expandedTab, setExpandedTab] = useState<"bs" | "shield" | "coach" | null>(null);

  const effectiveExpiry = getEffectiveExpiryForPurchase(purchase, product);
  const daysLeft = getDaysRemaining(effectiveExpiry);
  const tier = getUrgencyTier(daysLeft);
  const style = URGENCY_STYLES[tier];
  const storageState = (purchase.storageState || "sealed") as StorageState;

  const analysis = analyzeLabel(product);
  const shield = evaluateHouseholdShield(product, profiles);
  const guide = getPreservationGuide(product, storageState);
  const hasShieldWarning = shield.some((s) => s.status !== "safe");

  // Horizontal swipe gesture (right = Ate It, left = Wasted)
  const dragX = useMotionValue(0);
  const rightBgOpacity = useTransform(dragX, [20, 110], [0, 1]);
  const leftBgOpacity = useTransform(dragX, [-110, -20], [1, 0]);

  const handleDragEnd = (_: any, info: { offset: { x: number } }) => {
    if (info.offset.x > 115) {
      onDeletePurchase(purchase.id, "ate");
    } else if (info.offset.x < -115) {
      onDeletePurchase(purchase.id, "wasted");
    }
  };

  const formattedExpiry = (() => {
    const d = new Date(effectiveExpiry);
    return isValid(d) ? format(d, "MMM d, yyyy") : "N/A";
  })();

  const formattedPurchased = (() => {
    if (!purchase.purchasedAt) return null;
    const d = new Date(purchase.purchasedAt);
    return isValid(d) ? format(d, "MMM d") : null;
  })();

  return (
    <div className="relative rounded-2xl overflow-hidden">
      {/* Swipe Reveal Underlays */}
      <motion.div
        style={{ opacity: rightBgOpacity }}
        className="absolute inset-0 bg-emerald-600 text-white flex items-center pl-6 font-bold text-sm pointer-events-none rounded-2xl"
      >
        <Check className="w-5 h-5 mr-2" />
        Ate It — Delete from History
      </motion.div>
      <motion.div
        style={{ opacity: leftBgOpacity }}
        className="absolute inset-0 bg-red-600 text-white flex items-center justify-end pr-6 font-bold text-sm pointer-events-none rounded-2xl"
      >
        Wasted — Delete from History
        <X className="w-5 h-5 ml-2" />
      </motion.div>

      <motion.div
        style={{ x: dragX }}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.45}
        onDragEnd={handleDragEnd}
        className="relative"
      >
        <Card className={`p-5 border-2 shadow-sm transition-shadow hover:shadow-md ${style.border}`}>
          {/* Top Row: Title + Urgency Badge */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display font-bold text-lg text-slate-900">
                  {product.name}
                </h3>
                <Badge variant="secondary" className="text-[10px] uppercase">
                  Grade {analysis.healthGrade} • NOVA {analysis.novaScore}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                <span>₹{(product.price / 100).toFixed(2)}</span>
                {formattedPurchased && <span>• Bought {formattedPurchased}</span>}
                <span>• Effective Exp: <strong className="text-slate-700">{formattedExpiry}</strong></span>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full ${style.pill}`}>
                <Clock className="w-3 h-3" />
                {daysLeft < 0
                  ? `Expired ${Math.abs(daysLeft)}d ago`
                  : daysLeft === 0
                  ? "Expires Today"
                  : `${daysLeft}d left`}
              </span>
              <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 mt-1">
                {style.label}
              </div>
            </div>
          </div>

          {/* Dynamic Storage State Timer Pills */}
          <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Storage Timer ({storageState})
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => onChangeStorage(purchase.id, "sealed")}
                  className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                    storageState === "sealed"
                      ? "bg-slate-900 text-white border-slate-900 font-semibold"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Sealed
                </button>
                <button
                  type="button"
                  disabled={isUpdating}
                  onClick={() => onChangeStorage(purchase.id, "opened")}
                  className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border transition-colors ${
                    storageState === "opened"
                      ? "bg-amber-500 text-white border-amber-500 font-semibold"
                      : "bg-white text-amber-700 border-amber-200 hover:bg-amber-50"
                  }`}
                >
                  <PackageOpen className="w-3 h-3" />
                  Opened ({guide.openedDays}d)
                </button>
                {guide.freezerFriendly && (
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => onChangeStorage(purchase.id, "frozen")}
                    className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border transition-colors ${
                      storageState === "frozen"
                        ? "bg-sky-600 text-white border-sky-600 font-semibold"
                        : "bg-white text-sky-700 border-sky-200 hover:bg-sky-50"
                    }`}
                  >
                    <Snowflake className="w-3 h-3" />
                    Freeze (+{guide.frozenDays}d)
                  </button>
                )}
              </div>
            </div>

            {/* Family Shield Quick Flags */}
            {hasShieldWarning && (
              <div className="flex flex-wrap gap-1">
                {shield
                  .filter((s) => s.status !== "safe")
                  .map((s) => (
                    <span
                      key={s.profileId}
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                        s.status === "blocked"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {s.summaryBadge}
                    </span>
                  ))}
              </div>
            )}
          </div>

          {/* Primary Actions Row */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() =>
                  setExpandedTab((prev) => (prev === "coach" ? null : "coach"))
                }
              >
                <Lightbulb className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                Preservation Coach
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() =>
                  setExpandedTab((prev) => (prev === "bs" ? null : "bs"))
                }
              >
                {expandedTab ? (
                  <ChevronUp className="w-3.5 h-3.5 mr-1" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 mr-1" />
                )}
                BS & Shield
              </Button>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                disabled={isUpdating}
                onClick={() => onDeletePurchase(purchase.id, "ate")}
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Check className="w-3.5 h-3.5 mr-1" />
                Ate It (Remove)
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={isUpdating}
                onClick={() => onDeletePurchase(purchase.id, "delete")}
                className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50"
                title="Delete from purchase history"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Expandable Intelligence Drawer */}
          {expandedTab && (
            <div className="mt-4">
              <LabelIntelligenceCard
                product={product}
                profiles={profiles}
                defaultTab={expandedTab}
              />
            </div>
          )}

          <p className="text-[10px] text-slate-400 mt-2 text-center sm:text-left">
            Tip: Swipe right to mark eaten & delete • Swipe left to discard
          </p>
        </Card>
      </motion.div>
    </div>
  );
}
