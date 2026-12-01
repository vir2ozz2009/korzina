// Optional secrets are provisioned outside Git. Resource binding types come from cf workers types.
export type AuthSecrets = {
  PLATFORM_BOT_TOKEN?: string;
  CLOUDFLARE_ANALYTICS_TOKEN?: string;
  BOOTSTRAP_TELEGRAM_CLIENT_ID?: string;
  PLATFORM_ADMIN_TELEGRAM_IDS?: string;
  ENCRYPTION_KEY?: string;
  MEDIA_SIGNING_KEY?: string;
  ADDRESS_READ_TOKEN?: string;
};
