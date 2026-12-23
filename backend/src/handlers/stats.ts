import { getContainer } from "../container";
import { OverviewDto, OverviewQuery, overviewQuerySchema } from "../dto/stats.dto";
import { validate } from "../dto/validation";
import { readQuery, requireAuth } from "../http/requestParsing";
import { InputParser, RouteHandler } from "../http/types";

// GET /stats/overview?year=2027 (validators only, see x-auth in root.yaml)
export const parseOverviewQuery: InputParser<OverviewQuery> = (event) =>
	validate(overviewQuerySchema, readQuery(event));

export const getOverview: RouteHandler<OverviewQuery> = async ({ year }, event): Promise<OverviewDto> => {
	const { stats } = await getContainer();
	return stats.overview(requireAuth(event), year);
};
