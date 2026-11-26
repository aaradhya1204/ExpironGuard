import { useState } from "react";
import { useProducts } from "@/hooks/use-products";
import { analyzeLabel } from "@shared/intelligence";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  insertProductSchema,
  type InsertProduct,
  type Product,
} from "@shared/routes";
import { format, isValid } from "date-fns";
import { QRCodeSVG } from "qrcode.react";
import {
  Calendar,
  Loader2,
  Pencil,
  Plus,
  Tag,
  Trash2,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { z } from "zod";

const formSchema = insertProductSchema.extend({
  price: z.coerce.number().min(1, "Price must be positive"),
  manufacturingDate: z.string().min(1, "Manufacturing date is required"),
  expiryDate: z.string().min(1, "Expiry date is required"),
  nutritionalInfo: z.string().min(1, "Nutritional info is required"),
  ingredients: z.string().optional().default(""),
  category: z.string().optional().default("general"),
  marketingClaims: z.string().optional().default(""),
  openedShelfLifeDays: z.string().optional().default(""),
  frozenShelfLifeDays: z.string().optional().default(""),
  preservationTip: z.string().optional().default(""),
});

type ProductFormValues = z.infer<typeof formSchema>;

function formatNutritionForInput(val: unknown): string {
  if (typeof val === "string") return val;
  if (val && typeof val === "object") {
    return Object.entries(val as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${v}`)
      .join(", ");
  }
  return "Calories: 120, Protein: 5g, Sugar: 4g";
}

function toYmd(val: unknown): string {
  if (!val) return "";
  const str = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const d = new Date(str);
  return isValid(d) ? d.toISOString().slice(0, 10) : "";
}

export default function AdminDashboard() {
  const { products, isLoading, create, update, remove } = useProducts();
  const [isOpen, setIsOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      price: 5000,
      manufacturingDate: "",
      expiryDate: "",
      nutritionalInfo: "calories: 120, protein: 5g, sugar: 4g, sodium: 120mg",
      ingredients: "",
      qrCodeId: crypto.randomUUID(),
      category: "general",
      marketingClaims: "",
      openedShelfLifeDays: "3",
      frozenShelfLifeDays: "60",
      preservationTip: "",
    },
  });

  const openCreateDialog = () => {
    setEditingProduct(null);
    form.reset({
      name: "",
      price: 5000,
      manufacturingDate: "",
      expiryDate: "",
      nutritionalInfo: "calories: 120, protein: 5g, sugar: 4g, sodium: 120mg",
      ingredients: "",
      qrCodeId: crypto.randomUUID(),
      category: "general",
      marketingClaims: "",
      openedShelfLifeDays: "3",
      frozenShelfLifeDays: "60",
      preservationTip: "",
    });
    setIsOpen(true);
  };

  const openEditDialog = (product: Product) => {
    setEditingProduct(product);
    form.reset({
      name: product.name,
      price: product.price,
      manufacturingDate: toYmd(product.manufacturingDate),
      expiryDate: toYmd(product.expiryDate),
      nutritionalInfo: formatNutritionForInput(product.nutritionalInfo),
      ingredients: (product.ingredients || []).join(", "),
      qrCodeId: product.qrCodeId,
      category: product.category || "general",
      marketingClaims: (product.marketingClaims || []).join(", "),
      openedShelfLifeDays: product.openedShelfLifeDays
        ? String(product.openedShelfLifeDays)
        : "",
      frozenShelfLifeDays: product.frozenShelfLifeDays
        ? String(product.frozenShelfLifeDays)
        : "",
      preservationTip: product.preservationTip || "",
    });
    setIsOpen(true);
  };

  const onSubmit = (data: ProductFormValues) => {
    const splitCsv = (raw?: string) =>
      (raw || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    const payload: InsertProduct = {
      name: data.name,
      price: data.price,
      nutritionalInfo: data.nutritionalInfo,
      qrCodeId: data.qrCodeId,
      ingredients: splitCsv(data.ingredients),
      manufacturingDate: data.manufacturingDate,
      expiryDate: data.expiryDate,
      category: data.category || "general",
      marketingClaims: splitCsv(data.marketingClaims),
      openedShelfLifeDays: data.openedShelfLifeDays
        ? Number(data.openedShelfLifeDays)
        : null,
      frozenShelfLifeDays: data.frozenShelfLifeDays
        ? Number(data.frozenShelfLifeDays)
        : null,
      preservationTip: data.preservationTip?.trim() || null,
    };

    if (editingProduct) {
      update.mutate(
        { id: editingProduct.id, data: payload },
        { onSuccess: () => setIsOpen(false) }
      );
    } else {
      create.mutate(payload, {
        onSuccess: () => setIsOpen(false),
      });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      <header className="bg-white shadow-sm pt-8 pb-10 px-4 sm:px-6 lg:px-8 border-b">
        <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-end gap-4">
          <div>
            <Badge className="mb-2 bg-emerald-600 text-white">Admin v2.0</Badge>
            <h1 className="text-3xl font-display font-bold text-gray-900 mb-1">
              Smart Label & Inventory Studio
            </h1>
            <p className="text-muted-foreground text-sm">
              Manage products, shelf-life rules, marketing claims, and QR codes with live BS Detector scores.
            </p>
          </div>

          <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
              <Button
                size="lg"
                onClick={openCreateDialog}
                className="shadow-lg shadow-primary/20"
              >
                <Plus className="w-5 h-5 mr-2" /> Add Product
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {editingProduct ? "Edit Product" : "Add New Product"}
                </DialogTitle>
              </DialogHeader>

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Product Name</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Organic Milk" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="category"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Category</FormLabel>
                          <FormControl>
                            <select
                              {...field}
                              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            >
                              <option value="dairy">Dairy</option>
                              <option value="bakery">Bakery</option>
                              <option value="produce">Produce</option>
                              <option value="snacks">Snacks</option>
                              <option value="beverages">Beverages</option>
                              <option value="pantry">Pantry</option>
                              <option value="general">General</option>
                            </select>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="price"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Price (paise)</FormLabel>
                          <FormControl>
                            <Input type="number" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="qrCodeId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>QR ID</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              readOnly={Boolean(editingProduct)}
                              className={editingProduct ? "bg-gray-100" : ""}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="manufacturingDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Mfg Date</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="expiryDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Expiry Date</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="openedShelfLifeDays"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Opened Shelf Life (days)</FormLabel>
                          <FormControl>
                            <Input type="number" placeholder="3" {...field} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="frozenShelfLifeDays"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Frozen Shelf Life (days)</FormLabel>
                          <FormControl>
                            <Input type="number" placeholder="60" {...field} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="marketingClaims"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Package Marketing Claims (comma separated)
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder="No Refined Sugar, 100% Natural..."
                            {...field}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="nutritionalInfo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nutritional Info</FormLabel>
                        <FormControl>
                          <Input {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="ingredients"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Ingredients (comma separated)</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Milk, Maltodextrin, Palm Oil, E150d..."
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="preservationTip"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Preservation Coach Tip</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Store on middle fridge shelf..."
                            {...field}
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={create.isPending || update.isPending}
                  >
                    {create.isPending || update.isPending
                      ? "Saving..."
                      : editingProduct
                      ? "Update Product"
                      : "Add to Inventory"}
                  </Button>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        {isLoading ? (
          <div className="flex justify-center p-12">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {products?.map((product) => {
              const analysis = analyzeLabel(product);
              return (
                <Card key={product.id} className="overflow-hidden group bg-white">
                  <CardContent className="p-6 space-y-4">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-lg">{product.name}</h3>
                        </div>
                        <p className="text-primary font-bold">
                          ₹{(product.price / 100).toFixed(2)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditDialog(product)}
                          title="Edit product"
                        >
                          <Pencil className="w-4 h-4 text-slate-600" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:bg-destructive/10"
                          onClick={() => remove.mutate(product.id)}
                          title="Delete product"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="outline" className="text-[11px] capitalize">
                        {product.category}
                      </Badge>
                      <Badge
                        className={`text-[11px] ${
                          analysis.healthGrade === "A" || analysis.healthGrade === "B"
                            ? "bg-emerald-600 text-white"
                            : analysis.healthGrade === "C"
                            ? "bg-amber-500 text-white"
                            : "bg-red-600 text-white"
                        }`}
                      >
                        Grade {analysis.healthGrade} • NOVA {analysis.novaScore}
                      </Badge>
                      {analysis.bsAlerts.length > 0 && (
                        <Badge
                          variant="outline"
                          className="text-[11px] border-red-200 bg-red-50 text-red-700"
                        >
                          {analysis.bsAlerts.length} BS Flag
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="bg-white p-2 rounded-lg border shadow-sm">
                        <QRCodeSVG value={product.qrCodeId} size={76} />
                      </div>
                      <div className="text-xs text-muted-foreground space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Tag className="w-3 h-3" /> {product.qrCodeId}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3 h-3" /> Exp:{" "}
                          {(() => {
                            if (!product.expiryDate) return "N/A";
                            const d = new Date(product.expiryDate as any);
                            return isValid(d) ? format(d, "MMM d, yyyy") : "N/A";
                          })()}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
