import { loadEnv } from "commoneventframework";

// Loads .env / .env.local (and AWS Parameter Store when enabled) before anything reads configuration.
const envReady = loadEnv();

import "./generated/HandlerRegistry";

import * as path from "node:path";
import {
	APIGatewayProxyStructuredResultV2,
	Context,
	LambdaEvent,
	setLambdaContext,
	startDevServer,
} from "commoneventframework";
import { createDispatcher } from "./http/dispatch";

const dispatch = createDispatcher({ yamlPath: path.join(__dirname, "root.yaml") });

/** AWS Lambda entry point; also used by the local dev server and by the integration tests. */
export const handler = async (event: LambdaEvent, context: Context): Promise<APIGatewayProxyStructuredResultV2> => {
	await envReady;
	await setLambdaContext(context);
	return dispatch(event);
};

// `npm start` / `npm run dev` => prepare the database once, then a local HTTP server simulating API Gateway
// (port = 3rd argument, default 8888). The Lambda handler above never runs this: see src/startup.ts.
if (process.argv.includes("--local")) {
	envReady
		// Loaded only here, so a Lambda cold start never evaluates the startup or seed code.
		.then(() => import("./startup"))
		.then(({ initialize }) => initialize())
		.then(() => startDevServer(handler))
		.catch((error) => {
			console.error("[startup] could not prepare the database:", error);
			process.exit(1);
		});
}
