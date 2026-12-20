/**
 * ── كلمة السر الافتراضية للحسابات التي تُجهَّز بالسكربتات ─────────────────────
 *
 * تُنشأ حساباتُ القيادة والأقسام مفعَّلةً بكلمة سرٍّ أولى يغيّرها صاحبُ الحساب عند أول دخول (MustChangePassword).
 * (2026-12-20) لا كلمةَ معروفةً مكتوبةً في الكود: تُولَّد عشوائيةً عند كل تشغيل للسكربت (12 حرفاً)، وتُطبع للمشغّل
 * وحده في ختام التشغيل ليسلّمها؛ ويمكن تثبيتها بالمتغيّر DEFAULT_ACCOUNT_PASSWORD عند التشغيل إن شاء.
 *
 * الحساب القائم الذي له كلمة سرٍّ لا يُمسّ أبداً: تُفعَّل فقط الحساباتُ الموقوفة التي بلا كلمة سر
 * (ما أنشأته الإصدارات السابقة من هذه السكربتات).
 */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
const randomFirstPassword = () => Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
export const DEFAULT_ACCOUNT_PASSWORD = process.env.DEFAULT_ACCOUNT_PASSWORD || randomFirstPassword();

import { randomInt } from "node:crypto";

type PasswordRepository = { hashPassword(password: string): string; encryptPasswordForVault?(password: string): string };

/** الحقولُ التي تجعل الحسابَ يدخل بالكلمة الافتراضية. */
export function defaultCredentials(repository: PasswordRepository) {
  return {
    SystemUserPass: repository.hashPassword(DEFAULT_ACCOUNT_PASSWORD),
    SystemUserPassVault: "",
    MustChangePassword: true,
    InitialPasswordExpiresAt: "",
    IsActive: true,
  };
}

/** موقوفٌ بلا كلمة سر: ما أنشأته السكربتات ولم يضع له المديرُ شيئاً بعد. */
export const needsDefaultCredentials = (user: { IsActive?: boolean; SystemUserPass?: string }) =>
  !user.IsActive && !String(user.SystemUserPass || "").trim();
