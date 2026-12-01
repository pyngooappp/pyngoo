import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const isIos = process.env.VITE_PLATFORM === 'ios';

// Yalnızca iOS (VITE_PLATFORM=ios) derlemesinde web'e özel ödeme/kripto/IBAN/çekim/landing/panel
// çeviri anahtarlarını ve Android/Google Play referanslarını derleme aşamasında tamamen temizler.
// Web ve Android derlemelerine HİÇ dokunmaz.
function iosBundleSanitizer(): Plugin {
  const STRIP_KEY_PATTERNS = [
    /^landing_/,
    /^recruit_/,
    /^streamer_perk_payout_/,
    /^streamer_withdraw_btn$/,
    /^streamer_become_host_banner$/,
    /^market_android_coming_soon$/,
    /^market_google_/,
    /^market_crypto_/,
    /^market_modal_copy_iban$/,
    /^market_modal_crypto_/,
    /^market_modal_transfer/,
    /^market_modal_card/,
    /^market_modal_bank/,
    /^market_modal_havale/,
    /^market_modal_sender_/,
    /^market_modal_processing$/,
    /^market_card_/,
    /^market_3ds_/,
    /^streamer_cockpit_/,
    /^streamer_status_/,
    /^streamer_offline_hint$/,
    /^profile_moderator_panel$/,
    /^profile_streamer_center_desc$/,
    /^profile_wallet_card_title$/,
    /^profile_wallet_card_desc$/,
    /^profile_studio_rate$/,
    /^host_center_payout_btn$/,
    /^streamer_modal_/,
    /^wallet_method_/,
    /^wallet_iban$/,
    /^wallet_crypto_/,
    /^wallet_paypal_/,
    /^wallet_swift_/,
    /^wallet_withdraw/,
    /^wallet_recipient_name/,
    /^wallet_request_/,
    /^wallet_requests_count$/,
    /^wallet_history_title$/,
    /^wallet_no_history$/,
    /^wallet_status_(pending|approved|completed|rejected)/,
    /^wallet_step_approved$/,
    /^wallet_process_/,
    /^wallet_min_amount_err$/,
    /^wallet_insufficient_err$/,
    /^wallet_err_/,
    /^wallet_amount$/,
    /^wallet_submit$/,
    /^wallet_requirement_met$/,
    /^wallet_threshold_/,
    /^login_err_apple_soon$/,
    /^common_soon$/,
  ];

  const shouldStripKey = (key: string) =>
    STRIP_KEY_PATTERNS.some((re) => re.test(key));

  return {
    name: 'pyngoo-ios-bundle-sanitizer',
    enforce: 'pre',
    transform(code, id) {
      if (!isIos) return null;
      const norm = id.replace(/\\/g, '/');

      if (
        norm.endsWith('/src/utils/i18n.ts') ||
        norm.endsWith('/src/utils/i18nExtra.ts') ||
        norm.endsWith('/src/utils/landingTranslations.ts')
      ) {
        const lines = code.split(/\r?\n/);
        const kept = lines.filter((line) => {
          const m = line.match(/^\s*["']?([A-Za-z0-9_]+)["']?\s*:/);
          if (m && shouldStripKey(m[1])) {
            return false;
          }
          return true;
        });
        return { code: kept.join('\n'), map: null };
      }

      if (norm.endsWith('/src/components/legalContent.ts')) {
        const cleaned = code
          .replace(/Google Play/gi, 'App Store')
          .replace(/Apple\s*(&|and|ve|y|et|und|e|и|və|و)\s*Google/gi, 'Apple')
          .replace(/\bwithdrawal(s)?\b/gi, 'reward$1');
        return { code: cleaned, map: null };
      }

      return null;
    },
  };
}

// Not: Agora token'ı artık yalnızca Supabase 'agora-token' Edge Function'ında üretilir.
// Bu yüzden 'agora-token' paketi ve Node polyfill'leri (elliptic / crypto-browserify açıkları)
// istemci derlemesinden tamamen çıkarıldı.
export default defineConfig({
  define: {
    __IS_IOS__: JSON.stringify(isIos),
  },
  server: {
    host: true, // Ağdaki cihazların (telefonun vs.) erişebilmesi için
    allowedHosts: true, // Tunnelmole gibi dış bağlantıları engellememesi için
  },
  plugins: [
    iosBundleSanitizer(),
    react(),
  ],
});
