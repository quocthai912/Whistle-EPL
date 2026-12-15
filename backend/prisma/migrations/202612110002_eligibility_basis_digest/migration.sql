-- Null legacy proofs remain readable history and conservatively unresolved.
-- The existing submitted-content guard also protects this new typed field.
ALTER TABLE result_eligibility_review_version
 ADD COLUMN eligibility_basis_digest TEXT,
 ADD CONSTRAINT result_eligibility_basis_digest_format
 CHECK (eligibility_basis_digest IS NULL OR eligibility_basis_digest ~ '^[0-9a-f]{64}$');
