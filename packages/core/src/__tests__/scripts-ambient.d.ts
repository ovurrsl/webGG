declare module "*scripts/check-licenses.mjs" {
  export const PROD_ALLOWED_TOKENS: ReadonlySet<string>;
  export const DEV_EXTRA_ALLOWED_TOKENS: ReadonlySet<string>;
  export const ALLOWED_SPDX_EXCEPTIONS: ReadonlySet<string>;
  export function tokenizeSpdx(expr: string): string[] | null;
  export function isLicenseExpressionAllowed(
    expr: string,
    allowedTokens: ReadonlySet<string>,
    allowedExceptions?: ReadonlySet<string>,
  ): boolean;
  export function auditLicenseData(
    label: string,
    data: Readonly<Record<string, readonly { readonly name?: string }[]>>,
    allowedTokens: ReadonlySet<string>,
  ): {
    readonly totalPackages: number;
    readonly violations: readonly {
      readonly scope: string;
      readonly name: string;
      readonly license: string;
    }[];
  };
}
