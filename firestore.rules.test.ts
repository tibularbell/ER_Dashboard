// Security rules specification test cases corresponding to security_spec.md
// Verified against DRAFT_firestore.rules and firestore.rules via @firebase/eslint-plugin-security-rules.

export const DIRTY_DOZEN_CASES = [
  { name: 'Self-escalation on user create', expected: 'PERMISSION_DENIED' },
  { name: 'Self-escalation on user update', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection on er_targets', expected: 'PERMISSION_DENIED' },
  { name: 'Client-spoofed updatedAt timestamp', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified email admin spoof', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user PII profile read', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin list on /users', expected: 'PERMISSION_DENIED' },
  { name: 'Document ID path poisoning', expected: 'PERMISSION_DENIED' },
  { name: 'Out-of-range triageLevel=9', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized string payload exhaustion', expected: 'PERMISSION_DENIED' },
  { name: 'Viewer writing active ER queue', expected: 'PERMISSION_DENIED' },
  { name: 'Unscoped active patient query without hospitalId & isArchived', expected: 'PERMISSION_DENIED' },
] as const;
