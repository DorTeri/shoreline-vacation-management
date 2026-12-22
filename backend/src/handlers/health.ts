import { Response } from "commoneventframework";
import { getDataSource } from "../database/data-source";
import { RouteHandler } from "../http/types";

// GET /health (public): liveness plus a database ping, for a load balancer or uptime check.
export const health: RouteHandler = async () => {
	try {
		const ds = await getDataSource();
		await ds.query("SELECT 1");
		return { status: "ok", database: "ok" };
	} catch (error) {
		console.error("[health] Database unreachable", error);
		return new Response(503, { status: "unavailable", database: "unreachable" });
	}
};
