export interface SecurityHeaderOptions {
  readonly isDev?: boolean;
}

export function buildSecurityHeaders(options?: SecurityHeaderOptions): Record<string, string>;
