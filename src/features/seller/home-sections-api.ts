import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { HomeSections } from "../../shared/contracts/home-sections";
import { useCatalogCommand } from "./catalog-api";
import { sellerSettingRequest } from "./settings-api";

export type HomeSectionsData = { sections: HomeSections; revision: number };
const key = (store: string) => ["seller-catalog", store, "home-sections"] as const;
export function useHomeSections(store: string) {
  return useQuery({
    queryKey: key(store),
    queryFn: ({ signal }) => sellerSettingRequest<HomeSectionsData>(store, "catalog/home-sections", { signal }),
  });
}
export function useHomeSectionsCommand(store: string) {
  const client = useQueryClient();
  const command = useCatalogCommand<HomeSectionsData>(store);
  const onSuccess = (data: HomeSectionsData) => {
    client.setQueryData(key(store), data);
    void client.invalidateQueries({ queryKey: ["shop"] });
    void client.invalidateQueries({ queryKey: ["materials"] });
  };
  return {
    ...command,
    save: (sections: HomeSections, expectedRevision: number) =>
      command.mutate({ path: "/home-sections", input: { sections, expectedRevision } }, { onSuccess }),
    retry: () => {
      if (command.variables) command.mutate(command.variables, { onSuccess });
    },
  };
}
