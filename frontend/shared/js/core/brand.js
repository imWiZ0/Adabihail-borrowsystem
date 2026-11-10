/** Single source for the site's name and logo (used by both frontends). */
export const BRAND = Object.freeze({
  name: 'نظام استعارة الكتب',
  organization: 'جمعية أدبي حائل',
  fullName: 'نظام استعارة الكتب - جمعية أدبي حائل',
  logo: '/assets/adabi-hail-logo.png',
  logoAlt: 'شعار جمعية أدبي حائل',
  /** Intrinsic size of the logo file, used to keep its aspect ratio. */
  logoWidth: 179,
  logoHeight: 360,
});

/** Logo dimensions for a given display height (keeps the aspect ratio). */
export function logoSize(height) {
  return { width: Math.round((BRAND.logoWidth * height) / BRAND.logoHeight), height };
}
