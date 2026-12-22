import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { DataSource } from "typeorm";
import { z } from "zod";
import { durationToSeconds, Env } from "../config/env";
import { UserEntity } from "../database/entities";
import { AuthUser } from "../domain/authUser";
import { ROLES } from "../domain/enums";
import { AuthenticationError, ErrorCode, NotFoundError } from "../domain/errors";

export const BCRYPT_ROUNDS = 10;

/** What we put in a token, checked again on the way in (a valid signature is not a valid shape). */
const tokenClaimsSchema = z.object({
	sub: z.uuid(),
	email: z.string(),
	name: z.string(),
	role: z.enum(ROLES),
});
type TokenClaims = z.infer<typeof tokenClaimsSchema>;

const SESSION_INVALID = "Your session is invalid or has expired. Please sign in again.";
const ACCOUNT_INACTIVE = "This account has been deactivated. Ask a validator to reactivate it.";

export class AuthService {
	/** Compared against when the email is unknown, so response time does not reveal which emails exist. */
	private readonly dummyHash = bcrypt.hash("timing-equaliser", BCRYPT_ROUNDS);

	constructor(
		private readonly ds: DataSource,
		private readonly env: Pick<Env, "JWT_SECRET" | "JWT_EXPIRES_IN">,
	) {}

	/** `email` arrives normalised (trimmed, lower-case) from the login DTO. */
	async login(email: string, password: string): Promise<{ token: string; user: UserEntity }> {
		const user = await this.ds
			.getRepository(UserEntity)
			.createQueryBuilder("u")
			.addSelect("u.passwordHash")
			.where("lower(u.email) = :email", { email })
			.getOne();

		const matches = await bcrypt.compare(password, user?.passwordHash ?? (await this.dummyHash));
		if (!user || !matches) {
			throw new AuthenticationError(ErrorCode.INVALID_CREDENTIALS, "Invalid email or password.");
		}
		// Checked after the password, so only someone who knows it learns that the account exists.
		if (!user.isActive) throw new AuthenticationError(ErrorCode.ACCOUNT_INACTIVE, ACCOUNT_INACTIVE);
		return { token: this.sign(user), user };
	}

	sign(user: Pick<UserEntity, "id" | "email" | "fullName" | "role">): string {
		const claims: Omit<TokenClaims, "sub"> = { email: user.email, name: user.fullName, role: user.role };
		return jwt.sign(claims, this.env.JWT_SECRET, {
			subject: user.id,
			algorithm: "HS256",
			expiresIn: durationToSeconds(this.env.JWT_EXPIRES_IN),
		});
	}

	/**
	 * Bearer token -> current user. The token proves who the caller was when signing in; the database
	 * says who they are now: a deleted or deactivated user is refused, and a changed role applies immediately.
	 */
	async authenticate(token: string): Promise<AuthUser> {
		const claims = this.verify(token);
		const user = await this.ds.getRepository(UserEntity).findOneBy({ id: claims.sub });
		if (!user) throw new AuthenticationError(ErrorCode.UNAUTHENTICATED, SESSION_INVALID);
		if (!user.isActive) throw new AuthenticationError(ErrorCode.UNAUTHENTICATED, ACCOUNT_INACTIVE);
		return { id: user.id, email: user.email, fullName: user.fullName, role: user.role };
	}

	async me(actor: AuthUser): Promise<UserEntity> {
		const user = await this.ds.getRepository(UserEntity).findOneBy({ id: actor.id });
		if (!user) throw new NotFoundError("User");
		return user;
	}

	private verify(token: string): TokenClaims {
		let payload: unknown;
		try {
			payload = jwt.verify(token, this.env.JWT_SECRET, { algorithms: ["HS256"] });
		} catch {
			throw new AuthenticationError(ErrorCode.UNAUTHENTICATED, SESSION_INVALID);
		}
		const claims = tokenClaimsSchema.safeParse(payload);
		if (!claims.success) throw new AuthenticationError(ErrorCode.UNAUTHENTICATED, SESSION_INVALID);
		return claims.data;
	}
}
