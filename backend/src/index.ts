import { loadEnv } from "commoneventframework";

// Loads .env / .env.local (and AWS Parameter Store when enabled) before anything reads configuration.
const envReady = loadEnv();

import "./generated/HandlerRegistry";

import * as path from "node:path";
import { APIGatewayProxyStructuredResultV2, Context, setLambdaContext, startDevServer } from "commoneventframework";
import { LambdaEvent } from "commoneventframework/dist/types/commonEvent";
import { createDispatcher } from "./http/dispatch";

const dispatch = createDispatcher({ yamlPath: path.join(__dirname, "root.yaml") });

/** AWS Lambda entry point; also used by the local dev server and by the integration tests. */
export const handler = async (event: LambdaEvent, context: Context): Promise<APIGatewayProxyStructuredResultV2> => {
	await envReady;
	await setLambdaContext(context);
	return dispatch(event);
};

// `npm run dev` => local HTTP server simulating API Gateway (port = 3rd argument, default 8888).
if (process.argv.includes("--local")) {
	startDevServer(handler);
}
