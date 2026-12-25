import { ApiHelper, type ApiListType } from "@churchapps/helpers";

export const apiGetList = async <T>(path: string, apiName: ApiListType): Promise<T[]> => {
  const data = await ApiHelper.get(path, apiName);
  return Array.isArray(data) ? data : [];
};
