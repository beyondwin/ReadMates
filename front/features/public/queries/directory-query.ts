import { queryOptions } from "@tanstack/react-query";
import { fetchDirectory } from "../api/directory-api";

export const directoryQuery = queryOptions({
  queryKey: ["public", "directory"],
  queryFn: fetchDirectory,
  staleTime: 0,
  gcTime: 0,
  retry: false,
  refetchOnMount: "always",
  refetchOnWindowFocus: "always",
});
