// The optional review service. Both values are meant to sit in a public web
// page: the publishable key only lets a browser call the five review
// functions, and each of those checks a passcode or owner token itself.
// The database password and secret keys never belong in this repository.
//
// Leave REVIEW_URL empty to build the app with sharing switched off. Writing,
// saving and exporting never touch this.
export const REVIEW_URL: string = "https://mtkzvxsbrhshwezvjone.supabase.co";
export const REVIEW_KEY: string = "sb_publishable_dZ6j8ULLlp3oUVOBXXeV9g_05Z7vDXX";

/** How long a share may live, in days. The server accepts only these. */
export const SHARE_DAYS = [30, 60, 90] as const;
export type ShareDays = (typeof SHARE_DAYS)[number];
