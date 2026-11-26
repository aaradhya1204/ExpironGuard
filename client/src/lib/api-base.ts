const isNative = (): boolean => {
  return typeof (window as any)?.Capacitor !== "undefined";
};

export const API_BASE: string = isNative()
  ? import.meta.env.VITE_API_BASE || ""
  : "";
