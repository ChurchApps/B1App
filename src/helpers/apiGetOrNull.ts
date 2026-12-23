import { ApiHelper, type ApiListType } from "@churchapps/helpers";

const NOTHING_THERE = [400, 401, 403, 404];

// ApiHelper.get throws the same plain Error whether a record doesn't exist or the request failed. This returns null
// when the Api answered that there is nothing here for this person, and throws when it couldn't answer, so a
// screen can tell "not found" from "try again".
export const apiGetOrNull = async <T>(path: string, apiName: ApiListType): Promise<T | null> => {
  const config = ApiHelper.getConfig(apiName);
  if (!config) throw new Error("API configuration not found: " + apiName);
  const response = await fetch(config.url + path, { headers: { Authorization: "Bearer " + config.jwt } });
  if (NOTHING_THERE.includes(response.status)) return null;
  if (!response.ok) throw new Error(`${path} failed: ${response.status}`);
  return response.status === 204 ? null : ((await response.json()) ?? null);
};
