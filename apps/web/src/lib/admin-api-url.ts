// Public links (LIFF, forms, referral links) still use NEXT_PUBLIC_API_URL.
// Only dashboard API traffic uses the Pages same-origin proxy in production.
export const ADMIN_API_URL = process.env.NODE_ENV === 'production'
  ? '/_api'
  : process.env.NEXT_PUBLIC_API_URL
