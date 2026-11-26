import { db, hasDatabase } from "./db";
import {
  users,
  products,
  purchases,
  householdProfiles,
  type User,
  type InsertUser,
  type Product,
  type InsertProduct,
  type Purchase,
  type InsertPurchase,
  type HouseholdProfile,
  type InsertHouseholdProfile,
  type StorageState,
} from "@shared/schema";
import { computeEffectiveExpiryDate } from "@shared/intelligence";
import { eq, desc, and, sql } from "drizzle-orm";

export type PurchaseWithProduct = {
  purchase: Purchase;
  product: Product;
};

export interface IStorage {
  readonly mode: "postgres" | "memory";

  // User
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUserByCustomId(customId: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUserGoals(
    id: number,
    goals: { dailyCalorieGoal: number; dailyProteinGoal: number }
  ): Promise<User | undefined>;
  recordPurchaseOutcome(
    userId: number,
    outcome: "ate" | "wasted" | "delete"
  ): Promise<User | undefined>;

  // Product
  getProducts(): Promise<Product[]>;
  getProduct(id: number): Promise<Product | undefined>;
  getProductByQr(qrCodeId: string): Promise<Product | undefined>;
  createProduct(product: InsertProduct): Promise<Product>;
  updateProduct(id: number, product: Partial<InsertProduct>): Promise<Product | undefined>;
  deleteProduct(id: number): Promise<void>;

  // Purchase / Pantry
  getPurchases(userId: number): Promise<PurchaseWithProduct[]>;
  getPurchaseById(id: number, userId: number): Promise<PurchaseWithProduct | undefined>;
  createPurchase(purchase: InsertPurchase): Promise<Purchase>;
  updatePurchaseStorage(
    id: number,
    userId: number,
    storageState: StorageState
  ): Promise<PurchaseWithProduct | undefined>;
  deletePurchase(id: number, userId: number): Promise<boolean>;

  // Household Profiles
  getHouseholdProfiles(userId: number): Promise<HouseholdProfile[]>;
  createHouseholdProfile(
    userId: number,
    profile: InsertHouseholdProfile
  ): Promise<HouseholdProfile>;
  updateHouseholdProfile(
    id: number,
    userId: number,
    updates: Partial<InsertHouseholdProfile>
  ): Promise<HouseholdProfile | undefined>;
  deleteHouseholdProfile(id: number, userId: number): Promise<boolean>;
}

function buildStorageTimestamps(
  product: Product,
  storageState: StorageState
): {
  storageState: StorageState;
  openedAt: string | null;
  frozenAt: string | null;
  effectiveExpiryDate: string;
} {
  const now = new Date();
  const nowIso = now.toISOString();
  const effectiveExpiryDate = computeEffectiveExpiryDate(product, storageState, now);

  if (storageState === "opened") {
    return { storageState, openedAt: nowIso, frozenAt: null, effectiveExpiryDate };
  }
  if (storageState === "frozen") {
    return { storageState, openedAt: null, frozenAt: nowIso, effectiveExpiryDate };
  }
  return { storageState: "sealed", openedAt: null, frozenAt: null, effectiveExpiryDate };
}

export class DatabaseStorage implements IStorage {
  readonly mode = "postgres" as const;

  private get database() {
    if (!db) throw new Error("Database not initialized");
    return db;
  }

  async getUser(id: number): Promise<User | undefined> {
    const [user] = await this.database.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await this.database.select().from(users).where(eq(users.username, username));
    return user;
  }

  async getUserByCustomId(customId: string): Promise<User | undefined> {
    const [user] = await this.database.select().from(users).where(eq(users.customId, customId));
    return user;
  }

  async createUser(user: InsertUser): Promise<User> {
    const [newUser] = await this.database.insert(users).values(user).returning();
    return newUser;
  }

  async updateUserGoals(
    id: number,
    goals: { dailyCalorieGoal: number; dailyProteinGoal: number }
  ): Promise<User | undefined> {
    const [updated] = await this.database
      .update(users)
      .set(goals)
      .where(eq(users.id, id))
      .returning();
    return updated;
  }

  async recordPurchaseOutcome(
    userId: number,
    outcome: "ate" | "wasted" | "delete"
  ): Promise<User | undefined> {
    if (outcome === "delete") return this.getUser(userId);
    const [updated] = await this.database
      .update(users)
      .set(
        outcome === "ate"
          ? { itemsRescued: sql`${users.itemsRescued} + 1` }
          : { itemsWasted: sql`${users.itemsWasted} + 1` }
      )
      .where(eq(users.id, userId))
      .returning();
    return updated;
  }

  async getProducts(): Promise<Product[]> {
    return await this.database
      .select()
      .from(products)
      .orderBy(desc(products.manufacturingDate));
  }

  async getProduct(id: number): Promise<Product | undefined> {
    const [product] = await this.database.select().from(products).where(eq(products.id, id));
    return product;
  }

  async getProductByQr(qrCodeId: string): Promise<Product | undefined> {
    const [product] = await this.database
      .select()
      .from(products)
      .where(eq(products.qrCodeId, qrCodeId));
    return product;
  }

  async createProduct(product: InsertProduct): Promise<Product> {
    const [newProduct] = await this.database.insert(products).values(product).returning();
    return newProduct;
  }

  async updateProduct(
    id: number,
    updates: Partial<InsertProduct>
  ): Promise<Product | undefined> {
    const [updated] = await this.database
      .update(products)
      .set(updates)
      .where(eq(products.id, id))
      .returning();
    return updated;
  }

  async deleteProduct(id: number): Promise<void> {
    await this.database.delete(purchases).where(eq(purchases.productId, id));
    await this.database.delete(products).where(eq(products.id, id));
  }

  async getPurchases(userId: number): Promise<PurchaseWithProduct[]> {
    const results = await this.database
      .select({ purchase: purchases, product: products })
      .from(purchases)
      .innerJoin(products, eq(purchases.productId, products.id))
      .where(eq(purchases.userId, userId))
      .orderBy(desc(purchases.purchasedAt));

    return results.map((r) => ({ purchase: r.purchase, product: r.product }));
  }

  async getPurchaseById(
    id: number,
    userId: number
  ): Promise<PurchaseWithProduct | undefined> {
    const [row] = await this.database
      .select({ purchase: purchases, product: products })
      .from(purchases)
      .innerJoin(products, eq(purchases.productId, products.id))
      .where(and(eq(purchases.id, id), eq(purchases.userId, userId)));
    return row ? { purchase: row.purchase, product: row.product } : undefined;
  }

  async createPurchase(purchase: InsertPurchase): Promise<Purchase> {
    const product = await this.getProduct(purchase.productId);
    const effectiveExpiryDate =
      purchase.effectiveExpiryDate ??
      (product ? (product.expiryDate as string) : null);

    const [newPurchase] = await this.database
      .insert(purchases)
      .values({
        ...purchase,
        storageState: purchase.storageState || "sealed",
        effectiveExpiryDate,
        quantity: purchase.quantity ?? 1,
      })
      .returning();
    return newPurchase;
  }

  async updatePurchaseStorage(
    id: number,
    userId: number,
    storageState: StorageState
  ): Promise<PurchaseWithProduct | undefined> {
    const existing = await this.getPurchaseById(id, userId);
    if (!existing) return undefined;

    const patch = buildStorageTimestamps(existing.product, storageState);
    const [updated] = await this.database
      .update(purchases)
      .set(patch)
      .where(and(eq(purchases.id, id), eq(purchases.userId, userId)))
      .returning();

    return updated ? { purchase: updated, product: existing.product } : undefined;
  }

  async deletePurchase(id: number, userId: number): Promise<boolean> {
    const deleted = await this.database
      .delete(purchases)
      .where(and(eq(purchases.id, id), eq(purchases.userId, userId)))
      .returning();
    return deleted.length > 0;
  }

  async getHouseholdProfiles(userId: number): Promise<HouseholdProfile[]> {
    return await this.database
      .select()
      .from(householdProfiles)
      .where(eq(householdProfiles.userId, userId))
      .orderBy(householdProfiles.id);
  }

  async createHouseholdProfile(
    userId: number,
    profile: InsertHouseholdProfile
  ): Promise<HouseholdProfile> {
    const [created] = await this.database
      .insert(householdProfiles)
      .values({ ...profile, userId })
      .returning();
    return created;
  }

  async updateHouseholdProfile(
    id: number,
    userId: number,
    updates: Partial<InsertHouseholdProfile>
  ): Promise<HouseholdProfile | undefined> {
    const [updated] = await this.database
      .update(householdProfiles)
      .set(updates)
      .where(and(eq(householdProfiles.id, id), eq(householdProfiles.userId, userId)))
      .returning();
    return updated;
  }

  async deleteHouseholdProfile(id: number, userId: number): Promise<boolean> {
    const deleted = await this.database
      .delete(householdProfiles)
      .where(and(eq(householdProfiles.id, id), eq(householdProfiles.userId, userId)))
      .returning();
    return deleted.length > 0;
  }
}

export class MemStorage implements IStorage {
  readonly mode = "memory" as const;

  private nextUserId = 1;
  private nextProductId = 1;
  private nextPurchaseId = 1;
  private nextProfileId = 1;

  private usersList: User[] = [];
  private productsList: Product[] = [];
  private purchasesList: Purchase[] = [];
  private profilesList: HouseholdProfile[] = [];

  async getUser(id: number): Promise<User | undefined> {
    return this.usersList.find((u) => u.id === id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return this.usersList.find((u) => u.username === username);
  }

  async getUserByCustomId(customId: string): Promise<User | undefined> {
    return this.usersList.find((u) => u.customId === customId);
  }

  async createUser(user: InsertUser): Promise<User> {
    const created: User = {
      id: this.nextUserId++,
      username: user.username,
      password: user.password,
      role: user.role ?? "user",
      customId: user.customId ?? null,
      dailyCalorieGoal: user.dailyCalorieGoal ?? 2000,
      dailyProteinGoal: user.dailyProteinGoal ?? 90,
      itemsRescued: user.itemsRescued ?? 0,
      itemsWasted: user.itemsWasted ?? 0,
    };
    this.usersList.push(created);
    return created;
  }

  async updateUserGoals(
    id: number,
    goals: { dailyCalorieGoal: number; dailyProteinGoal: number }
  ): Promise<User | undefined> {
    const user = await this.getUser(id);
    if (!user) return undefined;
    user.dailyCalorieGoal = goals.dailyCalorieGoal;
    user.dailyProteinGoal = goals.dailyProteinGoal;
    return user;
  }

  async recordPurchaseOutcome(
    userId: number,
    outcome: "ate" | "wasted" | "delete"
  ): Promise<User | undefined> {
    const user = await this.getUser(userId);
    if (!user) return undefined;
    if (outcome === "ate") user.itemsRescued += 1;
    else if (outcome === "wasted") user.itemsWasted += 1;
    return user;
  }

  async getProducts(): Promise<Product[]> {
    return [...this.productsList].sort((a, b) =>
      String(b.manufacturingDate).localeCompare(String(a.manufacturingDate))
    );
  }

  async getProduct(id: number): Promise<Product | undefined> {
    return this.productsList.find((p) => p.id === id);
  }

  async getProductByQr(qrCodeId: string): Promise<Product | undefined> {
    return this.productsList.find((p) => p.qrCodeId === qrCodeId);
  }

  async createProduct(product: InsertProduct): Promise<Product> {
    const created: Product = {
      id: this.nextProductId++,
      name: product.name,
      price: product.price,
      manufacturingDate: product.manufacturingDate,
      expiryDate: product.expiryDate,
      nutritionalInfo: product.nutritionalInfo,
      ingredients: product.ingredients ?? [],
      qrCodeId: product.qrCodeId,
      category: product.category ?? "general",
      marketingClaims: product.marketingClaims ?? [],
      openedShelfLifeDays: product.openedShelfLifeDays ?? null,
      frozenShelfLifeDays: product.frozenShelfLifeDays ?? null,
      preservationTip: product.preservationTip ?? null,
    };
    this.productsList.push(created);
    return created;
  }

  async updateProduct(
    id: number,
    updates: Partial<InsertProduct>
  ): Promise<Product | undefined> {
    const idx = this.productsList.findIndex((p) => p.id === id);
    if (idx === -1) return undefined;
    this.productsList[idx] = { ...this.productsList[idx], ...updates };
    return this.productsList[idx];
  }

  async deleteProduct(id: number): Promise<void> {
    this.purchasesList = this.purchasesList.filter((p) => p.productId !== id);
    this.productsList = this.productsList.filter((p) => p.id !== id);
  }

  async getPurchases(userId: number): Promise<PurchaseWithProduct[]> {
    return this.purchasesList
      .filter((p) => p.userId === userId)
      .sort((a, b) => String(b.purchasedAt).localeCompare(String(a.purchasedAt)))
      .map((purchase) => {
        const product = this.productsList.find((pr) => pr.id === purchase.productId);
        return product ? { purchase, product } : null;
      })
      .filter((x): x is PurchaseWithProduct => x !== null);
  }

  async getPurchaseById(
    id: number,
    userId: number
  ): Promise<PurchaseWithProduct | undefined> {
    const purchase = this.purchasesList.find(
      (p) => p.id === id && p.userId === userId
    );
    if (!purchase) return undefined;
    const product = await this.getProduct(purchase.productId);
    return product ? { purchase, product } : undefined;
  }

  async createPurchase(purchase: InsertPurchase): Promise<Purchase> {
    const product = await this.getProduct(purchase.productId);
    const created: Purchase = {
      id: this.nextPurchaseId++,
      userId: purchase.userId,
      productId: purchase.productId,
      purchasedAt: new Date().toISOString(),
      storageState: purchase.storageState ?? "sealed",
      openedAt: purchase.openedAt ?? null,
      frozenAt: purchase.frozenAt ?? null,
      effectiveExpiryDate:
        purchase.effectiveExpiryDate ??
        (product ? (product.expiryDate as string) : null),
      quantity: purchase.quantity ?? 1,
    };
    this.purchasesList.push(created);
    return created;
  }

  async updatePurchaseStorage(
    id: number,
    userId: number,
    storageState: StorageState
  ): Promise<PurchaseWithProduct | undefined> {
    const existing = await this.getPurchaseById(id, userId);
    if (!existing) return undefined;
    const patch = buildStorageTimestamps(existing.product, storageState);
    Object.assign(existing.purchase, patch);
    return existing;
  }

  async deletePurchase(id: number, userId: number): Promise<boolean> {
    const before = this.purchasesList.length;
    this.purchasesList = this.purchasesList.filter(
      (p) => !(p.id === id && p.userId === userId)
    );
    return this.purchasesList.length < before;
  }

  async getHouseholdProfiles(userId: number): Promise<HouseholdProfile[]> {
    return this.profilesList
      .filter((p) => p.userId === userId)
      .sort((a, b) => a.id - b.id);
  }

  async createHouseholdProfile(
    userId: number,
    profile: InsertHouseholdProfile
  ): Promise<HouseholdProfile> {
    const created: HouseholdProfile = {
      id: this.nextProfileId++,
      userId,
      name: profile.name,
      relation: profile.relation ?? "Member",
      dietaryTags: profile.dietaryTags,
      isActive: profile.isActive ?? true,
      createdAt: new Date().toISOString(),
    };
    this.profilesList.push(created);
    return created;
  }

  async updateHouseholdProfile(
    id: number,
    userId: number,
    updates: Partial<InsertHouseholdProfile>
  ): Promise<HouseholdProfile | undefined> {
    const existing = this.profilesList.find(
      (p) => p.id === id && p.userId === userId
    );
    if (!existing) return undefined;
    Object.assign(existing, updates);
    return existing;
  }

  async deleteHouseholdProfile(id: number, userId: number): Promise<boolean> {
    const before = this.profilesList.length;
    this.profilesList = this.profilesList.filter(
      (p) => !(p.id === id && p.userId === userId)
    );
    return this.profilesList.length < before;
  }
}

export const storage: IStorage = hasDatabase ? new DatabaseStorage() : new MemStorage();
