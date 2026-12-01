// PYNGOO — iOS Apple In-App Purchase (IAP) servisi
//
// Apple App Store Review Guideline 3.1.1: uygulama içinde kullanılan sanal para (altın)
// iOS'ta YALNIZCA Apple'ın kendi satın alma sistemi (StoreKit) üzerinden satılabilir.
// Bu dosya SADECE iOS'ta devreye girer (isIosNative() false ise hiçbir şey yapmaz);
// web ve Android'de Market.tsx eskisi gibi Shopier/kripto/havale akışını kullanmaya devam eder.
//
// ÖNEMLİ: Altın burada İSTEMCİDE eklenmez. Apple satın almayı onayladıktan sonra
// RevenueCat bir webhook gönderir -> Supabase Edge Function (revenuecat-webhook)
// -> credit_iap_gold() sunucu fonksiyonu altını profiles tablosuna yazar.
// Bu dosyadaki "success" dönüşü yalnızca "Apple ödemeyi onayladı, kredi yolda" demektir;
// bakiye, Layout.tsx'teki mevcut realtime abonelik üzerinden birkaç saniye içinde
// kendiliğinden güncellenir (ek bir polling YOK — Supabase Nano kuralına uygun).

import { Capacitor } from '@capacitor/core';
// NOT: Daha once bilerek dynamic import() kullaniyordu (web/Android bundle'ini kucultmek icin).
// TANI: ic zaman asimlari (10-25 sn) hic tetiklenmeden yalnizca en distaki 55 sn'lik zaman
// asimi ateslendi — bu, dynamic import()'un cihazda hic tamamlanmadan takildigini gosteriyor
// (fonksiyona daha girmeden). Statik import'a gecerek bunu tamamen ortadan kaldiriyoruz.
import { Purchases, PRODUCT_CATEGORY } from '@revenuecat/purchases-capacitor';

export const isIosNative = (): boolean =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';

export const isAndroidNative = (): boolean =>
  !__IS_IOS__ && Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

export const isNativeStore = (): boolean =>
  isIosNative() || isAndroidNative();

export const getActiveStoreType = (): 'apple' | 'google' | 'none' => {
  if (isIosNative()) return 'apple';
  if (!__IS_IOS__ && isAndroidNative()) return 'google';
  return 'none';
};

const REVENUECAT_IOS_API_KEY = (import.meta.env.VITE_REVENUECAT_IOS_API_KEY || '').trim();
const REVENUECAT_GOOGLE_API_KEY = !__IS_IOS__ ? (import.meta.env.VITE_REVENUECAT_GOOGLE_API_KEY || '').trim() : '';

export function getActiveApiKey(): string {
  if (isIosNative()) return REVENUECAT_IOS_API_KEY;
  if (isAndroidNative()) return REVENUECAT_GOOGLE_API_KEY;
  return '';
}

export function iapAvailable(): boolean {
  if (isIosNative()) return REVENUECAT_IOS_API_KEY.length > 0;
  if (isAndroidNative()) return REVENUECAT_GOOGLE_API_KEY.length > 0;
  return false;
}

let configuredForUserId: string | null = null;

async function getPurchases(): Promise<typeof Purchases> {
  return Purchases;
}

// Native köprü yanıt vermezse (RevenueCat eklentisi ile bir sorun olursa) sonsuza kadar
// beklemek yerine belirli sürede net bir hata fırlatır.
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout:${label}`)), ms);
    promise.then(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}

// configure() çağrısını (henüz yapılmadıysa veya önceki deneme hiç bitmediyse) garanti eder.
async function ensureConfigured(userId: string): Promise<void> {
  if (configuredForUserId === userId) return;
  const key = getActiveApiKey();
  if (!key) return;
  try {
    // Webhook (credit_iap_gold) altını bu kimlikle profiles.id'ye eşler; olmazsa
    // satın alma anonim kimliğe yazılır ve altın hiç yüklenmez.
    Purchases.configure({
      apiKey: key,
      appUserID: userId,
    });
  } catch (err) {
    console.warn('Purchases.configure call error:', err);
  }
  // Native köprünün configure'ı alması için kısa 500ms bekleme
  await new Promise((r) => setTimeout(r, 500));
  configuredForUserId = userId;
}

// Uygulama açılışında / kullanıcı giriş yaptığında bir kere çağrılır (Market.tsx mount).
// appUserID = Supabase kullanıcı UUID'si: webhook bu kimlikle profiles.id eşleştirir.
export async function initIAP(userId: string): Promise<void> {
  if (!iapAvailable() || !userId) return;
  try {
    await ensureConfigured(userId);
  } catch (err) {
    console.error('RevenueCat baslatma hatasi:', err);
  }
}

export type IapPurchaseOutcome =
  | { status: 'success'; productId: string }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

export async function purchaseGoldProduct(
  productId: string,
  userId: string,
  onStep?: (step: string) => void
): Promise<IapPurchaseOutcome> {
  if (!iapAvailable()) return { status: 'error', message: 'not_available' };
  // Iz (breadcrumb): hangi adima kadar ilerledigimizi hem CANLI ekrana (onStep) hem de
  // hata mesajina ekleriz, boyle Mac/konsol olmadan da TAM olarak nerede tikandigini goruruz.
  const steps: string[] = [];
  const mark = (s: string) => {
    steps.push(s);
    try { onStep?.(s); } catch (_) {}
  };
  try {
    mark('▶ başladı');

    // ÖNCE (native cagri YAPMADAN, aninda cevap verir): eklenti Capacitor koprusune
    // gercekten kayitli mi? RevenueCat'in kendi forumunda birebir ayni sikayette
    // ("purchase call never resolves, no errors, no payment sheet, nothing") ekip
    // bunun "native eklenti hic kayit olmamis, JS web fallback'ine dusuyor ve o da
    // hicbir zaman cevap vermiyor" oldugunu teyit etmisti.
    if (!Capacitor.isPluginAvailable('Purchases')) {
      return { status: 'error', message: `steps=${steps.join('>')} | NATIVE_PLUGIN_NOT_REGISTERED` };
    }
    mark('1. configure gönderiliyor...');
    await ensureConfigured(userId);
    mark('✅ configure tamam');

    // Android Google Play Billing'de getProducts() varsayilan olarak SUBSCRIPTION arar;
    // tek seferlik altin paketleri icin NON_SUBSCRIPTION verilmezse Android'de urun bulunamaz.
    // iOS bu parametreyi yoksayar (her iki platformda guvenlidir).
    const isSubProduct = productId.includes('.vip.');
    const productType = isSubProduct
      ? PRODUCT_CATEGORY.SUBSCRIPTION
      : PRODUCT_CATEGORY.NON_SUBSCRIPTION;

    mark('2. getProducts (' + productId + ')...');
    const { products } = await withTimeout<any>(
      Purchases.getProducts({ productIdentifiers: [productId], type: productType }),
      25000,
      'getProducts'
    );
    mark('✅ getProducts tamam (' + (products?.length ?? 0) + ' ürün)');
    const product = products && products[0];
    if (!product) return { status: 'error', message: `steps=${steps.join('>')} | product_not_found` };

    const storeTitle = !__IS_IOS__ && isAndroidNative() ? 'Google Play' : 'Apple';
    mark(`3. purchaseStoreProduct (${storeTitle} ödeme penceresi)...`);
    const result = await withTimeout<any>(
      Purchases.purchaseStoreProduct({ product }),
      90000,
      'purchaseStoreProduct'
    );
    mark('✅ satın alma tamamlandı');
    return { status: 'success', productId: result.productIdentifier };
  } catch (err: any) {
    if (err?.userCancelled === true || err?.code === '1' /* PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR */) {
      return { status: 'cancelled' };
    }
    const msg = err?.message || String(err);
    mark(`❌ hata: ${msg}`);
    console.error('Apple satin alma hatasi:', steps.join('>'), err);
    return { status: 'error', message: `steps=${steps.join('>')} | ${msg}` };
  }
}

// Apple'ın gerektirdiği "Satın Alımları Geri Yükle" (yeni cihaz / silinip yeniden kurulum senaryosu).
export async function restoreGoldPurchases(): Promise<{ success: boolean; message?: string }> {
  if (!iapAvailable()) return { success: false, message: 'not_available' };
  try {
    const Purchases = await getPurchases();
    await Purchases.restorePurchases();
    return { success: true };
  } catch (err: any) {
    console.error('Geri yukleme hatasi:', err);
    return { success: false, message: err?.message || 'unknown' };
  }
}
