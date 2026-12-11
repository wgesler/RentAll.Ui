export const USER_GUIDE_WELCOME_URL = 'welcome';
export const USER_GUIDE_PDF_URL = 'https://api.rentallexchange.com/docs/guide/pdf/RentAll-User-Guide.pdf';
export const USER_GUIDE_SITE_URL = 'https://api.rentallexchange.com/docs/guide/';
// Pages left off the public guide; these open the Welcome page instead.
export const USER_GUIDE_SITE_EXCLUDED_TOPICS = ['logs', 'organizations', 'billing', 'admin'];

export interface UserGuidePageResponse {
  topic: string;
  html: string;
}
