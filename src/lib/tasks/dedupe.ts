import type { VerificationRule } from "@/db/schema";

const SINGLETON_RULE_TYPES = new Set([
  "title_contains",
  "title_equals",
  "meta_desc_contains",
  "meta_desc_equals",
  "canonical_equals",
  "robots_allows_ai",
  "llms_txt_present",
  "status_code_200",
]);

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "add",
  "better",
  "by",
  "clarify",
  "create",
  "do",
  "enhance",
  "for",
  "from",
  "improve",
  "in",
  "include",
  "into",
  "of",
  "on",
  "optimize",
  "page",
  "rewrite",
  "signal",
  "signals",
  "the",
  "to",
  "update",
  "use",
  "with",
]);

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function meaningfulTokens(title: string): Set<string> {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  return new Set(words);
}

function titleSimilarityHigh(a: string, b: string): boolean {
  const setA = meaningfulTokens(a);
  const setB = meaningfulTokens(b);
  if (setA.size < 2 || setB.size < 2) return false;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 && intersection / union >= 0.65;
}

function isSubstantiveCurrentValue(val: string | null | undefined): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  if (trimmed.length < 25) return null;
  if (/^(\(missing\)|\(not set\)|no\s+.+\s+(present|detected|found)|internal links:)/i.test(trimmed)) {
    return null;
  }
  return normalizeText(trimmed);
}

export interface TaskComparable {
  pillar: string;
  title: string;
  currentValue?: string | null;
  verificationRuleJson: VerificationRule;
}

export function isDuplicateOfExisting(
  candidate: TaskComparable,
  existingList: TaskComparable[]
): boolean {
  const candNormTitle = normalizeText(candidate.title);
  const candCurrent = isSubstantiveCurrentValue(candidate.currentValue);
  const candRule = candidate.verificationRuleJson;
  const candExpected = (candRule.expected ?? "").trim().toLowerCase();

  return existingList.some((ex) => {
    if (normalizeText(ex.title) === candNormTitle) return true;
    if (ex.pillar !== candidate.pillar) return false;

    // Same current text block being rewritten
    const exCurrent = isSubstantiveCurrentValue(ex.currentValue);
    if (candCurrent && exCurrent && candCurrent === exCurrent) return true;

    // Reworded title targeting the exact same topic on the same pillar
    if (titleSimilarityHigh(candidate.title, ex.title)) return true;

    // Same verification rule on the same pillar
    if (ex.verificationRuleJson.type !== candRule.type) return false;
    if (SINGLETON_RULE_TYPES.has(candRule.type)) return true;
    const exExpected = (ex.verificationRuleJson.expected ?? "")
      .trim()
      .toLowerCase();
    return candExpected !== "" && candExpected === exExpected;
  });
}
