export const TRUSTED_AUTH_REDIRECTS = {
  otp: "https://az-auth.lovable.app/auth/success",
  passwordReset: "https://az-auth.lovable.app/auth/reset-password",
} as const;

export function authRedirectFor(
  flow: keyof typeof TRUSTED_AUTH_REDIRECTS,
  _requestedRedirect?: unknown,
): string {
  return TRUSTED_AUTH_REDIRECTS[flow];
}

const APPROVED_CROSS_ACCOUNT_EMAIL_TEMPLATES = {
  role_changed: {
    title: "تحديث في صلاحيات حسابك",
    body: "تم تحديث صلاحيات حسابك في بوابة المصادقة المركزية لشركة العزب.",
    link: "https://az-auth.lovable.app/dashboard",
  },
} as const;

export function approvedCrossAccountEmailTemplate(template: unknown) {
  if (typeof template !== "string" || !(template in APPROVED_CROSS_ACCOUNT_EMAIL_TEMPLATES)) {
    return null;
  }
  return APPROVED_CROSS_ACCOUNT_EMAIL_TEMPLATES[
    template as keyof typeof APPROVED_CROSS_ACCOUNT_EMAIL_TEMPLATES
  ];
}

export function auditActorEmail(_email: unknown): null {
  return null;
}