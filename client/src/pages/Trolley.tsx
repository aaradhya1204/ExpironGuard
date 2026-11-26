import { useEffect, useRef, useState } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import { useProductByQr, useProducts } from "@/hooks/use-products";
import { usePurchases } from "@/hooks/use-purchases";
import { useHousehold } from "@/hooks/use-household";
import {
  evaluateHouseholdShield,
  findPantryDuplicates,
  getDaysRemaining,
} from "@shared/intelligence";
import { LabelIntelligenceCard } from "@/components/LabelIntelligenceCard";
import { ExpiryAlert } from "@/components/ExpiryAlert";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Loader2,
  PackageCheck,
  ShoppingCart,
  Trash,
} from "lucide-react";
import { type Product } from "@shared/schema";
import { format, isPast, isValid } from "date-fns";
import { useToast } from "@/hooks/use-toast";

export default function TrolleyPage() {
  const [scannedId, setScannedId] = useState<string | null>(null);
  const [manualQrInput, setManualQrInput] = useState("");
  const [cart, setCart] = useState<Product[]>([]);
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  const lastWarnedProductIdRef = useRef<number | null>(null);

  const { data: scannedProduct, isLoading: isLoadingProduct } = useProductByQr(
    scannedId || undefined
  );
  const { products } = useProducts();
  const { purchases, create: saveToPantry } = usePurchases();
  const { profiles } = useHousehold();
  const { toast } = useToast();

  const handleManualQrSubmit = () => {
    const query = manualQrInput.trim();
    if (!query) return;

    const match = products?.find(
      (p) =>
        p.qrCodeId.toLowerCase() === query.toLowerCase() ||
        p.name.toLowerCase().includes(query.toLowerCase())
    );

    setScannedId(match ? match.qrCodeId : query);
    setManualQrInput("");
  };

  useEffect(() => {
    scannerRef.current = new Html5QrcodeScanner(
      "reader",
      { fps: 10, qrbox: { width: 250, height: 250 } },
      false
    );

    scannerRef.current.render(
      (decodedText) => {
        setScannedId(decodedText);
      },
      () => {}
    );

    return () => {
      scannerRef.current?.clear().catch(console.error);
    };
  }, []);

  useEffect(() => {
    if (!scannedProduct) return;
    if (lastWarnedProductIdRef.current === scannedProduct.id) return;

    const expiry = new Date(scannedProduct.expiryDate as any);
    if (!isValid(expiry)) return;

    const daysLeft = getDaysRemaining(expiry);
    const expired = isPast(expiry) && daysLeft < 0;

    if (expired) {
      toast({
        variant: "destructive",
        title: "Expired product detected",
        description: `${scannedProduct.name} is already expired!`,
      });
      lastWarnedProductIdRef.current = scannedProduct.id;
      return;
    }

    if (daysLeft <= 1) {
      toast({
        title: "Expiring very soon",
        description: `${scannedProduct.name} expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}.`,
      });
      lastWarnedProductIdRef.current = scannedProduct.id;
    }
  }, [scannedProduct, toast]);

  const duplicatesInPantry = scannedProduct
    ? findPantryDuplicates(scannedProduct, purchases || [])
    : [];

  const shieldSummary = scannedProduct
    ? evaluateHouseholdShield(scannedProduct, profiles)
    : [];
  const hasBlocked = shieldSummary.some((s) => s.status === "blocked");

  const addToCart = () => {
    if (!scannedProduct) return;
    setCart((prev) => [...prev, scannedProduct]);
    setScannedId(null);
    toast({ title: `Added ${scannedProduct.name} to list` });
  };

  const handleSaveToPantry = () => {
    if (cart.length === 0) return;
    const productIds = cart.map((p) => p.id);
    saveToPantry.mutate(productIds, {
      onSuccess: () => {
        setCart([]);
        setScannedId(null);
      },
    });
  };

  const total = cart.reduce((sum, item) => sum + item.price, 0);

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-8">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Scanner + Smart Label Intelligence */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="p-6 bg-white shadow-xl border-0 overflow-hidden">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold font-display flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm">
                  1
                </span>
                Smart Label Scanner
              </h2>
              <Badge variant="outline" className="text-xs">
                BS Detector + Family Shield Active
              </Badge>
            </div>

            <div
              id="reader"
              className="rounded-lg overflow-hidden border-2 border-dashed border-gray-300"
            />
            <p className="text-xs text-center text-muted-foreground mt-2">
              Point camera at a product QR code or pick from store items below
            </p>

            {/* Manual Entry & Quick Select */}
            <div className="mt-4 pt-4 border-t">
              <p className="text-sm text-muted-foreground mb-2">
                Or enter product name / QR code manually:
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. Milk, Bar, Noodles, Paneer..."
                  value={manualQrInput}
                  onChange={(e) => setManualQrInput(e.target.value)}
                  className="flex-1 px-3 py-2 border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                  data-testid="input-manual-qr"
                  onKeyDown={(e) => e.key === "Enter" && handleManualQrSubmit()}
                />
                <Button onClick={handleManualQrSubmit} data-testid="button-lookup-qr">
                  Lookup
                </Button>
              </div>

              {products && products.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs text-muted-foreground mb-1.5 font-medium">
                    Quick test items:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {products.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setScannedId(p.qrCodeId)}
                        className="text-xs bg-slate-100 hover:bg-primary/10 hover:text-primary hover:border-primary/30 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-full transition-all text-left font-medium"
                      >
                        + {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Scanned Product Result */}
          {scannedId && (
            <Card className="p-6 bg-white shadow-2xl border-primary/20 animate-in fade-in slide-in-from-bottom-4 space-y-4">
              {isLoadingProduct ? (
                <div className="flex justify-center p-8">
                  <Loader2 className="animate-spin" />
                </div>
              ) : scannedProduct ? (
                <>
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div>
                      <h3 className="text-2xl font-bold text-gray-900">
                        {scannedProduct.name}
                      </h3>
                      <p className="text-2xl font-bold text-primary mt-0.5">
                        ₹{(scannedProduct.price / 100).toFixed(2)}
                      </p>
                    </div>
                    <ExpiryAlert expiryDate={scannedProduct.expiryDate} size="lg" />
                  </div>

                  {/* Smart Duplicate-Buy Blocker */}
                  {duplicatesInPantry.length > 0 && (
                    <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3.5 flex items-start gap-3">
                      <PackageCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                      <div className="text-xs text-amber-950 space-y-1">
                        <div className="font-bold text-sm">
                          Smart Duplicate-Buy Blocker!
                        </div>
                        {duplicatesInPantry.map((dup) => (
                          <p key={dup.purchase.id}>
                            Heads up — you already have{" "}
                            <strong>{dup.product.name}</strong> at home (
                            {dup.purchase.storageState},{" "}
                            {dup.daysLeft < 0
                              ? `expired ${Math.abs(dup.daysLeft)}d ago`
                              : `expires in ${dup.daysLeft}d`}
                            ).
                          </p>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Dates */}
                  <div className="grid grid-cols-2 gap-4 text-sm bg-gray-50 p-3.5 rounded-lg">
                    <div>
                      <span className="text-gray-500 block text-xs">Manufactured</span>
                      <span className="font-medium">
                        {(() => {
                          const d = new Date(scannedProduct.manufacturingDate as any);
                          return isValid(d) ? format(d, "PP") : "N/A";
                        })()}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500 block text-xs">Expires</span>
                      <span className="font-medium">
                        {(() => {
                          const d = new Date(scannedProduct.expiryDate as any);
                          return isValid(d) ? format(d, "PP") : "N/A";
                        })()}
                      </span>
                    </div>
                  </div>

                  {/* Full BS Detector + Family Shield + Preservation Coach */}
                  <LabelIntelligenceCard
                    product={scannedProduct}
                    profiles={profiles}
                    defaultTab={hasBlocked ? "shield" : "bs"}
                  />

                  <div className="flex gap-3 pt-1">
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => setScannedId(null)}
                    >
                      Dismiss
                    </Button>
                    <Button
                      className={`flex-1 h-11 font-semibold ${
                        hasBlocked
                          ? "bg-amber-600 hover:bg-amber-700"
                          : "shadow-lg shadow-primary/25"
                      }`}
                      onClick={addToCart}
                    >
                      {hasBlocked ? (
                        <>
                          <AlertTriangle className="w-4 h-4 mr-1.5" />
                          Add Anyway (Shield Alert)
                        </>
                      ) : (
                        "Add to Basket"
                      )}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="text-center p-4 text-destructive font-medium">
                  Product not found in database
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Right Column: Scanned Basket (No Self-Checkout Payment — Saves to Pantry) */}
        <div className="lg:col-span-5">
          <Card className="flex flex-col bg-white shadow-xl border-0 overflow-hidden lg:sticky lg:top-24">
            <div className="p-6 border-b bg-gray-50">
              <h2 className="text-xl font-bold font-display flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm">
                  2
                </span>
                Scanned Basket ({cart.length})
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Review freshness & family safety, then save items directly to your Smart Pantry.
              </p>
            </div>

            <div className="max-h-[420px] overflow-y-auto p-5 space-y-3">
              {cart.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center text-gray-400">
                  <ShoppingCart className="w-14 h-14 mb-3 opacity-20" />
                  <p className="text-sm">Your basket is empty</p>
                </div>
              ) : (
                cart.map((item, idx) => {
                  const shield = evaluateHouseholdShield(item, profiles);
                  const blocked = shield.filter((s) => s.status === "blocked");
                  return (
                    <div
                      key={idx}
                      className="flex justify-between items-center p-3 rounded-xl border bg-white hover:border-primary/30 transition-colors gap-2"
                    >
                      <div>
                        <p className="font-semibold text-sm text-slate-900">
                          {item.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          ₹{(item.price / 100).toFixed(2)} •{" "}
                          {getDaysRemaining(item.expiryDate) < 0
                            ? "Expired!"
                            : `${getDaysRemaining(item.expiryDate)}d fresh`}
                        </p>
                        {blocked.length > 0 && (
                          <span className="text-[11px] font-semibold text-red-600">
                            {blocked[0].summaryBadge}
                          </span>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:bg-destructive/10 shrink-0"
                        onClick={() => {
                          const next = [...cart];
                          next.splice(idx, 1);
                          setCart(next);
                        }}
                      >
                        <Trash className="w-4 h-4" />
                      </Button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-6 bg-gray-50 border-t space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-sm font-medium text-gray-600">
                  Estimated Value
                </span>
                <span className="text-2xl font-bold text-gray-900">
                  ₹{(total / 100).toFixed(2)}
                </span>
              </div>
              <Button
                className="w-full h-12 text-base font-semibold shadow-lg shadow-primary/20"
                disabled={cart.length === 0 || saveToPantry.isPending}
                onClick={handleSaveToPantry}
              >
                {saveToPantry.isPending ? (
                  <>
                    <Loader2 className="animate-spin mr-2 w-4 h-4" />
                    Saving to Pantry...
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="mr-2 w-5 h-5" />
                    Save Items to My Pantry
                  </>
                )}
              </Button>
              <div className="text-[11px] text-center text-slate-400 flex items-center justify-center gap-1">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Track expiry timers & delete once eaten in your Dashboard
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
