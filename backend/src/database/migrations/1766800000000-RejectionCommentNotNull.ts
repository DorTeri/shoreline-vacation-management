import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Business rule 5 at the database level, made exact. The first version of `chk_rejection_comment`
 * (`status <> 'REJECTED' OR length(btrim(review_comment)) > 0`) is NULL, so satisfied, when the comment is NULL,
 * and `btrim` only strips spaces, so a tab-only comment passed. Now: at least one non-whitespace character.
 * Existing rows are never rewritten: if a rejected request without a comment exists, the migration stops and
 * names it, so someone decides what to do with that history instead of a made-up comment.
 */
export class RejectionCommentNotNull1766800000000 implements MigrationInterface {
	name = "RejectionCommentNotNull1766800000000";

	public async up(q: QueryRunner): Promise<void> {
		const invalid: Array<{ id: string }> = await q.query(
			`SELECT id FROM vacation_requests WHERE status = 'REJECTED' AND coalesce(review_comment, '') !~ '\\S'`,
		);
		if (invalid.length > 0) {
			throw new Error(
				`Cannot tighten chk_rejection_comment: ${invalid.length} rejected request(s) have no comment ` +
					`(${invalid.map((r) => r.id).join(", ")}). Fix them by hand, then run the migrations again.`,
			);
		}
		await q.query(`ALTER TABLE vacation_requests DROP CONSTRAINT chk_rejection_comment`);
		await q.query(`
			ALTER TABLE vacation_requests ADD CONSTRAINT chk_rejection_comment
				CHECK (status <> 'REJECTED' OR coalesce(review_comment, '') ~ '\\S')`);
	}

	public async down(q: QueryRunner): Promise<void> {
		await q.query(`ALTER TABLE vacation_requests DROP CONSTRAINT chk_rejection_comment`);
		await q.query(`
			ALTER TABLE vacation_requests ADD CONSTRAINT chk_rejection_comment
				CHECK (status <> 'REJECTED' OR length(btrim(review_comment)) > 0)`);
	}
}
