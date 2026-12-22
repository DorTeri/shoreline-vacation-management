import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { DataSource } from "typeorm";
import { Env } from "../config/env";
import { UserEntity } from "../database/entities";
import { AuthUser } from "../domain/authUser";
import { ROLES, Role } from "../domain/enums";
import { AuthenticationError, NotFoundError } from "../domain/errors";

interface TokenClaims {
	sub: string;
	email: string;
	name: string;
	role: Role;
}

export class AuthService {
	/** Compared against when the email is unknown, so response time does not reveal which emails exist. */
	private dummyHash?: Promise<string>;

	constructor(
		private readonly ds: DataSource,
		private readonly env: Pick<Env, "JWT_SECRET" | "JWT_EXPIRES_IN">,
	) {}

	async login(email: string, password: string): Promise<{ token: string; user: UserEntity }> {
		const user = await this.ds
			.getRepository(UserEntity)
			.createQueryBuilder("u")
			.addSelect("u.passwordHash")
			.where("lower(u.email) = lower(:email)", { email })
			.getOne();

		const hash = user?.passwordHash ?? (await (this.dummyHash ??= bcrypt.hash("timing-equaliser", 10)));
		const matches = await bcrypt.compare(password, hash);
		if (!user || !matches) {
			throw new AuthenticationError("INVALID_CREDENTIALS", "Invalid email or password.");
		}
		return { token: this.sign(user), user };
	}

	sign(user: Pick<UserEntity, "id" | "email" | "fullName" | "role">): string {
		const claims: Omit<TokenClaims, "sub"> = { email: user.email, name: user.fullName, role: user.role };
		return jwt.sign(claims, this.env.JWT_SECRET, {
			subject: user.id,
			algorithm: "HS256",
			expiresIn: this.env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
		});
	}

	verify(token: string): AuthUser {
		let claims: Partial<TokenClaims>;
		try {
			claims = jwt.verify(token, this.env.JWT_SECRET, { algorithms: ["HS256"] }) as Partial<TokenClaims>;
		} catch {
			throw new AuthenticationError("UNAUTHENTICATED", "Your session is invalid or has expired. Please sign in again.");
		}
		if (!claims.sub || !claims.email || !claims.name || !claims.role || !ROLES.includes(claims.role)) {
			throw new AuthenticationError("UNAUTHENTICATED", "Your session is invalid. Please sign in again.");
		}
		return { id: claims.sub, email: claims.email, fullName: claims.name, role: claims.role };
	}

	async me(actor: AuthUser): Promise<UserEntity> {
		const user = await this.ds.getRepository(UserEntity).findOneBy({ id: actor.id });
		if (!user) throw new NotFoundError("User");
		return user;
	}
}
